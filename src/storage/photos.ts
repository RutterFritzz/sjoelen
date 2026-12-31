import type { Corners } from '../camera/geometry';
import type { GateCounts } from '../domain/types';
import { newId } from '../id';
import { createZip } from './zip';

/**
 * Photos with their correct counts, to improve the counter. They are too big for localStorage and
 * are not part of the backup. Every GitHub Pages site under one account shares these databases too.
 */
const DATABASE = 'sjoelen:photos';
const STORE = 'photos';

export interface CountedPhoto {
  id: string;
  takenAt: string;
  photo: Blob;
  width: number;
  height: number;
  corners: Corners;
  /** What the camera counted. */
  guess: GateCounts;
  /** What the players saved. */
  counts: GateCounts;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function savePhoto(photo: Omit<CountedPhoto, 'id' | 'takenAt'>): Promise<void> {
  await run('readwrite', (store) =>
    store.add({ ...photo, id: newId(), takenAt: new Date().toISOString() } satisfies CountedPhoto),
  );
}

export const photoCount = () => run('readonly', (store) => store.count());
export const deletePhotos = () => run('readwrite', (store) => store.clear());

/** A zip with photos named after their counts, such as 4-5-6-7-01.jpg, and the details in labels.json. */
export async function photosZip(): Promise<File> {
  const photos = await run<CountedPhoto[]>('readonly', (store) => store.getAll());
  photos.sort((a, b) => a.takenAt.localeCompare(b.takenAt));
  const seen = new Map<string, number>();
  const files: { name: string; data: Uint8Array }[] = [];
  const labels = [];
  for (const { photo, id: _, ...details } of photos) {
    const counts = details.counts.join('-');
    const number = (seen.get(counts) ?? 0) + 1;
    seen.set(counts, number);
    const name = `${counts}-${String(number).padStart(2, '0')}.jpg`;
    files.push({ name, data: new Uint8Array(await photo.arrayBuffer()) });
    labels.push({ file: name, ...details });
  }
  files.push({ name: 'labels.json', data: new TextEncoder().encode(JSON.stringify(labels, null, 2)) });
  const date = new Date().toISOString().slice(0, 10);
  return new File([createZip(files)], `sjoelen-fotos-${date}.zip`, { type: 'application/zip' });
}
