export type NormalizedDocumentRow = {
  source: {
    section: string;
    row: number;
  };
  originalValues: string[];
  values: Record<string, string>;
};

export type NormalizedDocumentTable = {
  id: string;
  name: string;
  headers: string[];
  originalHeaders: string[];
  rows: NormalizedDocumentRow[];
};

type ParsedRecord = {
  cells: string[];
  line: number;
};

export function normalizeColumnLabel(value: unknown) {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function countDelimiter(line: string, delimiter: string) {
  let count = 0;
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && character === delimiter) {
      count += 1;
    }
  }

  return count;
}

function detectDelimiter(text: string) {
  const lines = text.split(/\r\n|\n|\r/);
  const explicitSeparator = lines
    .map((line) => line.trim().match(/^sep\s*=\s*([,;\t|])\s*$/i)?.[1])
    .find(Boolean);

  if (explicitSeparator) return explicitSeparator;

  const candidateLines = lines
    .filter((line) => line.trim() && !/^sep\s*=/i.test(line.trim()))
    .slice(0, 100);

  return [';', ',', '\t', '|'].reduce((best, candidate) => {
    const candidateScore = candidateLines.reduce((score, line) => score + countDelimiter(line, candidate), 0);
    const bestScore = candidateLines.reduce((score, line) => score + countDelimiter(line, best), 0);
    return candidateScore > bestScore ? candidate : best;
  }, ';');
}

function parseDelimitedRecords(text: string, delimiter: string) {
  const records: ParsedRecord[] = [];
  let cells: string[] = [];
  let value = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;

  const pushRecord = () => {
    cells.push(value);
    records.push({ cells, line: recordLine });
    cells = [];
    value = '';
    recordLine = line;
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (!quoted && character === delimiter) {
      cells.push(value);
      value = '';
      continue;
    }

    if (!quoted && (character === '\n' || character === '\r')) {
      if (character === '\r' && text[index + 1] === '\n') {
        index += 1;
      }
      line += 1;
      pushRecord();
      recordLine = line;
      continue;
    }

    if (character === '\n') {
      line += 1;
    }
    value += character;
  }

  if (value.length > 0 || cells.length > 0) {
    pushRecord();
  }

  return records;
}

function getStableHeaders(originalHeaders: string[]) {
  const seen = new Map<string, number>();

  return originalHeaders.map((header, index) => {
    const base = normalizeColumnLabel(header) || `column_${index + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });
}

function isBlankRecord(record: ParsedRecord) {
  return record.cells.every((cell) => !cell.trim());
}

function isSeparatorDirective(record: ParsedRecord) {
  return /^sep\s*=\s*$/i.test(record.cells[0]?.trim() ?? '') &&
    record.cells.slice(1).every((cell) => !cell.trim());
}

function stripLeadingControlRecords(records: ParsedRecord[]) {
  let firstDataRecord = 0;

  while (
    firstDataRecord < records.length &&
    (isBlankRecord(records[firstDataRecord]) || isSeparatorDirective(records[firstDataRecord]))
  ) {
    firstDataRecord += 1;
  }

  return records.slice(firstDataRecord);
}

export function rowsToNormalizedTable(input: {
  id: string;
  name: string;
  rows: unknown[][];
}) {
  const [headerRow = [], ...dataRows] = input.rows;
  const originalHeaders = headerRow.map((value) => String(value ?? '').trim());
  const headers = getStableHeaders(originalHeaders);
  const rows = dataRows
    .map((row, index) => {
      const originalValues = headers.map((_, columnIndex) =>
        String(row[columnIndex] ?? '').trim(),
      );

      return {
        source: {
          section: input.name,
          row: index + 2,
        },
        originalValues,
        values: Object.fromEntries(
          headers.map((header, columnIndex) => [header, originalValues[columnIndex]]),
        ),
      } satisfies NormalizedDocumentRow;
    })
    .filter((row) => row.originalValues.some(Boolean));

  return {
    id: input.id,
    name: input.name,
    headers,
    originalHeaders,
    rows,
  } satisfies NormalizedDocumentTable;
}

export function parseCsvDocument(
  text: string,
  options: { isHeader?: (headers: string[]) => boolean } = {},
) {
  const normalizedText = text.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(normalizedText);
  const records = stripLeadingControlRecords(parseDelimitedRecords(normalizedText, delimiter));
  const headerIndex = options.isHeader
    ? records.findIndex((record) => options.isHeader?.(getStableHeaders(record.cells)))
    : 0;
  const tableRecords = headerIndex >= 0 ? records.slice(headerIndex) : records;
  const table = rowsToNormalizedTable({
    id: 'csv:1',
    name: 'CSV',
    rows: tableRecords.map((record) => record.cells),
  });

  return {
    ...table,
    rows: table.rows.map((row, index) => ({
      ...row,
      source: {
        ...row.source,
        row: tableRecords[index + 1]?.line ?? row.source.row,
      },
    })),
  };
}
