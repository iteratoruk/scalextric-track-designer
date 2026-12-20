import { rotate } from "../canvas/snap";
import { getDef } from "../catalogue";
import { TRACK_WIDTH } from "../catalogue/track";
import type { PieceDef, Placed, Track, Vec } from "../types";
import { bankLift } from "./banking";
import { worldBounds, type Rect } from "./bounds";
import { heightsOf, type Heights } from "./heights";

/** The clear height under a C8295's deck, in mm: the one gap we know cars fit
 *  through. Its deck is 70 mm above the track below, and 7.6 mm thick. */
export const CAR_CLEARANCE = 62;
const THICKNESS = 7.6;

/** One piece of track passing over another, or running into it. */
export type Crossing = {
  upper: string;
  lower: string;
  /** The least space between them, in mm. Zero or less if they collide. */
  clear: number;
  /** Where that is. */
  at: Vec;
};

/** How closely to look for overlaps, and how far pieces can overlap unnoticed, in
 *  mm. Real joints flex, so track laid side by side can seem to touch. */
const STEP = 12;
const SLACK = 5;

/** Every place where track that isn't joined shares the same floor. */
export function crossings(track: Track, heights: Heights = heightsOf(track)): Crossing[] {
  const pieces = track.pieces
    .filter((p) => getDef(p.defId).connectors.length > 0)
    .map((piece) => ({ piece, box: worldBounds(piece), ends: heights.of(piece), middle: heights.middleOf(piece) }));
  const found: Crossing[] = [];
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const [a, b] = [pieces[i]!, pieces[j]!];
      const apart =
        a.box.x > b.box.x + b.box.w || b.box.x > a.box.x + a.box.w || a.box.y > b.box.y + b.box.h || b.box.y > a.box.y + a.box.h;
      if (apart || a.piece.mates.some((m) => m?.uid === b.piece.uid)) continue;
      const crossed = crossing(a, b);
      if (crossed) found.push(crossed);
    }
  }
  return found;
}

type Laid = { piece: Placed; box: Rect; ends: number[]; middle: number | null };

function crossing(a: Laid, b: Laid): Crossing | null {
  let closest: { gap: number; at: Vec } | null = null;
  let over = 0; // how far a is above b, all told
  let [x, y, count] = [0, 0, 0];
  const under = getDef(b.piece.defId);
  for (const { part, p } of samples(getDef(a.piece.defId))) {
    const turned = rotate(p, a.piece.rotation);
    const at = { x: a.piece.pos.x + turned.x, y: a.piece.pos.y + turned.y };
    const { x: left, y: top, w, h } = b.box;
    if (at.x < left || at.x > left + w || at.y < top || at.y > top + h) continue;
    const q = rotate({ x: at.x - b.piece.pos.x, y: at.y - b.piece.pos.y }, -b.piece.rotation);
    under.outline.forEach((shape, i) => {
      if (!isInside(shape, q)) return;
      const gap = heightOn(a, part, p) - heightOn(b, i, q);
      over += gap;
      if (!closest || Math.abs(gap) < Math.abs(closest.gap) - 0.5) {
        closest = { gap, at };
        [x, y, count] = [0, 0, 0];
      }
      if (Math.abs(Math.abs(gap) - Math.abs(closest.gap)) <= 0.5) {
        x += at.x;
        y += at.y;
        count++;
      }
    });
  }
  if (!closest) return null;
  const [upper, lower] = over >= 0 ? [a, b] : [b, a];
  return {
    upper: upper.piece.uid,
    lower: lower.piece.uid,
    clear: Math.abs((closest as { gap: number }).gap) - THICKNESS,
    at: { x: x / count, y: y / count },
  };
}

/** Points all over a piece, in its local frame, with the part of it each is on. */
function samples(def: PieceDef): { part: number; p: Vec }[] {
  const cached = sampled.get(def);
  if (cached) return cached;
  const points = def.outline.flatMap((shape, part) => {
    const xs = shape.map((p) => p.x);
    const ys = shape.map((p) => p.y);
    const out: { part: number; p: Vec }[] = [];
    for (let x = Math.min(...xs) + STEP / 2; x < Math.max(...xs); x += STEP) {
      for (let y = Math.min(...ys) + STEP / 2; y < Math.max(...ys); y += STEP) {
        if (isInside(shape, { x, y })) out.push({ part, p: { x, y } });
      }
    }
    return out;
  });
  sampled.set(def, points);
  return points;
}
const sampled = new WeakMap<PieceDef, { part: number; p: Vec }[]>();

/** Whether a point is well inside a shape, not just at its edge. */
/** Whether two pieces lie on the same floor, by more than a tenth of either. Less is
 *  only borders meeting at their corners. */
export function shareFloor(a: Placed, b: Placed): boolean {
  const [p, q] = [worldBounds(a), worldBounds(b)];
  if (p.x >= q.x + q.w || q.x >= p.x + p.w || p.y >= q.y + q.h || q.y >= p.y + p.h) return false;
  const covered = (piece: Placed, by: Placed) => {
    const points = samples(getDef(piece.defId));
    const { outline } = getDef(by.defId);
    const on = points.filter(({ p }) => {
      const r = rotate(p, piece.rotation);
      const local = rotate({ x: piece.pos.x + r.x - by.pos.x, y: piece.pos.y + r.y - by.pos.y }, -by.rotation);
      return outline.some((shape) => isInside(shape, local));
    });
    return on.length > points.length / 10;
  };
  return covered(a, b) || covered(b, a);
}

function isInside(shape: Vec[], p: Vec): boolean {
  let inside = false;
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i]!;
    const b = shape[(i + 1) % shape.length]!;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    if (a.y > p.y !== b.y > p.y && p.x < a.x + (dx * (p.y - a.y)) / dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) < SLACK) return false;
  }
  return inside;
}

/** How high a piece is at a point on one part of it. */
function heightOn({ piece, ends, middle }: Laid, part: number, p: Vec): number {
  const { connectors, arc } = getDef(piece.defId);
  // A crossing's outline is its two roads, and then a bridge's posts.
  if (connectors.length === 4 && part > 1) return 0;
  const [i, j] = connectors.length === 4 && part === 1 ? [2, 3] : [0, 1];
  const [a, b] = [connectors[i]!.pos, connectors[j]!.pos];
  if (middle !== null) {
    // Each arm slopes on its own, from where the roads cross, at the origin.
    const out = part === 1 ? p.y : p.x;
    const [arm, end] = out < 0 ? [a, ends[i]!] : [b, ends[j]!];
    return middle + (end - middle) * Math.min(1, Math.abs(out) / Math.hypot(arm.x, arm.y));
  }
  const along = arc
    ? Math.atan2(p.x, arc.centreRadius - p.y) / ((arc.angleDeg * Math.PI) / 180)
    : ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
  const lift = arc ? bankLift(piece, Math.hypot(p.x, arc.centreRadius - p.y)) : 0;
  return ends[i]! + (ends[j]! - ends[i]!) * Math.max(0, Math.min(1, along)) + lift;
}

/** The pieces in the order to draw them, so that track covers what it passes over.
 *  The selected one goes as late as it can, or its neighbours cover its outline. */
export function drawingOrder(
  track: Track, heights: Heights, crossed: Crossing[], selectedUid: string | null = null,
): Placed[] {
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  const level = (p: Placed): number => {
    const host = p.host && byUid.get(p.host);
    if (host) return level(host);
    const ends = heights.of(p);
    return ends.length === 0 ? 0 : ends.reduce((sum, h) => sum + h, 0) / ends.length;
  };
  const order = track.pieces
    .map((piece) => ({ piece, level: Math.round(level(piece) * 100) }))
    .sort((a, b) => a.level - b.level)
    .map(({ piece }) => piece);
  const selected = order.find((p) => p.uid === selectedUid);
  if (!selected) return order;
  const rest = order.filter((p) => p !== selected);
  const above = new Set(crossed.filter((c) => c.lower === selectedUid && c.clear > 0).map((c) => c.upper));
  const first = rest.findIndex((p) => above.has(p.uid));
  rest.splice(first === -1 ? rest.length : first, 0, selected);
  return rest;
}

/** The sides of a piece, in its local frame, without the ends it joins by. */
export function sidesOf({ outline, connectors }: PieceDef): [Vec, Vec][] {
  const atEnd = (p: Vec) =>
    connectors.some(({ pos, angle }) => {
      const a = (angle * Math.PI) / 180;
      const [dx, dy] = [p.x - pos.x, p.y - pos.y];
      return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < 1 && Math.hypot(dx, dy) < TRACK_WIDTH / 2 - 1;
    });
  return outline.flatMap((shape) =>
    shape.flatMap((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      return atEnd({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) ? [] : [[a, b] as [Vec, Vec]];
    }),
  );
}
