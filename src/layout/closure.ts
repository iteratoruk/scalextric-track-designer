import { worldConnector } from "../canvas/snap";
import type { Connector, Placed, Track } from "../types";

/** How far a real Sport joint can flex without forcing it: a starting value
 *  from the #42 spike against circuit-01, to be refined. */
export const JOINT_SLACK = { mm: 0.5, deg: 0.5 };

export type JointFlex = { mm: number; deg: number };

/** How far each joint is bent away from a perfect fit. */
export function jointFlex(track: Track): JointFlex[] {
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  const out: JointFlex[] = [];
  for (const piece of track.pieces) {
    piece.mates.forEach((mate, i) => {
      if (!mate || mate.uid < piece.uid) return; // count each joint once
      const other = byUid.get(mate.uid);
      if (!other) return;
      out.push(misfit(worldConnector(piece, i), worldConnector(other, mate.connectorIdx)));
    });
  }
  return out;
}

/** Closes every loop whose open joint already fits within joint slack. */
export function closeLoops(track: Track): Track {
  const closed: Track = structuredClone(track);
  const free: { piece: Placed; i: number }[] = [];
  for (const piece of closed.pieces) {
    piece.mates.forEach((m, i) => {
      if (m === null) free.push({ piece, i });
    });
  }
  for (const a of free) {
    for (const b of free) {
      if (a === b || a.piece.mates[a.i] !== null || b.piece.mates[b.i] !== null) continue;
      const { mm, deg } = misfit(worldConnector(a.piece, a.i), worldConnector(b.piece, b.i));
      if (mm <= JOINT_SLACK.mm && deg <= JOINT_SLACK.deg) {
        a.piece.mates[a.i] = { uid: b.piece.uid, connectorIdx: b.i };
        b.piece.mates[b.i] = { uid: a.piece.uid, connectorIdx: a.i };
      }
    }
  }
  return closed;
}

/** How far two world-space ends are from meeting: the gap between them, and how
 *  far they are from facing each other squarely. */
function misfit(a: Connector, b: Connector): JointFlex {
  return {
    mm: Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y),
    deg: Math.abs(wrapDeg(a.angle - b.angle - 180)),
  };
}

function wrapDeg(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}
