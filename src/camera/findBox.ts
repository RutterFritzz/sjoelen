import type { Pixels } from './countDiscs';
import { BOARD, FOCAL_LENGTH, projectWith, type Corners } from './geometry';

/**
 * Where the camera hangs: turned around the box, looking down, distance to its middle, tilt of the
 * phone, and the place of the middle of the box in the photo (from -0.5 to 0.5 of its size).
 */
export type Pose = [turn: number, down: number, distance: number, tilt: number, u: number, v: number];
type Vector = readonly [number, number, number];
type Score = (pose: Pose) => number;
interface Candidate {
  pose: Pose;
  value: number;
}

const { length: LENGTH, depth: DEPTH, dividers: DIVIDERS, barThickness: BAR } = BOARD;
const RIM = 0.03;

export interface FoundBox {
  corners: Corners;
  /** How well the box fits the photo, from 0 to 1. */
  score: number;
  /** To follow the box in the next image. */
  pose: Pose;
}

/**
 * From this score on the box is most likely right. In the test photos every box that was found
 * scored at least 0.77, and photos from another side at most 0.72.
 */
export const SURE_SCORE = 0.74;

/** The 3 x 4 matrix that maps a point of the board to the photo, row by row. */
function cameraMatrix([turn, down, distance, tilt, u, v]: Pose, width: number, height: number): number[] {
  const focal = FOCAL_LENGTH * Math.hypot(width, height);
  const [st, ct, sd, cd] = [Math.sin(turn), Math.cos(turn), Math.sin(down), Math.cos(down)];
  const camera = [0.5 + distance * cd * st, LENGTH / 2 - distance * cd * ct, distance * sd] as const;
  const forward = [-cd * st, cd * ct, -sd] as const;
  const right = [ct, st, 0] as const;
  const below = [sd * st, -sd * ct, -cd] as const;
  const [sr, cr] = [Math.sin(tilt), Math.cos(tilt)];
  // Turns the camera so that the middle of the box lands on (u, v).
  const [qx, qy] = [(u * width) / focal, (v * height) / focal];
  const n = Math.hypot(qx, qy, 1);
  const [ax, ay, az] = [qx / n, qy / n, 1 / n];
  const k = 1 / (1 + az);
  const matrix = Array<number>(12).fill(0);
  for (let i = 0; i < 3; i++) {
    const e = right[i]! * cr - below[i]! * sr;
    const g = right[i]! * sr + below[i]! * cr;
    const c = forward[i]!;
    const x = (1 - ax * ax * k) * e - ax * ay * k * g + ax * c;
    const y = -ax * ay * k * e + (1 - ay * ay * k) * g + ay * c;
    const z = -ax * e - ay * g + az * c;
    [x, y, z].forEach((value, axis) => {
      // Pixels are counted from the corner of the photo.
      const cell = axis === 0 ? focal * x + (width / 2) * z : axis === 1 ? focal * y + (height / 2) * z : value;
      matrix[4 * axis + i] = cell;
      matrix[4 * axis + 3]! -= cell * camera[i]!;
    });
  }
  return matrix;
}

/** A smaller, blurred copy with the logarithm of brightness and redness. */
interface Small {
  factor: number;
  width: number;
  height: number;
  light: Float32Array;
  red: Float32Array;
}

function shrink({ data, width, height }: Pixels, factor: number): Small {
  const [w, h] = [Math.floor(width / factor), Math.floor(height / factor)];
  const light = new Float32Array(w * h);
  const red = new Float32Array(w * h);
  const count = factor * factor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let j = 0; j < factor; j++) {
        for (let i = 0; i < factor; i++) {
          const at = 4 * ((y * factor + j) * width + x * factor + i);
          r += data[at]!;
          g += data[at + 1]!;
          b += data[at + 2]!;
        }
      }
      light[y * w + x] = Math.log(8 + (0.3 * r + 0.59 * g + 0.11 * b) / count);
      red[y * w + x] = Math.log((r / count + 8) / (b / count + 8));
    }
  }
  return { factor, width: w, height: h, light, red };
}

/** The place of a point in the small copy, or -1 when it is outside the photo. */
function indexOf(image: Small, m: number[], x: number, y: number, z: number): number {
  const w = (m[8]! * x + m[9]! * y + m[10]! * z + m[11]!) * image.factor;
  const px = Math.floor((m[0]! * x + m[1]! * y + m[2]! * z + m[3]!) / w);
  const py = Math.floor((m[4]! * x + m[5]! * y + m[6]! * z + m[7]!) / w);
  return px >= 0 && py >= 0 && px < image.width && py < image.height ? py * image.width + px : -1;
}

const clamp = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);
const steps = (count: number) => Array.from({ length: count }, (_, i) => (i + 0.5) / count);
const middles = DIVIDERS.map(([a, b]) => (a + b) / 2);
const lanes = [0, ...DIVIDERS.flat(), 1];
const laneMiddles = [0, 1, 2, 3].map((i) => (lanes[2 * i]! + lanes[2 * i + 1]!) / 2);

const WOOD: Vector[] = [
  ...middles.flatMap((x) => steps(7).map((t): Vector => [x, t * LENGTH, 0])),
  ...steps(7).flatMap((t): Vector[] => [
    [-RIM / 2, t * LENGTH, 0],
    [1 + RIM / 2, t * LENGTH, 0],
  ]),
  ...steps(8).flatMap((t): Vector[] => [
    [t, LENGTH + RIM / 2, 0],
    [t, -BAR / 2, 0],
  ]),
];
const FLOOR = laneMiddles.flatMap((x) => steps(6).map((t): Vector => [x, 0.08 + t * (LENGTH - 0.12), -DEPTH]));
const floorLight = new Float64Array(FLOOR.length);

/** Rough fit: light wood where the rim and dividers are, dark floor in between. */
function roughScore(image: Small, m: number[]): number {
  let seen = 0;
  for (const [x, y, z] of FLOOR) {
    const at = indexOf(image, m, x, y, z);
    if (at >= 0) floorLight[seen++] = image.light[at]!;
  }
  if (seen < FLOOR.length * 0.8) return -1;
  const floor = floorLight.subarray(0, seen).sort();
  const dark = floor[seen >> 2]!;
  let sum = 0;
  for (let i = 0; i < seen; i++) sum += clamp(1 - (floor[i]! - dark) / 0.6) / FLOOR.length;
  for (const [x, y, z] of WOOD) {
    const at = indexOf(image, m, x, y, z);
    // Outside the photo there is nothing to see.
    if (at >= 0) sum += clamp((image.light[at]! - dark) / 0.8) / WOOD.length;
  }
  return sum / 2;
}

/** Lines where the photo should change. `across` points to the light side, if there is one. */
const EDGES: { from: Vector; to: Vector; across: Vector; signed: boolean }[] = [
  ...DIVIDERS.flatMap(([a, b]): typeof EDGES => [
    { from: [a, 0.02, 0], to: [a, LENGTH - 0.02, 0], across: [1, 0, 0], signed: true },
    { from: [b, 0.02, 0], to: [b, LENGTH - 0.02, 0], across: [-1, 0, 0], signed: true },
  ]),
  { from: [0, 0, 0], to: [0, LENGTH, 0], across: [-1, 0, 0], signed: true },
  { from: [1, 0, 0], to: [1, LENGTH, 0], across: [1, 0, 0], signed: true },
  { from: [0, LENGTH, 0], to: [1, LENGTH, 0], across: [0, 1, 0], signed: true },
  { from: [0.02, 0, 0], to: [0.98, 0, 0], across: [0, -1, 0], signed: true },
  { from: [0.02, -BAR, 0], to: [0.98, -BAR, 0], across: [0, 1, 0], signed: true },
  { from: [0.02, LENGTH, -DEPTH], to: [0.98, LENGTH, -DEPTH], across: [0, 0, 1], signed: false },
];
const EDGE_STEPS = steps(16);

/** Precise fit: how clearly the photo changes along every line of the box. */
function edgeScore(image: Small, m: number[], reach: number): number {
  const { light, red } = image;
  let sum = 0;
  for (const { from, to, across, signed } of EDGES) {
    const [ax, ay, az] = [across[0] * reach, across[1] * reach, across[2] * reach];
    for (const t of EDGE_STEPS) {
      const x = from[0] + t * (to[0] - from[0]);
      const y = from[1] + t * (to[1] - from[1]);
      const z = from[2] + t * (to[2] - from[2]);
      const inside = indexOf(image, m, x + ax, y + ay, z + az);
      const outside = indexOf(image, m, x - ax, y - ay, z - az);
      if (inside < 0 || outside < 0) continue;
      const change = light[inside]! - light[outside]!;
      const color = Math.abs(red[inside]! - red[outside]!);
      sum += clamp((signed ? change : Math.abs(change)) / 0.5 + color / 0.6);
    }
  }
  return sum / EDGES.length / EDGE_STEPS.length;
}

/** Random numbers that are the same every time, so a photo always gives the same answer. */
function createRandom() {
  let seed = 7;
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  /** Mostly close to 0, sometimes further away. */
  return () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next());
}

/**
 * Improves a pose by trying random ones around it, and looking closer to where the best ones were
 * each round. It learns which numbers must change together, such as distance and looking down.
 */
function improve(
  start: Pose,
  spread: Pose,
  { rounds, tries, keep }: { rounds: number; tries: number; keep: number },
  score: Score,
  random: () => number,
): Candidate {
  let best: Candidate = { pose: start, value: score(start) };
  let middle: number[] = start;
  /** Triangle that turns six loose random numbers into a step. */
  let shape = spread.map((size, i) => spread.map((_, j) => (i === j ? size : 0)));
  for (let round = 0; round < rounds; round++) {
    const tried = [best];
    while (tried.length < tries) {
      const loose = spread.map(random);
      const pose = middle.map((value, i) => {
        let sum = value;
        for (let j = 0; j <= i; j++) sum += shape[i]![j]! * loose[j]!;
        return sum;
      }) as Pose;
      tried.push({ pose, value: score(pose) });
    }
    const top = tried.sort(byValue).slice(0, keep);
    best = top[0]!;
    middle = spread.map((_, i) => top.reduce((sum, { pose }) => sum + pose[i]!, 0) / keep);

    // The new shape follows the best poses, slightly widened so that it doesn't settle too early.
    const next = spread.map(() => Array<number>(6).fill(0));
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = i === j ? (spread[i]! * 0.01) ** 2 : 0;
        for (const { pose } of top) sum += (1.3 * (pose[i]! - middle[i]!) * (pose[j]! - middle[j]!)) / keep;
        for (let k = 0; k < j; k++) sum -= next[i]![k]! * next[j]![k]!;
        next[i]![j] = i === j ? Math.sqrt(Math.max(sum, 1e-14)) : sum / next[j]![j]!;
      }
    }
    shape = next;
  }
  return best;
}

const byValue = (a: Candidate, b: Candidate) => b.value - a.value;

/** The best poses that differ from each other, because neighbours lead to the same place. */
function pickDifferent(sorted: Candidate[], count: number, apart: Pose): Candidate[] {
  const picked: Candidate[] = [];
  for (const candidate of sorted) {
    if (picked.length === count) break;
    const isNew = picked.every(({ pose }) =>
      pose.some((value, i) => Math.abs(value - candidate.pose[i]!) > apart[i]!),
    );
    if (isNew) picked.push(candidate);
  }
  return picked;
}

/** Everything needed to judge poses in one photo. */
function lookAt(pixels: Pixels) {
  const { width, height } = pixels;
  const size = Math.max(width, height);
  const [coarse, medium, fine] = [200, 400, 800].map((length) =>
    shrink(pixels, Math.max(1, Math.round(size / length))),
  ) as [Small, Small, Small];
  const matrixOf = (pose: Pose) => cameraMatrix(pose, width, height);
  const both =
    (image: Small, reach: number): Score =>
    (pose) => {
      const matrix = matrixOf(pose);
      return roughScore(image, matrix) + edgeScore(image, matrix, reach);
    };
  return {
    rough: (pose: Pose) => roughScore(coarse, matrixOf(pose)),
    coarse: (reach: number) => both(coarse, reach),
    medium: both(medium, 0.014),
    fine: (pose: Pose) => edgeScore(fine, matrixOf(pose), 0.008),
    result: ({ pose, value }: Candidate): FoundBox => {
      const matrix = matrixOf(pose);
      return {
        corners: [
          projectWith(matrix, 0, LENGTH, 0),
          projectWith(matrix, 1, LENGTH, 0),
          projectWith(matrix, 1, 0, 0),
          projectWith(matrix, 0, 0, 0),
        ],
        score: value,
        pose,
      };
    },
  };
}

/**
 * Finds the box again in the next image of a moving camera. Much faster than `findBox`, but only
 * works close to the last pose. `careful` also looks further away, which takes twice as long: for
 * when some time has passed, or when the corners must be precise.
 */
export function followBox(pixels: Pixels, last: Pose, careful = false): FoundBox {
  const look = lookAt(pixels);
  const random = createRandom();
  const refine = (from: Pose) => {
    const { pose } = improve(from, [0.04, 0.04, 0.05, 0.025, 0.018, 0.018], { rounds: 7, tries: 50, keep: 12 }, look.medium, random);
    return improve(pose, [0.02, 0.02, 0.025, 0.012, 0.005, 0.005], { rounds: 10, tries: 60, keep: 14 }, look.fine, random);
  };
  const found = [refine(last)];
  if (careful) {
    const { pose } = improve(last, [0.1, 0.08, 0.12, 0.05, 0.05, 0.05], { rounds: 10, tries: 80, keep: 16 }, look.coarse(0.025), random);
    found.push(refine(pose));
  }
  return look.result(found.sort(byValue)[0]!);
}

/** Finds the scoring box in a photo taken from the playing side, without any help. */
export function findBox(pixels: Pixels): FoundBox {
  const look = lookAt(pixels);
  const random = createRandom();

  const starts: Candidate[] = [];
  for (const distance of [1.2, 1.4, 1.63, 1.9, 2.2]) {
    for (const down of [0.52, 0.7, 0.87, 1.05, 1.25]) {
      for (const turn of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) {
        for (let u = -0.24; u <= 0.241; u += 0.04) {
          for (let v = -0.24; v <= 0.241; v += 0.04) {
            const pose: Pose = [turn, down, distance, 0, u, v];
            starts.push({ pose, value: look.rough(pose) });
          }
        }
      }
    }
  }
  const promising = starts
    .sort(byValue)
    .slice(0, 3000)
    .map(({ pose }) => ({ pose, value: look.coarse(0.03)(pose) }))
    .sort(byValue);
  const [best] = pickDifferent(promising, 16, [0.3, 0.25, 0.35, 1, 0.05, 0.05])
    .map(({ pose }) =>
      improve(pose, [0.12, 0.1, 0.15, 0.05, 0.025, 0.025], { rounds: 10, tries: 60, keep: 14 }, look.coarse(0.025), random),
    )
    .sort(byValue)
    .slice(0, 6)
    .map(({ pose }) =>
      improve(pose, [0.06, 0.06, 0.08, 0.03, 0.012, 0.012], { rounds: 14, tries: 80, keep: 18 }, look.medium, random),
    )
    .sort(byValue)
    .slice(0, 4)
    .map(({ pose }) =>
      improve(pose, [0.04, 0.04, 0.05, 0.025, 0.008, 0.008], { rounds: 24, tries: 120, keep: 26 }, look.fine, random),
    )
    .sort(byValue);
  return look.result(best!);
}
