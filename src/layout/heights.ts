import { worldConnector } from "../canvas/snap";
import { getDef } from "../catalogue";
import type { Placed, Track, Vec } from "../types";
import { baseOf, type End } from "./ends";

// How high the track is. Only joints have heights of their own: a bridge fixes its
// ends, a joint can be held at a height, and the rest follows. Track comes down
// from a raised joint to the floor at a ramp's slope, and between two heights that
// are given it slopes evenly.

/** The steepest climb that counts as sound: the 70 mm up to a C8295's deck in
 *  875 mm of track, as the official Track Designer's layouts have it. */
export const RAMP_GRADIENT = 70 / 875;

/** The highest a joint can be held, in mm. */
export const MAX_HEIGHT = 1000;

/** A place where ends of track meet, or one end that is free. */
export type Joint = {
  /** Whole ends only: a joint on half an end is listed as the end. */
  ends: End[];
  at: Vec;
  /** How high it is above the floor, in mm. */
  height: number;
  /** What decides that: the piece itself, the builder, or the track round it. */
  by: "piece" | "builder" | "track";
};

/** Track between two joints, or between a joint and the middle of a crossroads. */
type Run = { uid: string; from: number; to: number; length: number };

export type Heights = {
  joints: Joint[];
  /** How high the ends of a piece are, one for each connector. */
  of(piece: Placed): number[];
  /** How high the middle of a crossroads is. Null for any other piece. */
  middleOf(piece: Placed): number | null;
  /** Pieces that climb more steeply than a sound ramp, and how steeply. */
  steep: { uid: string; gradient: number }[];
};

export function heightsOf({ pieces }: Pick<Track, "pieces">): Heights {
  const { joints, nodeOf } = findJoints(pieces);
  const runs: Run[] = [];
  let nodes = joints.length;
  const middles = new Map<string, number>();
  for (const piece of pieces) {
    const { connectors } = getDef(piece.defId);
    const node = (idx: number) => nodeOf.get(endKey(piece.uid, idx))!;
    const run = (a: number, b: number) =>
      runs.push({ uid: piece.uid, from: node(a), to: node(b), length: lengthBetween(piece, a, b) });
    if (connectors.length === 2) run(0, 1);
    else if (connectors[0]?.height !== undefined) {
      run(0, 1);
      run(2, 3);
    } else if (connectors.length === 4) {
      // A crossroads' two roads are at one height where they cross, at its origin.
      const middle = nodes++;
      middles.set(piece.uid, middle);
      connectors.forEach(({ pos }, idx) =>
        runs.push({ uid: piece.uid, from: node(idx), to: middle, length: Math.hypot(pos.x, pos.y) }),
      );
    }
  }

  const given = joints.map(({ by, height, ends }) => {
    if (by !== "track") return height;
    return ends.length === 1 ? 0 : null; // a loose end lies on the floor
  });
  const heights = settle([...given, ...Array<null>(nodes - joints.length).fill(null)], runs);
  joints.forEach((j, i) => (j.height = heights[i]!));

  const steep = new Map<string, number>();
  for (const { uid, from, to, length } of runs) {
    const gradient = Math.abs(heights[from]! - heights[to]!) / length;
    if (gradient > RAMP_GRADIENT + 1e-3) steep.set(uid, Math.max(gradient, steep.get(uid) ?? 0));
  }
  return {
    joints,
    of: (piece) => getDef(piece.defId).connectors.map((_, idx) => heights[nodeOf.get(endKey(piece.uid, idx))!]!),
    middleOf: ({ uid }) => (middles.has(uid) ? heights[middles.get(uid)!]! : null),
    steep: [...steep].map(([uid, gradient]) => ({ uid, gradient })),
  };
}

const endKey = (uid: string, idx: number) => `${uid}/${idx}`;

/** Every joint and free end, with the heights that are given. */
function findJoints(pieces: Placed[]): { joints: Joint[]; nodeOf: Map<string, number> } {
  const byUid = new Map(pieces.map((p) => [p.uid, p]));
  const nodeOf = new Map<string, number>();
  const joints: Joint[] = [];
  for (const piece of pieces) {
    getDef(piece.defId).connectors.forEach((_, start) => {
      if (nodeOf.has(endKey(piece.uid, start))) return;
      const ends: End[] = [];
      const queue: End[] = [{ uid: piece.uid, idx: start }];
      for (let end = queue.pop(); end; end = queue.pop()) {
        const { uid, idx } = end;
        if (nodeOf.has(endKey(uid, idx))) continue;
        nodeOf.set(endKey(uid, idx), joints.length);
        ends.push(end);
        const { defId, mates } = byUid.get(uid)!;
        mates.forEach((m, i) => {
          if (m && baseOf(defId, i) === idx) queue.push({ uid: m.uid, idx: baseOf(byUid.get(m.uid)!.defId, m.connectorIdx) });
        });
      }
      joints.push(describeJoint(ends, byUid));
    });
  }
  return { joints, nodeOf };
}

function describeJoint(ends: End[], byUid: Map<string, Placed>): Joint {
  const at = ends.map(({ uid, idx }) => ({ piece: byUid.get(uid)!, idx }));
  // A two-lane end has the middle of the joint; single-lane ones are to one side.
  const middle = at.find(({ piece, idx }) => !getDef(piece.defId).connectors[idx]!.singleLane) ?? at[0]!;
  const joint = { ends, at: worldConnector(middle.piece, middle.idx).pos };
  const fixed = at.flatMap(({ piece, idx }) => getDef(piece.defId).connectors[idx]!.height ?? []);
  if (fixed.length > 0) return { ...joint, height: Math.max(...fixed), by: "piece" };
  // Pieces held at different heights before they were joined rest on the higher.
  const held = at.flatMap(({ piece, idx }) => piece.heldAt?.[idx] ?? []);
  if (held.length > 0) return { ...joint, height: Math.max(...held), by: "builder" };
  return { ...joint, height: 0, by: "track" };
}

/** How far it is along a piece from one end to another. */
function lengthBetween({ defId }: Placed, a: number, b: number): number {
  const { connectors, arc } = getDef(defId);
  const [p, q] = [connectors[a]!.pos, connectors[b]!.pos];
  const chord = Math.hypot(p.x - q.x, p.y - q.y);
  if (!arc) return chord;
  const angle = (arc.angleDeg * Math.PI) / 180;
  return (chord / 2 / Math.sin(angle / 2)) * angle;
}

/** Work out the heights that aren't given. */
function settle(given: (number | null)[], runs: Run[]): number[] {
  if (!given.some((h) => h !== null && h > 0)) return given.map(() => 0);

  // How high each joint would be if track came down from every raised one at a
  // ramp's slope. Where it has reached the floor, it stays there.
  const reach = given.map((h) => h ?? -Infinity);
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to, length } of runs) {
      for (const [a, b] of [[from, to], [to, from]] as const) {
        const down = reach[a]! - RAMP_GRADIENT * length;
        if (given[b] !== null || down <= reach[b]! + 1e-9) continue;
        reach[b] = down;
        changed = true;
      }
    }
  }
  const known = given.map((h, i) => h ?? (reach[i]! <= 1e-6 ? 0 : null));
  groundLoneHeights(known, reach, runs);
  return fill(known, runs);
}

/** A loop too short for full ramps, held up at one joint, would hang level in the
 *  air. Rest the joint furthest from that one on the floor instead. */
function groundLoneHeights(known: (number | null)[], reach: number[], runs: Run[]) {
  const seen = new Set<number>();
  known.forEach((_, start) => {
    if (seen.has(start)) return;
    const group = connected(start, runs, seen);
    const heights = group.filter((i) => known[i] !== null);
    if (heights.length !== 1 || group.length === 1) return;
    known[group.reduce((low, i) => (reach[i]! < reach[low]! ? i : low))] = 0;
  });
}

function connected(start: number, runs: Run[], seen: Set<number>): number[] {
  const group: number[] = [];
  const queue = [start];
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    if (seen.has(i)) continue;
    seen.add(i);
    group.push(i);
    for (const { from, to } of runs) {
      if (from === i) queue.push(to);
      if (to === i) queue.push(from);
    }
  }
  return group;
}

/** Fill in unknown heights, as evenly as can be. Of all the ways along track from
 *  one known height to another, the steepest is the hardest to build, so slope that
 *  evenly first. Its joints are then known, and the next steepest can only be as
 *  steep or less. So no track is steeper than it has to be, even where it branches. */
function fill(known: (number | null)[], runs: Run[]): number[] {
  const heights = [...known];
  const next = heights.map((): { to: number; length: number }[] => []);
  for (const { from, to, length } of runs) {
    next[from]!.push({ to, length });
    next[to]!.push({ to: from, length });
  }
  for (;;) {
    let steepest: { gradient: number; from: number; path: { node: number; far: number }[] } | null = null;
    heights.forEach((h, from) => {
      if (h === null || next[from]!.every(({ to }) => heights[to] !== null)) return;
      for (const { end, far, path } of waysFrom(from, heights, next)) {
        const gradient = (h - heights[end]!) / far;
        if (gradient >= 0 && (!steepest || gradient > steepest.gradient + 1e-12)) steepest = { gradient, from, path };
      }
    });
    if (!steepest) break;
    const { gradient, from, path } = steepest as { gradient: number; from: number; path: { node: number; far: number }[] };
    for (const { node, far } of path) heights[node] = heights[from]! - gradient * far;
  }
  // Anything left hangs from a single known height, so it is level with that.
  for (let changed = true; changed; ) {
    changed = false;
    for (const { from, to } of runs) {
      for (const [a, b] of [[from, to], [to, from]] as const) {
        if (heights[a] === null || heights[b] !== null) continue;
        heights[b] = heights[a]!;
        changed = true;
      }
    }
  }
  return heights.map((h) => h!);
}

/** The shortest way to every other known height that has only unknown ones between,
 *  with how far along it each of those is. */
function waysFrom(start: number, heights: (number | null)[], next: { to: number; length: number }[][]) {
  const far = new Map([[start, 0]]);
  const before = new Map<number, number>();
  const ways: { end: number; far: number; path: { node: number; far: number }[] }[] = [];
  const open = new Set([start]);
  while (open.size > 0) {
    const node = [...open].reduce((a, b) => (far.get(b)! < far.get(a)! ? b : a));
    open.delete(node);
    if (node !== start && heights[node] !== null) {
      const path = [];
      for (let at = before.get(node)!; at !== start; at = before.get(at)!) path.push({ node: at, far: far.get(at)! });
      ways.push({ end: node, far: far.get(node)!, path });
      continue;
    }
    for (const { to, length } of next[node]!) {
      if (node === start && heights[to] !== null) continue; // nothing between them to fill in
      const d = far.get(node)! + length;
      if (d >= (far.get(to) ?? Infinity)) continue;
      far.set(to, d);
      before.set(to, node);
      open.add(to);
    }
  }
  return ways;
}

/** A piece with one end held at a height, or no longer held. */
export function withHeldAt(piece: Placed, idx: number, height: number | null): (number | null)[] | undefined {
  const heldAt = getDef(piece.defId).connectors.map((_, i) => (i === idx ? height : (piece.heldAt?.[i] ?? null)));
  return heldAt.some((h) => h !== null) ? heldAt : undefined;
}
