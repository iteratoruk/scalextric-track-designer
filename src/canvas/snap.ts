import type { Placed, Connector, Vec } from "../types";
import { getDef } from "../catalogue";

/** How far a drop reaches to attach. Snapping belongs to the drop gesture, so the
 *  reach is a distance on screen, the same at any zoom; but it never stretches
 *  further than `maxMm` of real track, so a zoomed-out drop can't reach across
 *  to the wrong end (parallel tracks are at least 156 mm apart). */
export type SnapReach = { px: number; maxMm: number };
export const SNAP_REACH: SnapReach = { px: 16, maxMm: 60 };
/** Borders snap by overlaying their local origin on the host's, with exactly
 *  one valid placement per slot, so they can reach twice as far. */
export const BORDER_SNAP_REACH: SnapReach = { px: 32, maxMm: 100 };

/** The snap radius in mm at the current zoom (screen pixels per mm). */
export function snapRadius(reach: SnapReach, pxPerMm: number): number {
  return Math.min(reach.px / pxPerMm, reach.maxMm);
}

/** Each degree of rotation a snap needs costs radius/180 mm of score: a full
 *  180° flip costs the whole radius, so an end that would have to be turned
 *  round always loses to an in-range end that needn't be. */
const angleWeight = (radius: number) => radius / 180;

const D2R = Math.PI / 180;

export function rotate(v: Vec, angleDeg: number): Vec {
  const a = angleDeg * D2R;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return { x: v.x * ca - v.y * sa, y: v.x * sa + v.y * ca };
}

export function worldConnector(piece: Placed, idx: number): Connector {
  const def = getDef(piece.defId);
  const local = def.connectors[idx];
  const r = rotate(local.pos, piece.rotation);
  return {
    pos: { x: piece.pos.x + r.x, y: piece.pos.y + r.y },
    angle: (local.angle + piece.rotation + 360) % 360,
  };
}

export type SingleSnap = {
  movingIdx: number;
  targetUid: string;
  targetIdx: number;
  newPos: Vec;
  newRotation: number;
};

function shortestAngle(target: number, current: number): number {
  const d = ((target - current) % 360 + 540) % 360 - 180;
  return d;
}

export function findSnap(
  moving: Placed,
  others: Placed[],
  radius: number = SNAP_REACH.maxMm,
): SingleSnap | null {
  let best: { score: number; res: SingleSnap } | null = null;
  const def = getDef(moving.defId);

  for (let movingIdx = 0; movingIdx < moving.mates.length; movingIdx++) {
    if (moving.mates[movingIdx]) continue;
    const movingWorld = worldConnector(moving, movingIdx);

    for (const other of others) {
      for (let targetIdx = 0; targetIdx < other.mates.length; targetIdx++) {
        if (other.mates[targetIdx]) continue;
        const targetWorld = worldConnector(other, targetIdx);
        const dist = Math.hypot(
          movingWorld.pos.x - targetWorld.pos.x,
          movingWorld.pos.y - targetWorld.pos.y,
        );
        if (dist > radius) continue;

        const desiredAngle = (targetWorld.angle + 180) % 360;
        const delta = shortestAngle(desiredAngle, movingWorld.angle);
        const score = dist + angleWeight(radius) * Math.abs(delta);

        const localConn = def.connectors[movingIdx];
        const newRotation = (desiredAngle - localConn.angle + 720) % 360;
        const r = rotate(localConn.pos, newRotation);
        const newPos = {
          x: targetWorld.pos.x - r.x,
          y: targetWorld.pos.y - r.y,
        };

        if (!best || score < best.score) {
          best = {
            score,
            res: { movingIdx, targetUid: other.uid, targetIdx, newPos, newRotation },
          };
        }
      }
    }
  }
  return best?.res ?? null;
}

export type BorderSnap = {
  borderUid: string;
  hostUid: string;
  pos: Vec;
  rotation: number;
};

type HostArc = {
  piece: Placed;
  cv: Vec; // centre of curvature, world
  lo: number; // start angle around cv (deg), unwrapped within its group
  hi: number; // end angle (lo + sweep)
};

const ANGLE_EPS = 1e-3;

/** Merge angular intervals into maximal contiguous runs (abutting curves form
 *  one run). Input need not be sorted; returns sorted, merged [lo, hi] runs. */
function mergeRuns(intervals: Array<[number, number]>): Array<[number, number]> {
  const sorted = intervals.slice().sort((a, b) => a[0] - b[0]);
  const runs: Array<[number, number]> = [];
  for (const [lo, hi] of sorted) {
    const last = runs[runs.length - 1];
    if (last && lo <= last[1] + ANGLE_EPS) last[1] = Math.max(last[1], hi);
    else runs.push([lo, hi]);
  }
  return runs;
}

/** Find a host to clip a border onto. A border carries no connectors and lists
 *  its hosts in `borderFor`. Dispatches by border kind: a curve border snaps
 *  concentrically onto an arc host (sharing its centre of curvature); a straight
 *  border snaps along the edge of a collinear straight run. */
export function findBorderSnap(
  border: Placed,
  others: Placed[],
  radius: number = BORDER_SNAP_REACH.maxMm,
): BorderSnap | null {
  const def = getDef(border.defId);
  if (!def.borderFor || def.borderFor.length === 0) return null;
  if (def.arc) return curveBorderSnap(border, others, radius);
  if (def.straight) return straightBorderSnap(border, others, def.straight.length, radius);
  return null;
}

/** Concentric snap onto a curve host. The host arc can span several pieces:
 *  curves sharing a centre of curvature (joined smoothly, e.g. two R2
 *  half-curves) merge into one continuous arc. A run longer than the border
 *  offers several section-sized slots, anchored at each section boundary; the
 *  border snaps to whichever it was dropped nearest. Each slot shares the host
 *  centre of curvature, so the kerb lands exactly on that section. */
function curveBorderSnap(border: Placed, others: Placed[], radius: number): BorderSnap | null {
  const def = getDef(border.defId);
  if (!def.borderFor || !def.arc) return null;
  const bAng = def.arc.angleDeg;
  const bR = def.arc.centreRadius;

  // Candidate host arcs, keyed by shared centre of curvature.
  const groups = new Map<string, HostArc[]>();
  for (const other of others) {
    if (!def.borderFor.includes(other.defId)) continue;
    const hostDef = getDef(other.defId);
    if (!hostDef.arc) continue;
    const hc = rotate({ x: 0, y: hostDef.arc.centreRadius }, other.rotation);
    const cv = { x: other.pos.x + hc.x, y: other.pos.y + hc.y };
    const lo = (Math.atan2(other.pos.y - cv.y, other.pos.x - cv.x) * 180) / Math.PI;
    const key = `${Math.round(cv.x * 2)},${Math.round(cv.y * 2)}`;
    const arc: HostArc = { piece: other, cv, lo, hi: lo + hostDef.arc.angleDeg };
    const g = groups.get(key);
    if (g) g.push(arc);
    else groups.set(key, [arc]);
  }

  let best: { score: number; snap: BorderSnap } | null = null;
  for (const group of groups.values()) {
    const cv = group[0].cv;
    // Unwrap each arc's angle to sit within ±180° of the group reference, so a
    // run that crosses the atan2 ±180° seam still merges contiguously.
    const ref = group[0].lo;
    for (const a of group) {
      while (a.lo - ref > 180) { a.lo -= 360; a.hi -= 360; }
      while (a.lo - ref < -180) { a.lo += 360; a.hi += 360; }
    }
    const runs = mergeRuns(group.map((a) => [a.lo, a.hi]));
    const maxHi = Math.max(...runs.map((r) => r[1]));
    const covered = (lo: number, hi: number) =>
      runs.some(([rl, rh]) => lo >= rl - ANGLE_EPS && hi <= rh + ANGLE_EPS);

    // Slots step from each section boundary by the border's own arc, so a long
    // single piece (C8193) and a run of half-curves both expose every valid
    // placement. Dedup by start angle.
    const seen = new Set<number>();
    for (const a of group) {
      for (let phi = a.lo; phi + bAng <= maxHi + ANGLE_EPS; phi += bAng) {
        const k = Math.round(phi * 100);
        if (seen.has(k)) continue;
        seen.add(k);
        if (!covered(phi, phi + bAng)) continue;

        const rotation = ((phi + 90) % 360 + 360) % 360;
        const bc = rotate({ x: 0, y: bR }, rotation);
        const pos = { x: cv.x - bc.x, y: cv.y - bc.y };
        const dist = Math.hypot(border.pos.x - pos.x, border.pos.y - pos.y);
        if (dist > radius) continue;

        const angDelta = Math.abs(shortestAngle(rotation, border.rotation));
        const score = dist + angleWeight(radius) * angDelta;
        if (!best || score < best.score) {
          // Attach to the section that holds the slot's start, so the border
          // rides along with that curve (and its connected run).
          const host =
            group.find((h) => phi >= h.lo - ANGLE_EPS && phi < h.hi - ANGLE_EPS) ??
            group[0];
          best = {
            score,
            snap: { borderUid: border.uid, hostUid: host.piece.uid, pos, rotation },
          };
        }
      }
    }
  }
  return best?.snap ?? null;
}

const LINE_EPS = 0.5; // mm tolerance for "same line" / contiguous run

/** Edge snap onto a straight host. Collinear straights pointing the same way
 *  (a built straight run shares one rotation) merge into one edge; the border
 *  takes a length-sized slot anywhere along that run, on either side. Mirrors
 *  the curve snap but linear: distance along the line replaces angle, and the
 *  two track edges (±W/2) replace the single outer/inner edge. */
function straightBorderSnap(
  border: Placed,
  others: Placed[],
  borderLen: number,
  radius: number,
): BorderSnap | null {
  const borderFor = getDef(border.defId).borderFor!;

  // Group host straights by the infinite line they sit on (rotation + offset).
  type Group = { rotation: number; ref: Vec; d: Vec; segs: Array<{ piece: Placed; lo: number; hi: number }> };
  const groups = new Map<string, Group>();
  for (const other of others) {
    if (!borderFor.includes(other.defId)) continue;
    const hostDef = getDef(other.defId);
    const len = hostDef.bbox.w; // makeStraight bbox width is the run length
    const rot = ((other.rotation % 360) + 360) % 360;
    const n = rotate({ x: 0, y: 1 }, rot); // unit normal to the line
    const offset = other.pos.x * n.x + other.pos.y * n.y;
    const key = `${Math.round(rot)},${Math.round(offset / LINE_EPS)}`;
    let g = groups.get(key);
    if (!g) {
      g = { rotation: rot, ref: other.pos, d: rotate({ x: 1, y: 0 }, rot), segs: [] };
      groups.set(key, g);
    }
    const t0 = (other.pos.x - g.ref.x) * g.d.x + (other.pos.y - g.ref.y) * g.d.y;
    g.segs.push({ piece: other, lo: t0, hi: t0 + len });
  }

  let best: { score: number; snap: BorderSnap } | null = null;
  for (const g of groups.values()) {
    const { d } = g;
    const runs = mergeRuns(g.segs.map((s) => [s.lo, s.hi]));
    const maxHi = Math.max(...runs.map((r) => r[1]));
    const covered = (lo: number, hi: number) =>
      runs.some(([rl, rh]) => lo >= rl - LINE_EPS && hi <= rh + LINE_EPS);

    const seen = new Set<number>();
    for (const s of g.segs) {
      for (let t = s.lo; t + borderLen <= maxHi + LINE_EPS; t += borderLen) {
        const k = Math.round(t * 100);
        if (seen.has(k)) continue;
        seen.add(k);
        if (!covered(t, t + borderLen)) continue;

        // Two placements: top edge (rotation = host) anchored at t, and bottom
        // edge (rotation + 180) anchored at the far end t + borderLen.
        for (const side of [0, 1]) {
          const rotation = side === 0 ? g.rotation : (g.rotation + 180) % 360;
          const at = side === 0 ? t : t + borderLen;
          const pos = { x: g.ref.x + at * d.x, y: g.ref.y + at * d.y };
          const dist = Math.hypot(border.pos.x - pos.x, border.pos.y - pos.y);
          if (dist > radius) continue;

          const angDelta = Math.abs(shortestAngle(rotation, border.rotation));
          const score = dist + angleWeight(radius) * angDelta;
          if (!best || score < best.score) {
            const host =
              g.segs.find((seg) => t >= seg.lo - LINE_EPS && t < seg.hi - LINE_EPS) ?? g.segs[0];
            best = {
              score,
              snap: { borderUid: border.uid, hostUid: host.piece.uid, pos, rotation },
            };
          }
        }
      }
    }
  }
  return best?.snap ?? null;
}

export type ChainSnap = {
  movingUid: string;
  movingIdx: number;
  targetUid: string;
  targetIdx: number;
  pivot: Vec;        // world position of the moving connector at snap time
  deltaAngle: number; // degrees to rotate the chain by, around pivot
  translation: Vec;  // additional translation after rotation
};

/** Where a snap puts one of the pieces it moves. */
export function snapped(piece: Placed, snap: ChainSnap): Pick<Placed, "pos" | "rotation"> {
  const r = rotate({ x: piece.pos.x - snap.pivot.x, y: piece.pos.y - snap.pivot.y }, snap.deltaAngle);
  return {
    pos: {
      x: r.x + snap.pivot.x + snap.translation.x,
      y: r.y + snap.pivot.y + snap.translation.y,
    },
    rotation: (piece.rotation + snap.deltaAngle + 720) % 360,
  };
}

export function findChainSnap(
  insidePieces: Placed[],
  outsidePieces: Placed[],
  radius: number = SNAP_REACH.maxMm,
): ChainSnap | null {
  let best: { score: number; snap: ChainSnap } | null = null;

  for (const moving of insidePieces) {
    for (let movingIdx = 0; movingIdx < moving.mates.length; movingIdx++) {
      if (moving.mates[movingIdx]) continue;
      const movingWorld = worldConnector(moving, movingIdx);

      for (const other of outsidePieces) {
        for (let targetIdx = 0; targetIdx < other.mates.length; targetIdx++) {
          if (other.mates[targetIdx]) continue;
          const targetWorld = worldConnector(other, targetIdx);
          const dist = Math.hypot(
            movingWorld.pos.x - targetWorld.pos.x,
            movingWorld.pos.y - targetWorld.pos.y,
          );
          if (dist > radius) continue;

          const desiredAngle = (targetWorld.angle + 180) % 360;
          const deltaAngle = shortestAngle(desiredAngle, movingWorld.angle);
          const score = dist + angleWeight(radius) * Math.abs(deltaAngle);

          if (!best || score < best.score) {
            best = {
              score,
              snap: {
                movingUid: moving.uid,
                movingIdx,
                targetUid: other.uid,
                targetIdx,
                pivot: movingWorld.pos,
                deltaAngle,
                translation: {
                  x: targetWorld.pos.x - movingWorld.pos.x,
                  y: targetWorld.pos.y - movingWorld.pos.y,
                },
              },
            };
          }
        }
      }
    }
  }
  return best?.snap ?? null;
}

/** What a drop will attach to: a free end, or a border slot on a host. */
export type DropSnap = { kind: "end"; snap: ChainSnap } | { kind: "slot"; snap: BorderSnap };

/** Where the dragged pieces will attach if dropped now. The drag preview and the
 *  drop itself both ask this, so what is shown is what happens. `reach` is the
 *  snap radius, in mm, for track ends and for border slots. */
export function findDropSnap(
  moving: Placed[],
  others: Placed[],
  reach: { end: number; slot: number },
): DropSnap | null {
  const end = findChainSnap(moving, others, reach.end);
  if (end) return { kind: "end", snap: end };
  for (const piece of moving) {
    if (piece.host) continue; // riding on a dragged curve, so it stays with it
    const slot = findBorderSnap(piece, others, reach.slot);
    if (slot) return { kind: "slot", snap: slot };
  }
  return null;
}
