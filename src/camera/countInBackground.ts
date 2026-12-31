import type { GateCounts } from '../domain/types';
import type { Pixels } from './countDiscs';
import type { Corners } from './geometry';

export interface CountResult {
  corners: Corners;
  counts: GateCounts;
}

/** Without corners it looks for the box itself, and gives null when it can't find it. */
export function countInBackground(
  pixels: Pixels,
  corners: Corners | null,
  signal: AbortSignal,
): Promise<CountResult | null> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const stop = () => {
      worker.terminate();
      reject(signal.reason);
    };
    signal.addEventListener('abort', stop, { once: true });
    const finish = () => {
      signal.removeEventListener('abort', stop);
      worker.terminate();
    };
    worker.onmessage = ({ data }: MessageEvent<CountResult | null>) => {
      finish();
      resolve(data);
    };
    worker.onerror = () => {
      finish();
      reject(new Error('Counting failed'));
    };
    worker.postMessage({ pixels, corners });
  });
}
