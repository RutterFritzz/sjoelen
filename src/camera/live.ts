import type { GateCounts } from '../domain/types';
import { PHOTO_SIZE, type Pixels } from './countDiscs';
import type { CountResult } from './countInBackground';
import type { Corners } from './geometry';
import { vote, VOTES, type Vote } from './vote';

export interface LiveView {
  /** Size of the image that the corners belong to. */
  width: number;
  height: number;
  /** Null while the box is not in sight. */
  corners: Corners | null;
  /** Null until the first count. */
  vote: Vote | null;
}

export interface LiveCount {
  counts: GateCounts;
  pixels: Pixels;
  corners: Corners;
}

export interface Live {
  stop: () => void;
  /** The counts so far, with the last image that gave them. */
  take: () => LiveCount | null;
}

/** Two counts at once give an answer sooner, and leave most of the phone's processor alone. */
const COUNTERS = 2;
/** An image that differs more than this from the one before is probably blurred. */
const MAX_MOVE = 60;

/** Sends one question at a time to a worker. */
function createHelper<Question, Answer>(worker: Worker) {
  let busy = false;
  return {
    isBusy: () => busy,
    stop: () => worker.terminate(),
    ask: (question: Question, transfer: Transferable[] = []) =>
      new Promise<Answer>((resolve, reject) => {
        busy = true;
        worker.onmessage = ({ data }: MessageEvent<Answer>) => {
          busy = false;
          resolve(data);
        };
        worker.onerror = () => reject(new Error('Live counting failed'));
        worker.postMessage(question, transfer);
      }),
  };
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  const read = (): Pixels => ({ data: context.getImageData(0, 0, width, height).data, width, height });
  return { canvas, context, read };
}

/** Follows the box in a playing video and keeps counting. Nothing leaves the device. */
export function startLive(
  video: HTMLVideoElement,
  onChange: (view: LiveView) => void,
  onFail: () => void,
): Live {
  const scale = PHOTO_SIZE / Math.max(video.videoWidth, video.videoHeight);
  const [width, height] = [Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale)];
  const full = createCanvas(width, height);
  // Half the size is enough to find the box.
  const half = createCanvas(Math.round(width / 2), Math.round(height / 2));

  const follower = createHelper<{ pixels: Pixels; careful: boolean }, Corners | null>(
    new Worker(new URL('./followWorker.ts', import.meta.url), { type: 'module' }),
  );
  const counters = Array.from({ length: COUNTERS }, () =>
    createHelper<{ pixels: Pixels; corners: Corners }, CountResult>(
      new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    ),
  );
  let stopped = false;
  let corners: Corners | null = null;
  let recent: LiveCount[] = [];

  const stop = () => {
    stopped = true;
    [follower, ...counters].forEach((helper) => helper.stop());
  };
  const fail = () => {
    if (stopped) return;
    stop();
    onFail();
  };
  const show = () => onChange({ width, height, corners, vote: vote(recent.map(({ counts }) => counts)) });

  const step = async () => {
    full.context.drawImage(video, 0, 0, width, height);
    half.context.drawImage(full.canvas, 0, 0, half.canvas.width, half.canvas.height);
    const counter = counters.find((helper) => !helper.isBusy());
    const small = half.read();
    const found = await follower.ask({ pixels: small, careful: counter !== undefined }, [small.data.buffer]);
    if (stopped) return;
    const before = corners;
    corners = found && (found.map(({ x, y }) => ({ x: 2 * x, y: 2 * y })) as Corners);
    show();
    const still =
      before && corners?.every((corner, i) => Math.hypot(corner.x - before[i]!.x, corner.y - before[i]!.y) < MAX_MOVE);
    if (!counter || !corners || !still) return;
    // The canvas still holds the image in which the box was found.
    const question = { pixels: full.read(), corners };
    counter.ask(question).then(({ counts }) => {
      if (stopped) return;
      recent = [...recent, { ...question, counts }].slice(-VOTES);
      show();
    }, fail);
  };

  // Browsers give no animation frames to an app in the background, so it rests there.
  const loop = () =>
    requestAnimationFrame(() => {
      if (!stopped) step().then(loop, fail);
    });
  loop();

  return {
    stop,
    take: () => {
      const result = vote(recent.map(({ counts }) => counts));
      if (!result) return null;
      const same = recent.findLast(({ counts }) => counts.join() === result.counts.join());
      return { ...(same ?? recent.at(-1)!), counts: result.counts };
    },
  };
}
