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
  /** Pieces that climb more steeply than a sound ramp, and how steeply. */
  steep: { uid: string; gradient: number }[];
};

export function heightsOf({ pieces }: Pick<Track, "pieces">): Heights {
  const { joints, nodeOf } = findJoints(pieces);
  const runs: Run[] = [];
  let nodes = joints.length;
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

/** Fill in unknown heights so that each joint lies on an even slope between its
 *  neighbours, by elimination. Where tracks meet, the nearest count for most. */
function fill(known: (number | null)[], runs: Run[]): number[] {
  const unknown = known.flatMap((h, i) => (h === null ? [i] : []));
  const row = new Map(unknown.map((node, r) => [node, r]));
  const n = unknown.length;
  const m = unknown.map(() => Array<number>(n + 1).fill(0));
  for (const { from, to, length } of runs) {
    for (const [a, b] of [[from, to], [to, from]] as const) {
      const r = row.get(a);
      if (r === undefined || a === b) continue;
      m[r]![r]! += 1 / length;
      const h = known[b] ?? null;
      if (h !== null) m[r]![n]! += h / length;
      else m[r]![row.get(b)!]! -= 1 / length;
    }
  }
  // Every unknown joint is connected to a known one, so no pivot is zero.
  for (let c = 0; c < n; c++) {
    for (let r = c + 1; r < n; r++) {
      const f = m[r]![c]! / m[c]![c]!;
      if (f === 0) continue;
      for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  const solved = Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = m[r]![n]!;
    for (let k = r + 1; k < n; k++) sum -= m[r]![k]! * solved[k]!;
    solved[r] = sum / m[r]![r]!;
  }
  return known.map((h, i) => h ?? solved[row.get(i)!]!);
}

/** A piece with one end held at a height, or no longer held. */
export function withHeldAt(piece: Placed, idx: number, height: number | null): (number | null)[] | undefined {
  const heldAt = getDef(piece.defId).connectors.map((_, i) => (i === idx ? height : (piece.heldAt?.[i] ?? null)));
  return heldAt.some((h) => h !== null) ? heldAt : undefined;
}
