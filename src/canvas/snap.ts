import { shareFloor } from "../layout/crossings";
import type { Placed, Connector, Vec } from "../types";
import { getDef } from "../catalogue";
import { canJoin, endOn, freeEnds } from "../layout/ends";

/** How far a drop reaches to attach. Snapping belongs to the drop gesture, so the
 *  reach is a distance on screen, the same at any zoom; but it never stretches
 *  further than `maxMm` of real track, so a zoomed-out drop can't reach across
 *  to the wrong end (parallel tracks are at least 156 mm apart). */
export type SnapReach = { px: number; maxMm: number };
export const SNAP_REACH: SnapReach = { px: 16, maxMm: 60 };
/** Borders snap by the middle of what is seen of them, and only to slots that are free,
 *  so they can reach twice as far. */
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
  const local = endOn(piece.defId, idx);
  const r = rotate(local.pos, piece.rotation);
  return {
    pos: { x: piece.pos.x + r.x, y: piece.pos.y + r.y },
    angle: (local.angle + piece.rotation + 360) % 360,
  };
}

function shortestAngle(target: number, current: number): number {
  const d = ((target - current) % 360 + 540) % 360 - 180;
  return d;
}

export type BorderSnap = {
  borderUid: string;
  hostUid: string;
  pos: Vec;
  rotation: number;
};

/** A stretch of a host that a border can lie along, followed in the direction
 *  that keeps the border on its left. Distances along it are in mm on a straight
 *  and in degrees round a curve. */
type Edge = { uid: string; size: number; blocked?: "start" | "end"; at(along: number): Pose };
type Pose = { pos: Vec; rotation: number };

const normal = (deg: number) => ((deg % 360) + 360) % 360;

function straightEdges(host: Placed): Edge[] {
  return (getDef(host.defId).edges ?? []).map(({ from, angle, length, blocked }) => {
    const r = rotate(from, host.rotation);
    const start = { x: host.pos.x + r.x, y: host.pos.y + r.y };
    const rotation = normal(host.rotation + angle);
    const d = rotate({ x: 1, y: 0 }, rotation);
    return {
      uid: host.uid,
      size: length,
      blocked,
      at: (along) => ({ pos: { x: start.x + along * d.x, y: start.y + along * d.y }, rotation }),
    };
  });
}

function curveEdges(host: Placed): Edge[] {
  const { arc } = getDef(host.defId);
  if (!arc) return [];
  const toCentre = { x: 0, y: arc.centreRadius };
  const c = rotate(toCentre, host.rotation);
  const centre = { x: host.pos.x + c.x, y: host.pos.y + c.y };
  return [{
    uid: host.uid,
    size: arc.angleDeg,
    at(along) {
      const rotation = normal(host.rotation + along);
      const r = rotate(toCentre, rotation);
      return { pos: { x: centre.x - r.x, y: centre.y - r.y }, rotation };
    },
  }];
}

/** Edges this close end to end run on from one another. Wide enough for the flex
 *  a closed circuit puts in its joints, which leaves no two pieces quite in line. */
const JOINED = { mm: 1, deg: 1 };

function runsOn(a: Edge, b: Edge): boolean {
  const end = a.at(a.size);
  const start = b.at(0);
  return (
    Math.hypot(end.pos.x - start.pos.x, end.pos.y - start.pos.y) <= JOINED.mm &&
    Math.abs(shortestAngle(end.rotation, start.rotation)) <= JOINED.deg
  );
}

/** Strings edges into runs, each as long as it can be. */
function runsOf(edges: Edge[]): Edge[][] {
  const next = new Map<Edge, Edge>();
  const follows = new Set<Edge>();
  for (const a of edges) {
    const b = edges.find((e) => e !== a && !follows.has(e) && runsOn(a, e));
    if (!b) continue;
    next.set(a, b);
    follows.add(b);
  }
  const used = new Set<Edge>();
  const walk = (first: Edge) => {
    const run: Edge[] = [];
    for (let e: Edge | undefined = first; e && !used.has(e); e = next.get(e)) {
      used.add(e);
      run.push(e);
    }
    return run;
  };
  const open = edges.filter((e) => !follows.has(e)).map(walk);
  // What is left goes round in full circles. Going round twice lets a border
  // lie across the joint where the circle happened to be started.
  const circles = edges.filter((e) => !used.has(e)).map(walk).filter((run) => run.length > 0);
  return [...open, ...circles.map((run) => [...run, ...run])];
}

/** Slack for rounding where a border lines up with a joint. */
const FLUSH = 1e-3;

/** The least a border can be held by, in mm along a straight or degrees round a
 *  curve. It can hang past the end of its track, but not cling on by a sliver. */
const MIN_HELD = { mm: 30, deg: 5 };

/** How much a border's turn counts towards its choice of slot, next to a track end's.
 *  Only enough to settle a close call: the track decides which way a border faces, and
 *  one fresh from the list hasn't been turned at all. */
const BORDER_TURN = 0.1;

/** The middle of a border as it is seen. Its `pos` is no guide to where it is: that is
 *  on the host's centre line, up to 190 mm away, and swings round as it turns. */
export function middleOf({ defId, pos, rotation }: Placed): Vec {
  let middle = middles.get(defId);
  if (!middle) middles.set(defId, (middle = centroid(getDef(defId).outline[0]!)));
  const r = rotate(middle, rotation);
  return { x: pos.x + r.x, y: pos.y + r.y };
}
const middles = new Map<string, Vec>();

function centroid(shape: Vec[]): Vec {
  let [x, y, area] = [0, 0, 0];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length]!;
    const cross = a.x * b.y - b.x * a.y;
    x += (a.x + b.x) * cross;
    y += (a.y + b.y) * cross;
    area += 3 * cross;
  });
  return { x: x / area, y: y / area };
}

/** Find a host to clip a border onto. A border carries no connectors and lists
 *  its hosts in `borderFor`. It can lie anywhere along a run of them, lined up
 *  with any joint, or a whole number of its own lengths from one, so that borders
 *  can be laid end to end. The run needn't be as long as the border. */
export function findBorderSnap(
  border: Placed,
  others: Placed[],
  radius: number = BORDER_SNAP_REACH.maxMm,
): BorderSnap | null {
  const { borderFor, arc, straight } = getDef(border.defId);
  const size = arc?.angleDeg ?? straight?.length;
  if (!borderFor || !size) return null;
  const held = arc ? MIN_HELD.deg : MIN_HELD.mm;
  const hosts = others.filter((o) => borderFor.includes(o.defId));
  const clipped = others.filter((o) => o.host);
  const dropped = middleOf(border);

  let best: { score: number; snap: BorderSnap } | null = null;
  for (const run of runsOf(hosts.flatMap(arc ? curveEdges : straightEdges))) {
    const starts: number[] = [];
    let total = 0;
    for (const edge of run) {
      starts.push(total);
      total += edge.size;
    }
    const min = run[0]!.blocked === "start" ? -FLUSH : held - size;
    const max = run.at(-1)!.blocked === "end" ? total - size + FLUSH : total - held;
    const tried = new Set<number>();
    for (const joint of [...starts, total]) {
      const first = joint - Math.floor((joint - min) / size) * size;
      for (let along = first; along <= max; along += size) {
        const key = Math.round(along * 100);
        if (tried.has(key)) continue;
        tried.add(key);

        // It belongs to the piece it starts on (or the first, if it starts
        // before the run does), and rides along with that.
        const n = Math.max(0, starts.filter((s) => s <= along + FLUSH).length - 1);
        const { pos, rotation } = run[n]!.at(along - starts[n]!);
        const there = { ...border, pos, rotation };
        const middle = middleOf(there);
        const dist = Math.hypot(dropped.x - middle.x, dropped.y - middle.y);
        if (dist > radius) continue;
        const turn = Math.abs(shortestAngle(rotation, border.rotation));
        const score = dist + BORDER_TURN * angleWeight(radius) * turn;
        if ((!best || score < best.score) && !clipped.some((o) => shareFloor(there, o)))
          best = { score, snap: { borderUid: border.uid, hostUid: run[n]!.uid, pos, rotation } };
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
    for (const movingIdx of freeEnds(moving)) {
      const movingWorld = worldConnector(moving, movingIdx);

      for (const other of outsidePieces) {
        for (const targetIdx of freeEnds(other)) {
          if (!canJoin({ defId: moving.defId, idx: movingIdx }, { defId: other.defId, idx: targetIdx })) continue;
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

/** A new piece, placed so that it carries on from an open end of one already laid:
 *  the last one it can join. Null if there isn't one. */
export function carryingOn(piece: Placed, from: Placed): Placed | null {
  const count = getDef(from.defId).connectors.length;
  const open = freeEnds(from);
  const inOrder = [...open.filter((i) => i < count).reverse(), ...open.filter((i) => i >= count).reverse()];
  for (const idx of inOrder) {
    const mine = freeEnds(piece).find((i) => canJoin({ defId: piece.defId, idx: i }, { defId: from.defId, idx }));
    if (mine === undefined) continue;
    const target = worldConnector(from, idx);
    const end = endOn(piece.defId, mine);
    const rotation = (((target.angle + 180 - end.angle) % 360) + 360) % 360;
    const offset = rotate(end.pos, rotation);
    return { ...piece, rotation, pos: { x: target.pos.x - offset.x, y: target.pos.y - offset.y } };
  }
  return null;
}
