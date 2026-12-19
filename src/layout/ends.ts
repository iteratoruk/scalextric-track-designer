import { getDef } from "../catalogue";
import { SLOT_OFFSET } from "../catalogue/track";
import type { Connector, Mate, Placed } from "../types";

// A two-lane end joins one other two-lane end, or a single-lane end on either
// half, or on both. Its halves are numbered after a piece's connectors, left then
// right looking out of each, and only take up space in `mates` while one is joined.

/** What an end can join: "whole" joins whole; "single" joins single, or "half". */
type Kind = "whole" | "half" | "single";

export type End = { uid: string; idx: number };

function resolve(defId: string, idx: number): { kind: Kind; base: number; side: -1 | 0 | 1 } {
  const { connectors } = getDef(defId);
  if (idx < connectors.length) return { kind: connectors[idx]!.singleLane ? "single" : "whole", base: idx, side: 0 };
  const half = idx - connectors.length;
  return { kind: "half", base: half >> 1, side: half % 2 === 0 ? -1 : 1 };
}

const halvesOf = (defId: string, base: number): [number, number] => {
  const first = getDef(defId).connectors.length + 2 * base;
  return [first, first + 1];
};

/** The connector that an end is, or is half of. */
export const baseOf = (defId: string, idx: number): number => resolve(defId, idx).base;

/** Where an end is on its piece, and which way it faces. */
export function endOn(defId: string, idx: number): Connector {
  const { base, side } = resolve(defId, idx);
  const c = getDef(defId).connectors[base]!;
  if (side === 0) return c;
  const a = (c.angle * Math.PI) / 180;
  return {
    pos: { x: c.pos.x - side * SLOT_OFFSET * Math.sin(a), y: c.pos.y + side * SLOT_OFFSET * Math.cos(a) },
    angle: c.angle,
  };
}

/** Whether a piece has an end numbered `idx`. */
export function hasEnd(defId: string, idx: number): boolean {
  const { connectors } = getDef(defId);
  if (!Number.isInteger(idx) || idx < 0 || idx >= 3 * connectors.length) return false;
  return idx < connectors.length || !connectors[resolve(defId, idx).base]!.singleLane;
}

export function canJoin(a: { defId: string; idx: number }, b: { defId: string; idx: number }): boolean {
  const kinds = [resolve(a.defId, a.idx).kind, resolve(b.defId, b.idx).kind];
  return kinds.every((k) => k === "whole") || (kinds.includes("single") && !kinds.includes("whole"));
}

const isFree = (p: Placed, idx: number) => !p.mates[idx];

/** Every end that could still be joined, in any way: an unused two-lane end
 *  counts whole and as each of its halves. */
export function freeEnds(piece: Placed): number[] {
  return getDef(piece.defId).connectors.flatMap((c, base) => {
    if (!isFree(piece, base)) return [];
    if (c.singleLane) return [base];
    const halves = halvesOf(piece.defId, base).filter((h) => isFree(piece, h));
    return halves.length === 2 ? [base, ...halves] : halves;
  });
}

/** The ends left open, as someone looking at the track would count them: an
 *  unused two-lane end is one, and so is the other half of one half used. */
export function openEnds(piece: Placed): number[] {
  const free = freeEnds(piece);
  return free.filter((idx) => {
    const { kind, base } = resolve(piece.defId, idx);
    return kind !== "half" || !free.includes(base);
  });
}

/** The lanes an end takes up, so that ends sharing one can be told apart. */
export function lanesOf(piece: Placed, idx: number): string[] {
  const halves = resolve(piece.defId, idx).kind === "whole" ? halvesOf(piece.defId, idx) : [idx];
  return halves.map((h) => `${piece.uid}#${h}`);
}

/** A piece's mates with one end joined, or freed. */
export function withMate(piece: Placed, idx: number, mate: Mate | null): (Mate | null)[] {
  const count = getDef(piece.defId).connectors.length;
  const mates = Array.from({ length: Math.max(piece.mates.length, idx + 1) }, (_, i) => piece.mates[i] ?? null);
  mates[idx] = mate;
  while (mates.length > count && mates.at(-1) === null) mates.pop();
  return mates;
}
