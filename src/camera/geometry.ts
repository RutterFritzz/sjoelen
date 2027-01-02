export interface Point {
  x: number;
  y: number;
}

/**
 * The inner corners of the scoring box, on top of its rim, seen from the playing side:
 * far left, far right, near right (at the gate bar), near left.
 */
export type Corners = [Point, Point, Point, Point];

type Vector = [number, number, number];

/**
 * Board sizes, measured from photos. The unit is the inner width of the box. x runs from left to
 * right, y from the gate bar to the back wall, and z upwards from the top of the rim.
 */
export const BOARD = {
  length: 0.82,
  /** Height of the rim above the floor. */
  depth: 0.108,
  /** Left and right side of each divider. */
  dividers: [
    [0.236, 0.263],
    [0.485, 0.511],
    [0.745, 0.77],
  ],
  barThickness: 0.045,
  discRadius: 0.0695,
  discHeight: 0.0355,
} as const;

/** Focal length of a normal phone camera, as a part of the photo's diagonal. */
export const FOCAL_LENGTH = 0.5425;

/** Solves a set of linear equations by elimination. */
function solve(matrix: number[][], values: number[]): number[] {
  const rows = matrix.map((row, i) => [...row, values[i]!]);
  const size = rows.length;
  for (let i = 0; i < size; i++) {
    let pivot = i;
    for (let j = i; j < size; j++) {
      if (Math.abs(rows[j]![i]!) > Math.abs(rows[pivot]![i]!)) pivot = j;
    }
    [rows[i], rows[pivot]] = [rows[pivot]!, rows[i]!];
    for (let j = 0; j < size; j++) {
      if (j === i) continue;
      const factor = rows[j]![i]! / rows[i]![i]!;
      for (let k = i; k <= size; k++) rows[j]![k]! -= factor * rows[i]![k]!;
    }
  }
  return rows.map((row, i) => row[size]! / row[i]!);
}

/** The matrix that maps the rim of the box to the photo. */
function homography(corners: Corners): number[] {
  const { length } = BOARD;
  const board = [
    [0, length],
    [1, length],
    [1, 0],
    [0, 0],
  ] as const;
  const matrix: number[][] = [];
  const values: number[] = [];
  corners.forEach((corner, i) => {
    const [x, y] = board[i]!;
    matrix.push([x, y, 1, 0, 0, 0, -corner.x * x, -corner.x * y]);
    matrix.push([0, 0, 0, x, y, 1, -corner.y * x, -corner.y * y]);
    values.push(corner.x, corner.y);
  });
  return [...solve(matrix, values), 1];
}

/** Maps a point on the rim to the photo. Cheaper than a full camera, for drawing the outline. */
export function rimProjection(corners: Corners): (x: number, y: number) => Point {
  const h = homography(corners);
  return (x, y) => {
    const w = h[6]! * x + h[7]! * y + 1;
    return { x: (h[0]! * x + h[1]! * y + h[2]!) / w, y: (h[3]! * x + h[4]! * y + h[5]!) / w };
  };
}

/** False when the corners are swapped or folded over, so they can't be a box seen from above. */
export function isValidBox(corners: Corners): boolean {
  return corners.every((corner, i) => {
    const next = corners[(i + 1) % 4]!;
    const after = corners[(i + 2) % 4]!;
    const turn = (next.x - corner.x) * (after.y - next.y) - (next.y - corner.y) * (after.x - next.x);
    return turn > 100;
  });
}

/** Maps a point of the board to the photo with a 3 x 4 matrix. */
export function projectWith(m: number[], x: number, y: number, z: number): Point {
  const w = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
  return {
    x: (m[0]! * x + m[1]! * y + m[2]! * z + m[3]!) / w,
    y: (m[4]! * x + m[5]! * y + m[6]! * z + m[7]!) / w,
  };
}

export interface Camera {
  /** Where the camera hung, in board units. */
  position: Vector;
  /** The 3 x 4 matrix behind `project`, row by row, for code that runs millions of times. */
  matrix: number[];
  project: (x: number, y: number, z: number) => Point;
}

/** Works out where the photo was taken from. */
export function findCamera(corners: Corners, width: number, height: number): Camera {
  const h = homography(corners);
  const focal = FOCAL_LENGTH * Math.hypot(width, height);
  const centerX = width / 2;
  const centerY = height / 2;
  const column = (i: number): Vector => [
    (h[i]! - centerX * h[6 + i]!) / focal,
    (h[3 + i]! - centerY * h[6 + i]!) / focal,
    i === 2 ? 1 : h[6 + i]!,
  ];
  const [a, b, c] = [column(0), column(1), column(2)];
  const scale = 2 / (Math.hypot(...a) + Math.hypot(...b));
  const scaled = (v: Vector): Vector => [v[0] * scale, v[1] * scale, v[2] * scale];
  const [right, away, offset] = [scaled(a), scaled(b), scaled(c)];
  const up: Vector = [
    right[1] * away[2] - right[2] * away[1],
    right[2] * away[0] - right[0] * away[2],
    right[0] * away[1] - right[1] * away[0],
  ];
  const lengthSquared = right[0] ** 2 + right[1] ** 2 + right[2] ** 2;
  const along = (v: Vector) =>
    -(v[0] * offset[0] + v[1] * offset[1] + v[2] * offset[2]) / lengthSquared;

  const columns = [right, away, up, offset];
  const matrix = [
    ...columns.map((v) => focal * v[0] + centerX * v[2]),
    ...columns.map((v) => focal * v[1] + centerY * v[2]),
    ...columns.map((v) => v[2]),
  ];
  return {
    position: [along(right), along(away), along(up)],
    matrix,
    project: (x, y, z) => projectWith(matrix, x, y, z),
  };
}
