import type { Vec } from "../types";

/** The part of a shape on the side of a line where `side` is positive. */
export function cut(pts: Vec[], side: (p: Vec) => number): Vec[] {
  return pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const [a, b] = [side(p), side(q)];
    const kept = a >= 0 ? [p] : [];
    if (a >= 0 === b >= 0) return kept;
    const t = a / (a - b);
    return [...kept, { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }];
  });
}

/** The area those corners enclose. */
export function area(pts: Vec[]): number {
  return Math.abs(pts.reduce((sum, p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    return sum + p.x * q.y - q.x * p.y;
  }, 0)) / 2;
}

/** The middle of the ground those corners enclose. */
export function centroid(pts: Vec[]): Vec {
  let [x, y, twiceArea] = [0, 0, 0];
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const cross = p.x * q.y - q.x * p.y;
    x += (p.x + q.x) * cross;
    y += (p.y + q.y) * cross;
    twiceArea += cross;
  });
  return { x: x / (3 * twiceArea), y: y / (3 * twiceArea) };
}

/** The corners of the rectangle between two opposite ones. */
export const rectangle = (x0: number, y0: number, x1: number, y1: number): Vec[] =>
  [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

const STEP_DEG = 2; // within 0.2 mm of the true arc at the widest radius

/** A bend between two radii, about a centre at (0, R), as a many-sided shape. */
export function bend(R: number, outer: number, inner: number, angleDeg: number): Vec[] {
  const n = Math.ceil(angleDeg / STEP_DEG);
  const arc = (r: number) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((i / n) * angleDeg * Math.PI) / 180;
      return { x: r * Math.sin(a), y: R - r * Math.cos(a) };
    });
  return [...arc(outer), ...arc(inner).reverse()];
}

export const disc = (cx: number, cy: number, r: number): Vec[] =>
  Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
