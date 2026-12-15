const textMimeTypes = new Set(['text/csv']);

function startsWithBytes(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value);
}

function ascii(bytes: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

/**
 * The browser-provided MIME type is metadata supplied by the client. These
 * lightweight signatures add a server-side content check before a file enters
 * private Storage. They are deliberately conservative for formats that have a
 * stable magic number and leave CSV as text because it has no universal binary
 * signature.
 */
export async function assertFileSignature(file: File, mimeType: string) {
  if (textMimeTypes.has(mimeType)) {
    const sample = await file.slice(0, 8_192).text();
    if (sample.includes('\u0000')) throw new Error('fileContentInvalid');
    return;
  }

  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const valid = (() => {
    switch (mimeType) {
      case 'audio/ogg':
        return ascii(bytes, 0, 4) === 'OggS';
      case 'audio/wav':
        return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE';
      case 'audio/webm':
        return startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
      case 'audio/mp4':
        return ascii(bytes, 4, 4) === 'ftyp';
      case 'audio/mpeg':
        return ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
      case 'application/pdf':
        return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]);
      case 'image/jpeg':
        return startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
      case 'image/png':
        return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      case 'image/webp':
        return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP';
      case 'image/heic':
      case 'image/heif': {
        if (ascii(bytes, 4, 4) !== 'ftyp') return false;
        const brand = ascii(bytes, 8, 4);
        return ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand);
      }
      case 'application/msword':
      case 'application/vnd.ms-excel':
      case 'application/vnd.ms-powerpoint':
        return startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
        return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]);
      default:
        return false;
    }
  })();

  if (!valid) throw new Error('fileContentInvalid');
}
