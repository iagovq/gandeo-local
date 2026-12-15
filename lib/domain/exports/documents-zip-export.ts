import type { DocumentFile, DocumentWithFiles } from '@/lib/domain/documents/document.types';
import {
  getCurrentEconomyPeriod,
  isDateInEconomyPeriod,
  type EconomyPeriod,
} from '@/lib/domain/economy/economy-period';
import type { Locale } from '@/lib/i18n/config';
import type { Messages } from '@/lib/i18n/request';

type DocumentZipLabels = Messages['dashboard']['documentsExport'];

type ZipSource = {
  locale: Locale;
  labels: DocumentZipLabels;
  farmName: string;
  documents: DocumentWithFiles[];
  readFile: (file: DocumentFile) => Promise<ArrayBuffer>;
  period?: EconomyPeriod;
  now?: Date;
};

type ZipEntry = {
  filename: string;
  data: Buffer;
  updatedAt: Date;
};

type BuiltZip = {
  filename: string;
  bytes: Buffer;
  documentsCount: number;
  filesCount: number;
};

const textEncoder = new TextEncoder();
const maxZipFiles = 80;
const maxZipBytes = 120 * 1024 * 1024;
const maxConcurrentZipReads = 6;

const crcTable = new Uint32Array(256);

for (let index = 0; index < 256; index += 1) {
  let value = index;

  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }

  crcTable[index] = value >>> 0;
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;

  for (const byte of data) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function writeUInt16(value: number) {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value, 0);
  return buffer;
}

function writeUInt32(value: number) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0, 0);
  return buffer;
}

function getDosDateTime(date: Date) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();

  return { dosDate, dosTime };
}

function safeFilenamePart(value: string) {
  const sanitized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();

  return sanitized || 'documento';
}

function isDocumentInPeriod(document: DocumentWithFiles, period: EconomyPeriod) {
  return isDateInEconomyPeriod(document.documentDate, document.createdAt, period);
}

function formatMonth(period: EconomyPeriod) {
  return `${String(period.month).padStart(2, '0')}-${period.year}`;
}

function csvCell(value: string | number | null | undefined) {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function getExtension(filename: string) {
  const dotIndex = filename.lastIndexOf('.');

  if (dotIndex === -1 || dotIndex === filename.length - 1) {
    return '';
  }

  return filename.slice(dotIndex).toLowerCase();
}

function getZipPath(
  rootFolder: string,
  document: DocumentWithFiles,
  file: DocumentFile,
  index: number,
) {
  const datePart = document.documentDate ?? document.createdAt.slice(0, 10);
  const titlePart = safeFilenamePart(document.title);
  const statusPart = safeFilenamePart(document.status);
  const typePart = safeFilenamePart(document.documentType);
  const extension = getExtension(file.originalFilename);

  return `${rootFolder}/${datePart}_${statusPart}_${typePart}_${titlePart}_${String(index).padStart(2, '0')}${extension}`;
}

function buildManifestCsv({
  labels,
  documents,
  filePaths,
}: {
  labels: DocumentZipLabels;
  documents: DocumentWithFiles[];
  filePaths: Map<string, string[]>;
}) {
  const rows = [
    labels.manifestColumns.map(csvCell).join(','),
    ...documents.map((document) =>
      [
        document.documentDate ?? document.createdAt.slice(0, 10),
        labels.statusLabels[document.status] ?? document.status,
        labels.typeLabels[document.documentType] ?? document.documentType,
        document.title,
        (filePaths.get(document.id) ?? []).join(' | '),
        document.supplierName,
        document.customerName,
        document.invoiceNumber,
        document.totalAmount,
        document.currency,
        document.sourceChannel,
        document.notes,
      ]
        .map(csvCell)
        .join(','),
    ),
  ];

  return `\uFEFF${rows.join('\n')}\n`;
}

function createZip(entries: ZipEntry[]) {
  const chunks: Buffer[] = [];
  const centralDirectory: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const filenameBytes = Buffer.from(textEncoder.encode(entry.filename));
    const { dosDate, dosTime } = getDosDateTime(entry.updatedAt);
    const crc = crc32(entry.data);
    const size = entry.data.byteLength;

    const localHeader = Buffer.concat([
      writeUInt32(0x04034b50),
      writeUInt16(20),
      writeUInt16(0),
      writeUInt16(0),
      writeUInt16(dosTime),
      writeUInt16(dosDate),
      writeUInt32(crc),
      writeUInt32(size),
      writeUInt32(size),
      writeUInt16(filenameBytes.byteLength),
      writeUInt16(0),
      filenameBytes,
    ]);

    chunks.push(localHeader, entry.data);

    centralDirectory.push(
      Buffer.concat([
        writeUInt32(0x02014b50),
        writeUInt16(20),
        writeUInt16(20),
        writeUInt16(0),
        writeUInt16(0),
        writeUInt16(dosTime),
        writeUInt16(dosDate),
        writeUInt32(crc),
        writeUInt32(size),
        writeUInt32(size),
        writeUInt16(filenameBytes.byteLength),
        writeUInt16(0),
        writeUInt16(0),
        writeUInt16(0),
        writeUInt16(0),
        writeUInt32(0),
        writeUInt32(offset),
        filenameBytes,
      ]),
    );

    offset += localHeader.byteLength + entry.data.byteLength;
  }

  const centralDirectoryOffset = offset;
  const centralDirectoryBuffer = Buffer.concat(centralDirectory);
  const endOfCentralDirectory = Buffer.concat([
    writeUInt32(0x06054b50),
    writeUInt16(0),
    writeUInt16(0),
    writeUInt16(entries.length),
    writeUInt16(entries.length),
    writeUInt32(centralDirectoryBuffer.byteLength),
    writeUInt32(centralDirectoryOffset),
    writeUInt16(0),
  ]);

  return Buffer.concat([...chunks, centralDirectoryBuffer, endOfCentralDirectory]);
}

export async function buildDocumentsZipExport({
  labels,
  farmName,
  documents,
  readFile,
  period,
  now = new Date(),
}: ZipSource): Promise<BuiltZip> {
  const selectedPeriod = period ?? getCurrentEconomyPeriod(now);
  const month = formatMonth(selectedPeriod);
  const rootFolder = `gandeo-documentos-${safeFilenamePart(farmName)}-${month}`;
  const documentsInMonth = documents.filter((document) => isDocumentInPeriod(document, selectedPeriod));
  const entries: ZipEntry[] = [];
  const filePaths = new Map<string, string[]>();
  const pendingFiles: Array<{ file: DocumentFile; path: string }> = [];
  let totalBytes = 0;

  for (const document of documentsInMonth) {
    const documentFilePaths: string[] = [];

    for (const file of document.files) {
      if (pendingFiles.length >= maxZipFiles) {
        throw new Error('documents_export_too_many_files');
      }

      const path = getZipPath(rootFolder, document, file, pendingFiles.length + 1);
      documentFilePaths.push(path);
      pendingFiles.push({ file, path });
    }

    filePaths.set(document.id, documentFilePaths);
  }

  for (let offset = 0; offset < pendingFiles.length; offset += maxConcurrentZipReads) {
    const batch = pendingFiles.slice(offset, offset + maxConcurrentZipReads);
    const loadedFiles = await Promise.all(
      batch.map(async ({ file, path }) => ({
        file,
        path,
        data: Buffer.from(await readFile(file)),
      })),
    );

    for (const { file, path, data } of loadedFiles) {
      totalBytes += data.byteLength;

      if (totalBytes > maxZipBytes) {
        throw new Error('documents_export_too_large');
      }

      entries.push({
        filename: path,
        data,
        updatedAt: new Date(file.createdAt),
      });
    }
  }

  entries.unshift({
    filename: `${rootFolder}/manifest.csv`,
    data: Buffer.from(
      textEncoder.encode(
        buildManifestCsv({
          labels,
          documents: documentsInMonth,
          filePaths,
        }),
      ),
    ),
    updatedAt: now,
  });

  return {
    filename: `${rootFolder}.zip`,
    bytes: createZip(entries),
    documentsCount: documentsInMonth.length,
    filesCount: pendingFiles.length,
  };
}
