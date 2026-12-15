import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeCsv } from '../lib/document-reading/csv-text.ts';
import { parseAnimalFile, isSupportedAnimalFile } from '../lib/domain/animals/animal-file.ts';
import { parseAnimalCsv } from '../lib/domain/animals/animal-csv.ts';
import * as XLSX from '@e965/xlsx';

function toArrayBuffer(bytes) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

test('parses SITRAN-style animal CSV consistently', () => {
  const csv = 'Crotal;Sexo;Fecha nacimiento;Raza;Madre crotal;Estado;Lote\nES001;Hembra;01/02/2024;Rubia;ES900;Activo;Novillas\nES002;Macho;2025-01-03;Rubia;;Vendido;Cebo';
  const result = parseAnimalCsv(csv, { today: '2026-08-09' });
  assert.equal(result.recognized, true);
  assert.deepEqual(result.rows.map(({ earTag, sex, birthDate, status, lotName, valid }) => ({ earTag, sex, birthDate, status, lotName, valid })), [
    { earTag: 'ES001', sex: 'female', birthDate: '2024-02-01', status: 'active', lotName: 'Novillas', valid: true },
    { earTag: 'ES002', sex: 'male', birthDate: '2025-01-03', status: 'sold', lotName: 'Cebo', valid: true },
  ]);
});

test('parses the Galician SITRAN export with Crotal/NPU and Femia columns', () => {
  const csv = [
    'Crotal/NPU,Sexo,Raza,Nacemento,,Expl. Nacem.,Crotal da nai',
    'ES000000000002,Femia,Rubia Galega,02/01/2010,,ES000000000009,ES000000000004',
    'ES000000000007,Macho,Rubia Galega,02/05/2026,,ES000000000009,ES000000000001',
  ].join('\n');
  const result = parseAnimalCsv(csv, { today: '2026-09-19' });

  assert.equal(result.recognized, true);
  assert.deepEqual(result.rows.map(({ earTag, sex, breed, birthDate, origin, motherEarTag, valid }) => ({
    earTag, sex, breed, birthDate, origin, motherEarTag, valid,
  })), [
    {
      earTag: 'ES000000000002', sex: 'female', breed: 'Rubia Galega', birthDate: '2010-01-02',
      origin: 'ES000000000009', motherEarTag: 'ES000000000004', valid: true,
    },
    {
      earTag: 'ES000000000007', sex: 'male', breed: 'Rubia Galega', birthDate: '2026-05-02',
      origin: 'ES000000000009', motherEarTag: 'ES000000000001', valid: true,
    },
  ]);
});

test('parses the Xunta census columns and female cattle labels', () => {
  const csv = [
    'Crotal/NPU,Especie,Sexo,Raza,Nacemento,Expl. Nacem.,Crotal da nai,Data vacinación lingua azul',
    'ES000000000003,Bovino,Vaca,Rubia Galega,02/01/2010,ES000000000009,ES000000000004,01/09/2026',
  ].join('\n');
  const result = parseAnimalCsv(csv, { today: '2026-09-19' });

  assert.equal(result.recognized, true);
  assert.deepEqual(result.rows[0] && {
    earTag: result.rows[0].earTag,
    sex: result.rows[0].sex,
    breed: result.rows[0].breed,
    birthDate: result.rows[0].birthDate,
    origin: result.rows[0].origin,
    motherEarTag: result.rows[0].motherEarTag,
    valid: result.rows[0].valid,
  }, {
    earTag: 'ES000000000003',
    sex: 'female',
    breed: 'Rubia Galega',
    birthDate: '2010-01-02',
    origin: 'ES000000000009',
    motherEarTag: 'ES000000000004',
    valid: true,
  });
});

test('skips Excel separator directives and report preambles before the animal headers', () => {
  const csv = [
    'sep=;',
    'Censo de animais, Xunta',
    'Crotal/ NPU;Sexo;Raza;D. Nacemento;Expl. Nacimiento;Crotal de la madre',
    'ES000000000005;Femia;Cachena;03/04/2024;ES000000000008;ES000000000006',
  ].join('\r\n');
  const result = parseAnimalCsv(csv, { today: '2026-09-19' });

  assert.equal(result.recognized, true);
  assert.equal(result.rows[0]?.earTag, 'ES000000000005');
  assert.equal(result.rows[0]?.birthDate, '2024-04-03');
  assert.equal(result.rows[0]?.origin, 'ES000000000008');
  assert.equal(result.rows[0]?.motherEarTag, 'ES000000000006');
  assert.equal(result.rows[0]?.line, 4);
});

test('decodes UTF-16 and legacy Windows CSV exports before parsing', () => {
  const csv = 'Crotal;Sexo;Raza\r\nES1;Femia;Rubia';
  const utf16Le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(csv, 'utf16le')]);
  const decoded = decodeCsv(toArrayBuffer(utf16Le));
  const result = parseAnimalCsv(decoded, { today: '2026-09-19' });

  assert.equal(result.recognized, true);
  assert.equal(result.rows[0]?.earTag, 'ES1');
  assert.equal(result.rows[0]?.sex, 'female');

  const windows1252 = Uint8Array.from(Buffer.from('Crotal;Sexo;Explotación de nacimiento\r\nES2;Femia;ES000000000009', 'latin1'));
  const legacyResult = parseAnimalCsv(decodeCsv(toArrayBuffer(windows1252)), { today: '2026-09-19' });
  assert.equal(legacyResult.recognized, true);
  assert.equal(legacyResult.rows[0]?.origin, 'ES000000000009');

  const utf16Be = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(csv, 'utf16le').swap16()]);
  assert.match(decodeCsv(toArrayBuffer(utf16Be)), /ES1;Femia;Rubia/);

  const utf16WithoutBom = Buffer.from(csv, 'utf16le');
  assert.match(decodeCsv(toArrayBuffer(utf16WithoutBom)), /ES1;Femia;Rubia/);

  const utf8WithBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(csv)]);
  assert.doesNotMatch(decodeCsv(toArrayBuffer(utf8WithBom)), /^\uFEFF/);
});

test('accepts tab and pipe-separated exports and Excel serial dates', () => {
  const tab = parseAnimalCsv('Crotal\tSexo\tNacemento\nES3\tFemia\t45293', { today: '2026-09-19' });
  const pipe = parseAnimalCsv('Crotal|Sexo|Nacemento\nES4|Macho|2026.05.02', { today: '2026-09-19' });

  assert.equal(tab.recognized, true);
  assert.equal(tab.rows[0]?.birthDate, '2024-01-02');
  assert.equal(pipe.recognized, true);
  assert.equal(pipe.rows[0]?.birthDate, '2026-05-02');
});

test('reads the XLSX census format exported by OVGAN', async () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Crotal/NPU', 'Especie', 'Sexo', 'Raza', 'Nacemento', 'Expl. Nacem.', 'Crotal da nai'],
    ['ESX1', 'Bovino', 'Vaca', 'Rubia Galega', '02/01/2010', 'ES000000000009', 'ES000000000004'],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'Censo');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  const result = await parseAnimalFile(bytes, 'censo.xlsx');

  assert.equal(isSupportedAnimalFile('censo.xlsx'), true);
  assert.equal(isSupportedAnimalFile('censo.csv'), true);
  assert.equal(isSupportedAnimalFile('censo.pdf'), false);
  assert.equal(result.recognized, true);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0]?.earTag, 'ESX1');
  assert.equal(result.rows[0]?.sex, 'female');
  assert.equal(result.rows[0]?.birthDate, '2010-01-02');
});

test('does not silently truncate censuses over one hundred animals', () => {
  const csv = [
    'Crotal,Sexo',
    ...Array.from({ length: 101 }, (_, index) => `ESROW${index + 1},Femia`),
  ].join('\n');
  const result = parseAnimalCsv(csv);

  assert.equal(result.recognized, true);
  assert.equal(result.rows.length, 101);
  assert.equal(result.rows.at(-1)?.earTag, 'ESROW101');
});

test('keeps duplicate and invalid rows reviewable', () => {
  const result = parseAnimalCsv('crotal,nombre,sexo,fecha_nacimiento\nES1,Lola,hembra,2025-01-01\nES1,Lola,misterio,2030-01-01', { today: '2026-08-09' });
  assert.equal(result.rows[0].valid, true);
  assert.equal(result.rows[1].valid, false);
  assert.equal(result.rows[1].errorCode, 'duplicateEarTag');
  assert.equal(parseAnimalCsv('nombre,raza\nLola,Rubia').recognized, false);
});
