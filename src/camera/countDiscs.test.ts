import { expect, it } from 'vitest';
import { countDiscs, type Pixels } from './countDiscs';
import { findBox, SURE_SCORE } from './findBox';
import { createFollower } from './follow';
import { BOARD, findCamera, isValidBox, type Corners, type Point } from './geometry';

const WIDTH = 1200;
const HEIGHT = 1600;
const corners: Corners = [
  { x: 225, y: 620 },
  { x: 800, y: 590 },
  { x: 990, y: 990 },
  { x: 170, y: 1070 },
];
const { discRadius, discHeight, depth } = BOARD;

/** Draws a dark floor with stacks on it: light tops, darker sides. */
function draw(stacks: { x: number; y: number; size: number }[]): Pixels {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < WIDTH * HEIGHT; i++) data.set([80, 48, 40, 255], i * 4);
  const { project } = findCamera(corners, WIDTH, HEIGHT);
  const disc = (x: number, y: number, z: number, color: number[]) => {
    const edge: Point[] = Array.from({ length: 48 }, (_, i) =>
      project(x + discRadius * Math.cos((i * Math.PI) / 24), y + discRadius * Math.sin((i * Math.PI) / 24), z),
    );
    const top = Math.ceil(Math.min(...edge.map((p) => p.y)));
    const bottom = Math.floor(Math.max(...edge.map((p) => p.y)));
    for (let row = top; row <= bottom; row++) {
      const crossings = edge.flatMap((p, i) => {
        const q = edge[(i + 1) % edge.length]!;
        return p.y <= row !== q.y <= row ? [p.x + ((row - p.y) / (q.y - p.y)) * (q.x - p.x)] : [];
      });
      for (let column = Math.ceil(Math.min(...crossings)); column <= Math.max(...crossings); column++) {
        data.set(color, (row * WIDTH + column) * 4);
      }
    }
  };
  for (const { x, y, size } of [...stacks].sort((a, b) => b.y - a.y)) {
    for (let step = 0; step < size * 10; step++) {
      disc(x, y, (step / 10) * discHeight - depth, [125, 88, 62]);
    }
    disc(x, y, size * discHeight - depth, [205, 175, 145]);
  }
  return { data, width: WIDTH, height: HEIGHT };
}

/** Draws an empty wooden box with a dark floor, on a middle grey table. */
function drawBox(): Pixels {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < WIDTH * HEIGHT; i++) data.set([120, 120, 120, 255], i * 4);
  const { project } = findCamera(corners, WIDTH, HEIGHT);
  const { length, dividers, barThickness } = BOARD;
  const plate = (x0: number, x1: number, y0: number, y1: number, z: number, color: number[]) => {
    for (let x = x0; x <= x1; x += 0.0008) {
      for (let y = y0; y <= y1; y += 0.0008) {
        const p = project(x, y, z);
        data.set(color, (Math.round(p.y) * WIDTH + Math.round(p.x)) * 4);
      }
    }
  };
  const wood = [215, 180, 140];
  // Back wall inside the box, then the floor, then everything at the height of the rim.
  for (let z = -depth; z < 0; z += 0.0008) plate(0, 1, length, length, z, [150, 115, 85]);
  plate(0, 1, 0, length, -depth, [80, 48, 40]);
  plate(-0.03, 0, 0, length + 0.03, 0, wood);
  plate(1, 1.03, 0, length + 0.03, 0, wood);
  plate(0, 1, length, length + 0.03, 0, wood);
  plate(-0.03, 1.03, -barThickness, 0, 0, wood);
  for (const [left, right] of dividers) plate(left, right, 0, length, 0, wood);
  return { data, width: WIDTH, height: HEIGHT };
}

it('counts loose discs and stacks behind each gate', () => {
  const photo = draw([
    { x: 0.12, y: 0.2, size: 1 },
    { x: 0.12, y: 0.6, size: 2 },
    { x: 0.37, y: 0.5, size: 3 },
    { x: 0.63, y: 0.3, size: 1 },
    { x: 0.63, y: 0.55, size: 1 },
  ]);
  expect(countDiscs(photo, corners)).toEqual([3, 3, 2, 0]);
});

it('counts nothing on an empty board', () => {
  expect(countDiscs(draw([]), corners)).toEqual([0, 0, 0, 0]);
});

it('recognises corners in the wrong place', () => {
  const [a, b, c, d] = corners;
  expect(isValidBox(corners)).toBe(true);
  expect(isValidBox([b, a, c, d])).toBe(false);
  expect(isValidBox([b, a, d, c])).toBe(false);
});

it('finds the box by itself, and is not sure without one', () => {
  const box = drawBox();
  const found = findBox(box);
  expect(found.score).toBeGreaterThan(SURE_SCORE);
  found.corners.forEach((corner, i) => {
    expect(Math.hypot(corner.x - corners[i]!.x, corner.y - corners[i]!.y)).toBeLessThan(15);
  });

  const nothing = { ...box, data: new Uint8ClampedArray(box.data.length).fill(120) };
  expect(findBox(nothing).score).toBeLessThan(SURE_SCORE);
});

it('follows the box while the camera moves, and lets go when it is gone', () => {
  const box = drawBox();
  const moved = (dx: number, dy: number): Pixels => {
    const data = new Uint8ClampedArray(box.data.length).fill(120);
    for (let y = dy; y < HEIGHT; y++) {
      const from = 4 * (y - dy) * WIDTH;
      data.set(box.data.subarray(from, from + 4 * (WIDTH - dx)), 4 * (y * WIDTH + dx));
    }
    return { ...box, data };
  };
  const nothing = { ...box, data: new Uint8ClampedArray(box.data.length).fill(120) };
  const follow = createFollower();
  expect(follow(nothing, false)).toBeNull();
  expect(follow(box, false)).not.toBeNull();
  for (const step of [15, 30]) {
    follow(moved(step, step), false)!.forEach((corner, i) => {
      const [x, y] = [corners[i]!.x + step, corners[i]!.y + step];
      expect(Math.hypot(corner.x - x, corner.y - y)).toBeLessThan(15);
    });
  }
  expect(follow(nothing, false)).toBeNull();
  // Finds it again where it was.
  expect(follow(moved(30, 30), false)).not.toBeNull();
});
