import { worldConnector } from "../canvas/snap";
import { catalogue } from "../catalogue";
import type { Connector, Placed, Track, Vec } from "../types";
import { canJoin, endOn, freeEnds, lanesOf, withMate, type End } from "./ends";

export type { End };

/** How far a real Sport joint can flex without forcing it: starting values from
 *  the #42 spike against circuit-01, to be refined. The designer only claims a
 *  closure that fits within this, so it never encourages forcing real track. */
export const JOINT_SLACK = { mm: 0.5, deg: 0.5 };

/** How far a joint is bent away from a perfect fit: the gap between its two
 *  ends, and how far they are from facing each other squarely. */
export type JointFlex = { a: End; b: End; mm: number; deg: number };

/** The flex at every joint in the layout. */
export function jointFlex(track: Track): JointFlex[] {
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  return joints(track).map(({ a, b }) => ({
    a,
    b,
    ...misfit(
      worldConnector(byUid.get(a.uid)!, a.idx),
      worldConnector(byUid.get(b.uid)!, b.idx),
    ),
  }));
}

/**
 * Closes every loop that real track would close without forcing it.
 *
 * A loop closes when two free ends of the same connected layout make a near
 * miss (see NEAR_MISS) and the misfit can be shared out across the layout's joints with
 * none of them flexing beyond JOINT_SLACK. The pieces stay rigid ideals; their
 * placements settle by the least-squares flex that closes every loop exactly,
 * and the settled layout is re-aligned onto where it already sat. Loops that
 * cannot close within tolerance are left exactly as they were.
 *
 * `near` limits closure to free ends on those pieces (e.g. the ones just
 * dropped), so an unrelated gap elsewhere is not closed by surprise.
 */
export function closeLoops(track: Track, near?: Iterable<string>): Track {
  let current: Track = structuredClone(track);
  const nearSet = near ? new Set(near) : null;
  const rejected = new Set<string>();
  for (;;) {
    const candidate = loopClosingCandidates(current, nearSet).find(
      (c) => !rejected.has(pairKey(c.a, c.b)),
    );
    if (!candidate) return current;
    const settled = settleWithJoint(current, candidate.a, candidate.b);
    if (settled) current = settled;
    else rejected.add(pairKey(candidate.a, candidate.b));
  }
}

/**
 * A near miss: the largest gap that no piece could fill. Anything shorter than
 * the shortest straight, and turned less than the smallest curve, can only be
 * closed by the joints themselves; anything bigger is track not yet laid.
 */
export const NEAR_MISS = {
  mm: Math.min(
    ...catalogue
      .filter((d) => d.connectors.length === 2 && !d.arc)
      .map((d) => Math.hypot(d.connectors[1]!.pos.x - d.connectors[0]!.pos.x, d.connectors[1]!.pos.y - d.connectors[0]!.pos.y)),
  ),
  deg: Math.min(...catalogue.filter((d) => d.connectors.length === 2 && d.arc).map((d) => d.arc!.angleDeg)),
};

/** Whether a gap is a near miss. The hair's breadth keeps out lanes that lie side
 *  by side, exactly as far apart as the shortest straight is long. */
const isNearMiss = ({ mm, deg }: { mm: number; deg: number }) => mm < NEAR_MISS.mm - 1e-6 && deg < NEAR_MISS.deg;

/** Two free ends of one connected layout that make a near miss, and could join. */
type FreePair = { a: { piece: Placed; idx: number; c: Connector }; b: { piece: Placed; idx: number; c: Connector }; mm: number; deg: number };

function nearMisses(track: Track): FreePair[] {
  const component = componentIds(track);
  const free = track.pieces.flatMap((piece) => freeEnds(piece).map((idx) => ({ piece, idx, c: worldConnector(piece, idx) })));
  const out: FreePair[] = [];
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      const a = free[i]!;
      const b = free[j]!;
      if (a.piece.uid === b.piece.uid) continue;
      if (component.get(a.piece.uid) !== component.get(b.piece.uid)) continue;
      const gap = misfit(a.c, b.c);
      if (!isNearMiss(gap)) continue;
      if (!canJoin({ defId: a.piece.defId, idx: a.idx }, { defId: b.piece.defId, idx: b.idx })) continue;
      out.push({ a, b, ...gap });
    }
  }
  return out.sort((x, y) => x.mm - y.mm);
}

/** A loop left open by a near miss: its two free ends, how far apart they are,
 *  and where the gap is. */
export type OpenLoop = { a: End; b: End; mm: number; deg: number; at: Vec };

/** Every loop left open by a near miss, each free end in at most one (its
 *  closest), so loops sharing a piece are reported separately. */
export function openLoops(track: Track): OpenLoop[] {
  const used = new Set<string>();
  return nearMisses(track).flatMap(({ a, b, mm, deg }) => {
    const lanes = [...lanesOf(a.piece, a.idx), ...lanesOf(b.piece, b.idx)];
    if (lanes.some((l) => used.has(l))) return [];
    lanes.forEach((l) => used.add(l));
    return [{
      a: { uid: a.piece.uid, idx: a.idx },
      b: { uid: b.piece.uid, idx: b.idx },
      mm,
      deg,
      at: { x: (a.c.pos.x + b.c.pos.x) / 2, y: (a.c.pos.y + b.c.pos.y) / 2 },
    }];
  });
}

/** How a gap reads to a layout builder: its size, "touching" when the ends
 *  meet but aren't joined, and its angle once that's noticeable. */
export function describeGap({ mm, deg }: { mm: number; deg: number }): string {
  const size = mm < 0.05 ? "touching" : mm < 10 ? `${mm.toFixed(1)} mm` : `${Math.round(mm)} mm`;
  return deg >= 0.5 ? `${size} · ${deg.toFixed(1)}°` : size;
}

// ---------------------------------------------------------------------------
// Joints and candidates

type Joint = { a: End; b: End };

function joints(track: Track): Joint[] {
  const out: Joint[] = [];
  for (const piece of track.pieces) {
    piece.mates.forEach((mate, idx) => {
      if (!mate) return;
      const a = { uid: piece.uid, idx };
      const b = { uid: mate.uid, idx: mate.connectorIdx };
      if (pairKey(a, b) === endKey(a) + "|" + endKey(b)) out.push({ a, b });
    });
  }
  return out;
}

const endKey = (e: End) => `${e.uid}#${e.idx}`;
const pairKey = (a: End, b: End) => [endKey(a), endKey(b)].sort().join("|");

/** Pairs of free ends in the same connected layout that make a near miss,
 *  closest first. Whether one actually closes is for the joint budget to say,
 *  not the drop gesture, so closure doesn't depend on zoom. */
function loopClosingCandidates(track: Track, near: Set<string> | null): Joint[] {
  return nearMisses(track)
    .filter(({ a, b }) => !near || near.has(a.piece.uid) || near.has(b.piece.uid))
    .map(({ a, b }) => ({ a: { uid: a.piece.uid, idx: a.idx }, b: { uid: b.piece.uid, idx: b.idx } }));
}

/** Connected-layout id for every piece that has connectors (borders excluded). */
function componentIds(track: Track): Map<string, number> {
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  const id = new Map<string, number>();
  let next = 0;
  for (const start of track.pieces) {
    if (id.has(start.uid) || start.mates.length === 0) continue;
    const queue = [start.uid];
    while (queue.length) {
      const uid = queue.pop()!;
      if (id.has(uid)) continue;
      id.set(uid, next);
      for (const m of byUid.get(uid)?.mates ?? []) if (m && !id.has(m.uid)) queue.push(m.uid);
    }
    next++;
  }
  return id;
}

// ---------------------------------------------------------------------------
// Settling

/** A rigid placement: position, and rotation in degrees (screen-clockwise). */
type Pose = { x: number; y: number; t: number };

const RAD = Math.PI / 180;
function compose(a: Pose, b: Pose): Pose {
  const c = Math.cos(a.t * RAD);
  const s = Math.sin(a.t * RAD);
  return { x: a.x + c * b.x - s * b.y, y: a.y + s * b.x + c * b.y, t: a.t + b.t };
}
function invert(a: Pose): Pose {
  const c = Math.cos(a.t * RAD);
  const s = Math.sin(a.t * RAD);
  return { x: -(c * a.x + s * a.y), y: s * a.x - c * a.y, t: -a.t };
}
const TURN: Pose = { x: 0, y: 0, t: 180 };
const poseOf = (p: Placed): Pose => ({ x: p.pos.x, y: p.pos.y, t: p.rotation });
function connectorPose(p: Placed, idx: number): Pose {
  const c = endOn(p.defId, idx);
  return { x: c.pos.x, y: c.pos.y, t: c.angle };
}

/**
 * Settles the connected layout containing `a` with the joint a–b added. Returns
 * the settled track, or null if the layout cannot close within joint slack.
 */
function settleWithJoint(track: Track, a: End, b: End): Track | null {
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  const comp = componentIds(track);
  const which = comp.get(a.uid);
  const members = track.pieces.filter((p) => comp.get(p.uid) === which);
  const memberSet = new Set(members.map((p) => p.uid));
  const js = joints(track).filter((j) => memberSet.has(j.a.uid));
  js.push({ a, b });

  // Spanning tree from a root; every other joint closes a loop.
  const root = members[0]!;
  const order: { joint: number; from: End; to: End }[] = [];
  const reached = new Set([root.uid]);
  const inTree = new Set<number>();
  for (let grew = true; grew; ) {
    grew = false;
    js.forEach((j, k) => {
      if (inTree.has(k)) return;
      const fwd = reached.has(j.a.uid) && !reached.has(j.b.uid);
      const back = reached.has(j.b.uid) && !reached.has(j.a.uid);
      if (!fwd && !back) return;
      order.push(fwd ? { joint: k, from: j.a, to: j.b } : { joint: k, from: j.b, to: j.a });
      reached.add(fwd ? j.b.uid : j.a.uid);
      inTree.add(k);
      grew = true;
    });
  }
  const closing = js.map((_, k) => k).filter((k) => !inTree.has(k));

  // Each joint's flex is a small rigid offset (mm, mm, deg) between its ends,
  // scaled so that 1 unit = the joint's slack. Placements follow from flex.
  const unit = (c: number) => (c % 3 === 2 ? JOINT_SLACK.deg : JOINT_SLACK.mm);
  const flexPose = (u: number[], k: number): Pose => ({
    x: u[3 * k]! * unit(0),
    y: u[3 * k + 1]! * unit(1),
    t: u[3 * k + 2]! * unit(2),
  });
  const endPose = (poses: Map<string, Pose>, e: End) =>
    compose(poses.get(e.uid)!, connectorPose(byUid.get(e.uid)!, e.idx));
  const place = (u: number[]) => {
    const poses = new Map([[root.uid, poseOf(root)]]);
    for (const { joint, from, to } of order) {
      // The far end faces the near end across the (flexed) joint. Flex is
      // applied in the frame of the joint's recorded first end, so it means
      // the same thing whichever direction the tree walks through it.
      const F = flexPose(u, joint);
      const nearSide = endPose(poses, from);
      const farEnd = from === js[joint]!.a
        ? compose(compose(nearSide, F), TURN)
        : compose(compose(nearSide, TURN), invert(F));
      poses.set(to.uid, compose(farEnd, invert(connectorPose(byUid.get(to.uid)!, to.idx))));
    }
    return poses;
  };
  const misfitOf = (u: number[], poses: Map<string, Pose>, k: number) => {
    const want = compose(compose(endPose(poses, js[k]!.a), flexPose(u, k)), TURN);
    const got = endPose(poses, js[k]!.b);
    return { want, got, e: compose(invert(want), got) };
  };
  const residual = (u: number[]) => {
    const poses = place(u);
    return closing.flatMap((k) => {
      const { e } = misfitOf(u, poses, k);
      return [e.x, e.y, wrapDeg(e.t)];
    });
  };

  // Which joints of the tree lead to each piece: flexing one moves all beyond it.
  const reachedBy = new Map(order.map((o) => [o.to.uid, o]));
  const leadingTo = (uid: string) => {
    const path = new Set<(typeof order)[number]>();
    for (let o = reachedBy.get(uid); o; o = reachedBy.get(o.from.uid)) path.add(o);
    return path;
  };
  const loops = closing.map((k) => {
    const [toA, toB] = [leadingTo(js[k]!.a.uid), leadingTo(js[k]!.b.uid)];
    // A joint that leads to both sides moves them together, so changes nothing.
    return {
      k,
      a: [...toA].filter((o) => !toB.has(o)),
      b: [...toB].filter((o) => !toA.has(o)),
    };
  });

  // The least total flex (sum of squares, in units of slack) that closes every
  // loop exactly, by Gauss–Newton.
  const n = 3 * js.length;
  let u = new Array<number>(n).fill(0);
  for (let iter = 0; iter < 8; iter++) {
    const poses = place(u);
    const r: number[] = [];
    const J: number[][] = [];
    for (const { k, a: beforeA, b: beforeB } of loops) {
      const { want, got, e } = misfitOf(u, poses, k);
      r.push(e.x, e.y, wrapDeg(e.t));
      const rows = [0, 1, 2].map(() => new Array<number>(n).fill(0));
      const [c, s] = [Math.cos(want.t * RAD), Math.sin(want.t * RAD)];
      /** Flexing joint `m` slides one side along the axes of `frame`, and turns it
       *  about `pivot`. Record what that does to the misfit, as seen from `want`. */
      const flexing = (m: number, sign: number, frame: Pose, pivot: Pose) => {
        const [fc, fs] = [Math.cos(frame.t * RAD), Math.sin(frame.t * RAD)];
        const turn = unit(2) * RAD;
        const moves = [
          { x: fc * unit(0), y: fs * unit(0), t: 0 },
          { x: -fs * unit(1), y: fc * unit(1), t: 0 },
          { x: -(got.y - pivot.y) * turn, y: (got.x - pivot.x) * turn, t: unit(2) },
        ];
        moves.forEach(({ x, y, t }, axis) => {
          rows[0]![3 * m + axis]! += sign * (c * x + s * y);
          rows[1]![3 * m + axis]! += sign * (-s * x + c * y);
          rows[2]![3 * m + axis]! += sign * t;
        });
      };
      const along = ({ joint, from, to }: (typeof order)[number], sign: number) => {
        const near = endPose(poses, from);
        const far = endPose(poses, to);
        if (from === js[joint]!.a) flexing(joint, sign, near, far);
        else flexing(joint, -sign, far, near); // walked backwards, so it flexes the other way
      };
      beforeB.forEach((o) => along(o, 1));
      beforeA.forEach((o) => along(o, -1));
      flexing(k, -1, endPose(poses, js[k]!.a), want);
      J.push(...rows);
    }
    // Next flex = the smallest that satisfies the linearised loop constraints
    // J·next = J·u − r, so the iteration converges on the least total flex,
    // independent of how the layout was walked.
    const y = solveSymmetric(
      J.map((ri) => J.map((rj) => dot(ri, rj))),
      r.map((v, i) => dot(J[i]!, u) - v),
    );
    if (!y) return null;
    const next = u.map((_, c) => J.reduce((sum, row, i) => sum + row[c]! * y[i]!, 0));
    const change = Math.max(0, ...next.map((v, c) => Math.abs(v - u[c]!)));
    u = next;
    if (change < 1e-10) break;
  }
  if (Math.max(0, ...residual(u).map(Math.abs)) > 1e-6) return null;
  for (let k = 0; k < js.length; k++) {
    const F = flexPose(u, k);
    if (Math.hypot(F.x, F.y) > JOINT_SLACK.mm + 1e-9 || Math.abs(F.t) > JOINT_SLACK.deg + 1e-9) {
      return null;
    }
  }

  // Re-align the settled layout onto where it already sat (best rigid fit of
  // piece positions), so closing a loop doesn't shove the layout around.
  const settled = place(u);
  const align = bestRigidFit(
    members.map((p) => settled.get(p.uid)!),
    members.map((p) => poseOf(p)),
  );

  const out: Track = structuredClone(track);
  const outByUid = new Map(out.pieces.map((p) => [p.uid, p]));
  for (const p of members) {
    const pose = compose(align, settled.get(p.uid)!);
    const target = outByUid.get(p.uid)!;
    target.pos = { x: pose.x, y: pose.y };
    target.rotation = normaliseDeg(pose.t);
  }
  for (const [here, there] of [[a, b], [b, a]] as const) {
    const piece = outByUid.get(here.uid)!;
    piece.mates = withMate(piece, here.idx, { uid: there.uid, connectorIdx: there.idx });
  }

  // Hosted borders keep their exact placement relative to their host.
  for (const border of out.pieces) {
    if (!border.host || !memberSet.has(border.host)) continue;
    const before = byUid.get(border.host)!;
    const after = outByUid.get(border.host)!;
    const pose = compose(compose(poseOf(after), invert(poseOf(before))), poseOf(border));
    border.pos = { x: pose.x, y: pose.y };
    border.rotation = normaliseDeg(pose.t);
  }
  return out;
}

/** The rigid motion that best carries `from` positions onto `to` positions. */
function bestRigidFit(from: Pose[], to: Pose[]): Pose {
  const n = from.length;
  const cf = { x: from.reduce((s, p) => s + p.x, 0) / n, y: from.reduce((s, p) => s + p.y, 0) / n };
  const ct = { x: to.reduce((s, p) => s + p.x, 0) / n, y: to.reduce((s, p) => s + p.y, 0) / n };
  let sDot = 0;
  let sCross = 0;
  for (let i = 0; i < n; i++) {
    const fx = from[i]!.x - cf.x;
    const fy = from[i]!.y - cf.y;
    const tx = to[i]!.x - ct.x;
    const ty = to[i]!.y - ct.y;
    sDot += fx * tx + fy * ty;
    sCross += fx * ty - fy * tx;
  }
  const t = n > 1 ? Math.atan2(sCross, sDot) / RAD : 0;
  const rotated = compose({ x: 0, y: 0, t }, { x: cf.x, y: cf.y, t: 0 });
  return { x: ct.x - rotated.x, y: ct.y - rotated.y, t };
}

function solveSymmetric(A: number[][], b: number[]): number[] | null {
  const m = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < m; c++) {
    let piv = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    if (Math.abs(M[piv]![c]!) < 1e-12) return null;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    for (let r = 0; r < m; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / M[c]![c]!;
      for (let k = c; k <= m; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  return M.map((row, i) => row[m]! / row[i]!);
}

const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i]!, 0);

/** How far two world-space ends are from meeting. */
function misfit(a: Connector, b: Connector): { mm: number; deg: number } {
  return {
    mm: Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y),
    deg: Math.abs(wrapDeg(a.angle - b.angle - 180)),
  };
}

function wrapDeg(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

function normaliseDeg(d: number): number {
  return ((d % 360) + 360) % 360;
}
