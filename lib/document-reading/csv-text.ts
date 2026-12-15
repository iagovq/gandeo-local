function startsWithBytes(bytes: Uint8Array, prefix: readonly number[]) {
  return prefix.every((value, index) => bytes[index] === value);
}

function looksLikeUtf16(bytes: Uint8Array, littleEndian: boolean) {
  const sampleLength = Math.min(bytes.length - (bytes.length % 2), 4096);
  if (sampleLength < 8) return false;

  let zeroHighBytes = 0;
  let pairs = 0;

  for (let index = 0; index < sampleLength; index += 2) {
    const lowOrHighByte = littleEndian ? bytes[index] : bytes[index + 1];
    const highOrLowByte = littleEndian ? bytes[index + 1] : bytes[index];
    if (lowOrHighByte !== 0 && highOrLowByte === 0) zeroHighBytes += 1;
    pairs += 1;
  }

  return pairs > 4 && zeroHighBytes / pairs >= 0.35;
}

/** Decode CSV exports produced by UTF-8, Windows and legacy Windows Excel tools. */
export function decodeCsv(bytes: ArrayBuffer) {
  const view = new Uint8Array(bytes);
  let decoder: TextDecoder;

  if (startsWithBytes(view, [0xff, 0xfe])) {
    decoder = new TextDecoder('utf-16le');
  } else if (startsWithBytes(view, [0xfe, 0xff])) {
    decoder = new TextDecoder('utf-16be');
  } else if (looksLikeUtf16(view, true)) {
    decoder = new TextDecoder('utf-16le');
  } else if (looksLikeUtf16(view, false)) {
    decoder = new TextDecoder('utf-16be');
  } else {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(view).replace(/^\uFEFF/, '');
    } catch {
      return new TextDecoder('windows-1252').decode(view).replace(/^\uFEFF/, '');
    }
  }

  return decoder.decode(view).replace(/^\uFEFF/, '');
}
