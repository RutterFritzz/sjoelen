// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Corners } from './geometry';
import { startLive, type LiveView } from './live';

const box = (shift = 0): Corners => [
  { x: 100 + shift, y: 300 },
  { x: 400 + shift, y: 300 },
  { x: 500 + shift, y: 500 },
  { x: 80 + shift, y: 500 },
];
let found: (Corners | null)[];
let counted: Corners[];
let workers: FakeWorker[];

/** Answers like the real workers: with corners it counts, without them it looks for the box. */
class FakeWorker {
  onmessage?: (event: { data: unknown }) => void;
  onerror?: () => void;
  terminate = vi.fn();
  constructor() {
    workers.push(this);
  }
  postMessage({ corners }: { corners?: Corners }) {
    if (corners) counted.push(corners);
    const data = corners ? { corners, counts: [1, 2, 3, 4] } : found.length > 1 ? found.shift() : found[0];
    setTimeout(() => this.onmessage?.({ data }));
  }
}
const video = { videoWidth: 1536, videoHeight: 2048 } as HTMLVideoElement;

beforeEach(() => {
  counted = [];
  workers = [];
  vi.stubGlobal('Worker', FakeWorker);
  HTMLCanvasElement.prototype.getContext = (() => ({
    drawImage: () => undefined,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  })) as never;
});
afterEach(() => vi.unstubAllGlobals());

it('counts only while the box is in sight and still, and stops its workers', async () => {
  found = [null, box(), box(200), box(200)];
  let view: LiveView | undefined;
  const live = startLive(video, (next) => (view = next), vi.fn());
  expect(live.take()).toBeNull();
  await vi.waitFor(() => expect(view?.vote?.steady).toEqual([true, true, true, true]));
  // Corners are given in the size that the counter expects.
  const last = box(200).map(({ x, y }) => ({ x: 2 * x, y: 2 * y }));
  expect(view).toMatchObject({ width: 1200, height: 1600, corners: last });
  expect(counted.every((corners) => corners[0].x === last[0]!.x)).toBe(true);
  expect(live.take()).toMatchObject({ counts: [1, 2, 3, 4], corners: last, pixels: { width: 1200 } });
  live.stop();
  expect(workers).toHaveLength(3);
  workers.forEach(({ terminate }) => expect(terminate).toHaveBeenCalled());
});

it('stops and tells when a worker fails', async () => {
  found = [box()];
  const onFail = vi.fn();
  startLive(video, vi.fn(), onFail);
  workers[0]!.postMessage = () => workers[0]!.onerror!();
  await vi.waitFor(() => expect(onFail).toHaveBeenCalledTimes(1));
  workers.forEach(({ terminate }) => expect(terminate).toHaveBeenCalled());
});
