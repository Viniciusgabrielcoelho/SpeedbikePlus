/** Codificação base64 mínima para o transporte BLE (sem dependências). */

const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: number[]): string {
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] & 0xff;
    const b1 = i + 1 < bytes.length ? bytes[i + 1] & 0xff : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] & 0xff : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;

    output += ALPHABET[(triplet >> 18) & 63];
    output += ALPHABET[(triplet >> 12) & 63];
    output += i + 1 < bytes.length ? ALPHABET[(triplet >> 6) & 63] : '=';
    output += i + 2 < bytes.length ? ALPHABET[triplet & 63] : '=';
  }
  return output;
}

export function base64ToBytes(value: string): number[] {
  const clean = value.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = ALPHABET.indexOf(clean[i] ?? 'A');
    const c1 = ALPHABET.indexOf(clean[i + 1] ?? 'A');
    const c2 = ALPHABET.indexOf(clean[i + 2] ?? 'A');
    const c3 = ALPHABET.indexOf(clean[i + 3] ?? 'A');
    const triplet = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;

    bytes.push((triplet >> 16) & 0xff);
    if (i + 2 < clean.length) {
      bytes.push((triplet >> 8) & 0xff);
    }
    if (i + 3 < clean.length) {
      bytes.push(triplet & 0xff);
    }
  }
  return bytes;
}

export function asciiToBytes(text: string): number[] {
  return Array.from(text).map(char => char.charCodeAt(0) & 0xff);
}

export function bytesToAscii(bytes: number[]): string {
  return bytes.map(byte => String.fromCharCode(byte)).join('');
}
