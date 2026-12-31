import { expect, it } from 'vitest';
import { crc32 } from './crc32';
import { createZip } from './zip';

it('calculates the standard checksum', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
});

it('lists every file at the right place', async () => {
  const encode = (text: string) => new TextEncoder().encode(text);
  const zip = createZip([
    { name: 'een.txt', data: encode('hallo') },
    { name: 'twee.txt', data: encode('daar') },
  ]);
  const view = new DataView(await zip.arrayBuffer());
  const end = view.byteLength - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  expect(view.getUint16(end + 10, true)).toBe(2);
  let entry = view.getUint32(end + 16, true);
  for (const text of ['hallo', 'daar']) {
    expect(view.getUint32(entry, true)).toBe(0x02014b50);
    const start = view.getUint32(entry + 42, true);
    const nameLength = view.getUint16(entry + 28, true);
    expect(view.getUint32(start, true)).toBe(0x04034b50);
    const data = new Uint8Array(view.buffer, start + 30 + nameLength, text.length);
    expect(new TextDecoder().decode(data)).toBe(text);
    entry += 46 + nameLength;
  }
  expect(entry).toBe(end);
});
