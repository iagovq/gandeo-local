function normalizePdfText(text: string) {
  return text.replace(/\s+/g, ' ').trim();
}

function decodePdfLiteralString(value: string) {
  return value
    .replace(/\\([nrtbf()\\])/g, (_, escaped: string) => {
      const replacements: Record<string, string> = {
        n: '\n',
        r: '\r',
        t: '\t',
        b: '\b',
        f: '\f',
        '(': '(',
        ')': ')',
        '\\': '\\',
      };

      return replacements[escaped] ?? escaped;
    })
    .replace(/\\([0-7]{1,3})/g, (_, octal: string) =>
      String.fromCharCode(Number.parseInt(octal, 8)),
    )
    .replace(/\\\r?\n/g, '');
}

function decodePdfHexString(value: string) {
  const cleanHex = value.replace(/\s+/g, '');
  const bytes = cleanHex.match(/.{1,2}/g)?.map((byte) => Number.parseInt(byte, 16));

  if (!bytes?.length || bytes.some((byte) => Number.isNaN(byte))) {
    return '';
  }

  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let decoded = '';

    for (let index = 2; index < bytes.length - 1; index += 2) {
      decoded += String.fromCharCode((bytes[index] << 8) + bytes[index + 1]);
    }

    return decoded;
  }

  return Buffer.from(bytes).toString('latin1');
}

/**
 * Recovers plain PDF literal and hexadecimal strings when pdf.js cannot
 * build the document structure. This is only a reading fallback; it never
 * treats the result as confirmed business data.
 */
export function extractTextFromPdfSyntax(bytes: ArrayBuffer) {
  const rawPdf = Buffer.from(bytes).toString('latin1');
  const chunks: string[] = [];

  for (const match of rawPdf.matchAll(/\((?:\\.|[^\\)])*\)/g)) {
    chunks.push(decodePdfLiteralString(match[0].slice(1, -1)));
  }

  for (const match of rawPdf.matchAll(/<([0-9a-fA-F\s]{4,})>/g)) {
    chunks.push(decodePdfHexString(match[1]));
  }

  return normalizePdfText(
    chunks
      .filter((chunk) => /[A-Za-zÀ-ÿ0-9]/.test(chunk))
      .join(' '),
  );
}
