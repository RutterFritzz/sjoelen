import type { GateCounts } from '../domain/types';
import { BOARD, findCamera, type Camera, type Corners } from './geometry';

/** The part of ImageData that is needed. The longest side must be PHOTO_SIZE. */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** The thresholds and pixel distances below are tuned for photos of this size. */
export const PHOTO_SIZE = 1600;

const { length: LENGTH, depth: DEPTH, discRadius: RADIUS, discHeight: HEIGHT } = BOARD;
const [first, second, third] = BOARD.dividers;
/** Left and right side of each compartment. */
const LANES = [
  [0.003, first[0]],
  [first[1], second[0]],
  [second[1], third[0]],
  [third[1], 0.997],
] as const;
const WALLS = [...BOARD.dividers.flat(), 0, 1];
const MAX_LEVEL = 7;
/** How far a disc at each level can stick out of its compartment, as tall stacks lean. */
const SLACK = [0, 0.008, 0.025, 0.04, 0.055, 0.07, 0.08, 0.08];
/** Every place that is tried for a disc is a multiple of this away from the others. */
const FINEST_STEP = 0.0015;
const MIN_QUALITY = 0.6;
const MIN_QUALITY_WITHOUT_BOTTOM = 0.67;

/** The top disc of a possible stack. */
interface Candidate {
  gate: number;
  /** How many discs high the top seems to be, judging by its size and place. */
  level: number;
  x: number;
  y: number;
  /** Position and radius in the photo. */
  u: number;
  v: number;
  radius: number;
  quality: number;
  /** Edge strength around the whole disc, without the exception for tall stacks. */
  edge: number;
  brightness: number;
}

interface Stack extends Candidate {
  size: number;
  floorX: number;
  floorY: number;
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const clamp = (value: number) => (value < -1 ? -1 : value > 1 ? 1 : value);

/** Averages each pixel with its neighbours in a 5 by 5 square. */
function blur(source: Float32Array, width: number, height: number): Float32Array {
  const rows = source.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 2; x < width - 2; x++) {
      const i = y * width + x;
      rows[i] = (source[i - 2]! + source[i - 1]! + source[i]! + source[i + 1]! + source[i + 2]!) / 5;
    }
  }
  const result = source.slice();
  for (let y = 2; y < height - 2; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      result[i] =
        (rows[i - 2 * width]! + rows[i - width]! + rows[i]! + rows[i + width]! + rows[i + 2 * width]!) / 5;
    }
  }
  return result;
}

const LOG = Float64Array.from({ length: 256 }, (_, value) => Math.log(value + 8));
/** The same for a brightness in hundredths. */
const FINE_LOG = Float64Array.from({ length: 25501 }, (_, value) => Math.log(value / 100 + 8));

/** Logarithms, so the same difference means the same contrast in light and shadow. */
function readPhoto({ data, width, height }: Pixels) {
  const brightness = new Float32Array(width * height);
  const redness = new Float32Array(width * height);
  for (let i = 0; i < brightness.length; i++) {
    const r = data[4 * i]!;
    const b = data[4 * i + 2]!;
    brightness[i] = FINE_LOG[30 * r + 59 * data[4 * i + 1]! + 11 * b]!;
    redness[i] = LOG[r]! - LOG[b]!;
  }
  /** The nearest pixel, or -1 outside the photo. */
  const indexOf = (x: number, y: number) => {
    const column = Math.round(x);
    const row = Math.round(y);
    return column < 0 || row < 0 || column >= width || row >= height ? -1 : row * width + column;
  };
  const reader = (values: Float32Array) => (x: number, y: number) => values[indexOf(x, y)] ?? NaN;
  const smooth = { brightness: blur(brightness, width, height), redness: blur(redness, width, height) };
  return {
    ...smooth,
    indexOf,
    brightnessAt: reader(smooth.brightness),
    rednessAt: reader(smooth.redness),
  };
}

type Photo = ReturnType<typeof readPhoto>;

/** Tells whether a divider, a side or the gate bar hides a point from the camera. */
function hiddenBy([cameraX, cameraY, cameraZ]: Camera['position']) {
  const blocks = (wall: number, from: number, camera: number, z: number) => {
    const t = (wall - from) / (camera - from);
    return t > 0.001 && t < 1 && z + t * (cameraZ - z) < 0.004;
  };
  // A plain loop, because this runs millions of times.
  const behindWall = (x: number, z: number) => {
    for (let i = 0; i < WALLS.length; i++) if (blocks(WALLS[i]!, x, cameraX, z)) return true;
    return false;
  };
  return (x: number, y: number, z: number) =>
    z < 0.004 &&
    (behindWall(x, z) ||
      blocks(0, y, cameraY, z) ||
      blocks(-BOARD.barThickness, y, cameraY, z));
}

function findTops(photo: Photo, camera: Camera, isHidden: ReturnType<typeof hiddenBy>): Candidate[] {
  const { project, position } = camera;
  const { brightness, redness, indexOf, brightnessAt, rednessAt } = photo;
  const m = camera.matrix;

  const circle = (samples: number, nearHalf: boolean) =>
    Array.from({ length: samples }, (_, i) => {
      const angle = nearHalf
        ? (-0.45 + (0.9 * i) / (samples - 1)) * Math.PI
        : (2 * Math.PI * i) / samples;
      return { cos: Math.cos(angle), sin: Math.sin(angle) };
    });
  const circles = new Map([10, 30].map((samples) => [samples, circle(samples, false)]));
  const halves = new Map([10, 30].map((samples) => [samples, circle(samples >> 1, true)]));

  /**
   * Strength of the edge around a disc, from -1 to 1. The points go around from the side that faces
   * the camera. This runs millions of times, so it creates no objects.
   */
  const edgeAround = (x: number, y: number, z: number, points: { cos: number; sin: number }[]) => {
    const toX = position[0] - x;
    const toY = position[1] - y;
    const length = Math.sqrt(toX * toX + toY * toY);
    const facingX = (RADIUS * toX) / length;
    const facingY = (RADIUS * toY) / length;
    // The same height for every point leaves two directions to follow.
    const [m0, m1, m4, m5, m8, m9] = [m[0]!, m[1]!, m[4]!, m[5]!, m[8]!, m[9]!];
    const [baseU, baseV, baseW] = [m[2]! * z + m[3]!, m[6]! * z + m[7]!, m[10]! * z + m[11]!];
    const centerW = m8 * x + m9 * y + baseW;
    const centerU = (m0 * x + m1 * y + baseU) / centerW;
    const centerV = (m4 * x + m5 * y + baseV) / centerW;
    let sum = 0;
    let visible = 0;
    for (let i = 0; i < points.length; i++) {
      const { cos, sin } = points[i]!;
      const px = x + facingX * cos - facingY * sin;
      const py = y + facingY * cos + facingX * sin;
      if (isHidden(px, py, z)) continue;
      const w = m8 * px + m9 * py + baseW;
      const u = (m0 * px + m1 * py + baseU) / w;
      const v = (m4 * px + m5 * py + baseV) / w;
      let du = u - centerU;
      let dv = v - centerV;
      const distance = Math.sqrt(du * du + dv * dv) / 4;
      du /= distance;
      dv /= distance;
      const inside = indexOf(u - du, v - dv);
      const outside = indexOf(u + du, v + dv);
      if (inside < 0 || outside < 0) continue;
      const darker = (brightness[inside]! - brightness[outside]!) / 0.35;
      const redder = (redness[outside]! - redness[inside]!) / 0.3;
      // In front is the disc's own side: darker or redder. Behind it can be anything.
      sum +=
        cos > -0.1 ? clamp(darker + redder) : 0.9 * Math.min(1, Math.abs(darker) + Math.abs(redder));
      visible++;
    }
    return visible < points.length * 0.3 ? -1 : sum / visible;
  };
  // Tall stacks stick out above the back wall, where the table can be as light as the disc.
  const topEdge = (x: number, y: number, level: number, samples: number) => {
    const z = level * HEIGHT - DEPTH;
    const whole = edgeAround(x, y, z, circles.get(samples)!);
    return level < 3 ? whole : Math.max(whole, 0.95 * edgeAround(x, y, z, halves.get(samples)!));
  };

  const candidates: Candidate[] = [];
  LANES.forEach(([left, right], gate) => {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const slack = SLACK[level]!;
      const z = level * HEIGHT - DEPTH;
      const minX = left + RADIUS - slack;
      const maxX = right - RADIUS + slack;
      const maxY = LENGTH - RADIUS + slack;
      const fits = (x: number, y: number) =>
        x >= minX && x <= maxX && y >= RADIUS - 0.012 && y <= maxY;

      // Many starting points climb to the same place, so remember what was measured where.
      const measured = new Map<number, number>();
      const edgeAt = (px: number, py: number) => {
        const key = Math.round((px - minX) / FINEST_STEP) * 4096 + Math.round(py / FINEST_STEP + 8);
        let value = measured.get(key);
        if (value === undefined) {
          value = topEdge(px, py, level, 30);
          measured.set(key, value);
        }
        return value;
      };

      for (let startY = RADIUS - 0.01; startY <= maxY; startY += 0.015) {
        for (let startX = minX; startX <= maxX; startX += 0.015) {
          if (topEdge(startX, startY, level, 10) < 0.35) continue;
          let [x, y] = [startX, startY];
          let edge = edgeAt(x, y);
          if (edge < 0.35) continue;
          // Move to the place with the strongest edge.
          for (const step of [4 * FINEST_STEP, 2 * FINEST_STEP, FINEST_STEP]) {
            for (let moved = true; moved; ) {
              moved = false;
              for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
                if (!fits(x + dx, y + dy)) continue;
                const next = edgeAt(x + dx, y + dy);
                if (next > edge + 1e-6) {
                  edge = next;
                  x += dx;
                  y += dy;
                  moved = true;
                }
              }
            }
          }
          if (edge < 0.55) continue;

          // The top of a disc has one colour, even when a shadow falls over it.
          const colors: number[] = [];
          const lights: number[] = [];
          for (let i = 0; i < 17; i++) {
            const distance = i === 0 ? 0 : (i < 9 ? 0.45 : 0.75) * RADIUS;
            const px = x + distance * Math.cos((i * Math.PI) / 4);
            const py = y + distance * Math.sin((i * Math.PI) / 4);
            if (isHidden(px, py, z)) continue;
            const point = project(px, py, z);
            colors.push(rednessAt(point.x, point.y));
            lights.push(brightnessAt(point.x, point.y));
          }
          if (colors.length < 4) continue;
          const color = average(colors);
          const spread = Math.sqrt(average(colors.map((value) => (value - color) ** 2)));
          if (!(color <= 0.95 && spread <= 0.16)) continue;

          const center = project(x, y, z);
          const side = project(x + RADIUS, y, z);
          candidates.push({
            gate,
            level,
            x,
            y,
            u: center.x,
            v: center.y,
            radius: Math.hypot(side.x - center.x, side.y - center.y),
            quality: edge - 2 * Math.max(0, spread - 0.04) - 0.01 * level,
            edge: edgeAround(x, y, z, circles.get(30)!),
            brightness: average(lights),
          });
        }
      }
    }
  });
  return candidates.sort((a, b) => b.quality - a.quality);
}

/**
 * Estimates how many discs lie behind each gate, from a photo taken from the playing side.
 * It finds the top disc of every stack, then follows its side down to where it meets the floor.
 */
export function countDiscs(pixels: Pixels, corners: Corners): GateCounts {
  const photo = readPhoto(pixels);
  const camera = findCamera(corners, pixels.width, pixels.height);
  const { project, position } = camera;
  const isHidden = hiddenBy(position);
  const candidates = findTops(photo, camera, isHidden);

  /** The same spot in the photo, but for a stack of another height. */
  const slide = (top: Candidate, size: number) => {
    const t = ((size - top.level) * HEIGHT) / (position[2] - (top.level * HEIGHT - DEPTH));
    return [top.x + t * (position[0] - top.x), top.y + t * (position[1] - top.y)] as const;
  };

  /** Brightness down the front of a stack, in steps of a quarter disc. Stops at whatever covers it. */
  const sideProfile = (x: number, y: number, topZ: number) => {
    const facing = Math.atan2(position[1] - y, position[0] - x);
    const profile: number[] = [];
    for (let step = 1; step < 34; step++) {
      const z = topZ - (step * HEIGHT) / 4;
      const samples: number[] = [];
      for (let i = -8; i <= 8; i++) {
        const px = x + RADIUS * Math.cos(facing + i * 0.12);
        const py = y + RADIUS * Math.sin(facing + i * 0.12);
        if (z >= -DEPTH - 1e-9 && isHidden(px, py, z)) continue;
        const point = project(px, py, z);
        samples.push(photo.brightnessAt(point.x, point.y));
      }
      if (samples.length < 5) break;
      samples.sort((a, b) => a - b);
      const value = samples[samples.length >> 1]!;
      if (profile.length > 1 && value - profile.at(-2)! > 0.5) {
        profile.pop();
        break;
      }
      if (profile.length > 0 && value - profile.at(-1)! > 0.45) break;
      profile.push(value);
    }
    return profile;
  };

  /** Looks for the step from the light side of the stack to the dark floor. */
  const sizeFromBottom = (top: Candidate): number | null => {
    const [left, right] = LANES[top.gate]!;
    let strongest = 0.15;
    let result: number | null = null;
    for (let size = 1; size <= MAX_LEVEL + 1; size++) {
      const [x, y] = slide(top, size);
      const lean = 0.012 + 0.008 * (size - 1);
      if (x < left + RADIUS - lean || x > right - RADIUS + lean) continue;
      if (y > LENGTH - RADIUS + lean || y < RADIUS - 0.02) continue;
      const profile = sideProfile(x, y, size * HEIGHT - DEPTH);
      for (let i = Math.max(1, 4 * size - 2); i <= 4 * size + 1 && i < profile.length; i++) {
        const drop = average(profile.slice(Math.max(0, i - 3), i)) - average(profile.slice(i, i + 3));
        const strength = drop - 0.02 * Math.abs(i - (4 * size - 0.6));
        if (strength > strongest) {
          strongest = strength;
          result = size;
        }
      }
    }
    return result;
  };

  /** Without a visible bottom: at least what can be seen, or one more if the top fits that better. */
  const sizeFromTop = (top: Candidate, visible: number): number => {
    const least = Math.max(1, Math.ceil((visible - 1) / 4));
    const edgeAt = (level: number) =>
      Math.max(
        0,
        ...candidates
          .filter(
            (other) =>
              other.level === level &&
              other.gate === top.gate &&
              Math.hypot(other.u - top.u, other.v - top.v) < 0.15 * top.radius,
          )
          .map((other) => other.edge),
      );
    return least < MAX_LEVEL && edgeAt(least + 1) > edgeAt(least) + 0.03 ? least + 1 : least;
  };

  /** A lower disc of a leaning stack also looks like a top, but is darker than the real one. */
  const isLowerDiscOf = (stack: Stack, top: Candidate) => {
    if (stack.gate !== top.gate || top.brightness >= stack.brightness - 0.12) return false;
    for (let below = 1; below < stack.size; below++) {
      const point = project(stack.x, stack.y, (stack.level - below) * HEIGHT - DEPTH);
      if (Math.hypot(point.x - top.u, point.y - top.v) < 0.4 * top.radius) return true;
    }
    return false;
  };

  const stacks: Stack[] = [];
  for (const top of candidates) {
    if (top.quality < MIN_QUALITY) break;
    if (stacks.some((stack) => Math.hypot(top.u - stack.u, top.v - stack.v) < 0.85 * stack.radius)) continue;
    if (stacks.some((stack) => isLowerDiscOf(stack, top))) continue;

    const visible = sideProfile(top.x, top.y, top.level * HEIGHT - DEPTH).length;
    if (top.level >= 3 && visible < 4 * (top.level - 2)) continue;
    const measured = sizeFromBottom(top);
    if (measured === null) {
      if (visible >= 20 || top.quality < MIN_QUALITY_WITHOUT_BOTTOM) continue;
    } else if (Math.abs(top.level - measured) > 1) {
      continue;
    }
    const size = measured ?? sizeFromTop(top, visible);
    const [floorX, floorY] = slide(top, size);
    const overlaps = stacks.some(
      (stack) =>
        stack.gate === top.gate &&
        Math.hypot(stack.floorX - floorX, stack.floorY - floorY) < 1.3 * RADIUS,
    );
    if (!overlaps) stacks.push({ ...top, size, floorX, floorY });
  }

  const counts: GateCounts = [0, 0, 0, 0];
  for (const stack of stacks) counts[stack.gate]! += stack.size;
  return counts;
}
