import { crc32 } from './crc32';

/** Puts files in a zip without compressing them; photos hardly get smaller anyway. */
export function createZip(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;

  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const data = new Uint8Array(file.data);
    // The fields that the file header and the directory have in common.
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true); // version needed
    common.setUint16(2, 0x0800, true); // names are UTF-8
    common.setUint16(8, 0x21, true); // 1 January 1980, the earliest date a zip can hold
    common.setUint32(10, crc32(data), true);
    common.setUint32(14, data.length, true);
    common.setUint32(18, data.length, true);
    common.setUint16(22, name.length, true);

    parts.push(bytes(0x04034b50), new Uint8Array(common.buffer), name, data);

    const place = new DataView(new ArrayBuffer(14));
    place.setUint32(10, offset, true);
    directory.push(
      bytes(0x02014b50),
      new Uint8Array([20, 0]),
      new Uint8Array(common.buffer),
      new Uint8Array(place.buffer),
      name,
    );
    offset += 30 + name.length + data.length;
  }

  const end = new DataView(new ArrayBuffer(18));
  end.setUint16(4, files.length, true);
  end.setUint16(6, files.length, true);
  end.setUint32(8, directory.reduce((sum, part) => sum + part.length, 0), true);
  end.setUint32(12, offset, true);
  return new Blob([...parts, ...directory, bytes(0x06054b50), new Uint8Array(end.buffer)], {
    type: 'application/zip',
  });
}

function bytes(value: number): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(4));
  view.setUint32(0, value, true);
  return new Uint8Array(view.buffer);
}
