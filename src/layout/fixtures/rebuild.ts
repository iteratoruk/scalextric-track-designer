import { worldConnector } from "../../canvas/snap";
import { getDef } from "../../catalogue";
import type { Placed, Track } from "../../types";
import { readTrack } from "../../state/track-file";
import type { End } from "../closure";
import { endOn, withMate } from "../ends";
import circuit01Json from "./circuit-01.json";

/** circuit-01: a layout built physically, which slots together on the floor. */
export const circuit01 = (): Track => readTrack(structuredClone(circuit01Json));

/** Every joint recorded in a layout, plus any its drawing left open. */
export function allJoints(track: Track): [End, End][] {
  const out: [End, End][] = [];
  const free: End[] = [];
  for (const p of track.pieces)
    p.mates.forEach((m, idx) => {
      if (m) {
        if (p.uid < m.uid || (p.uid === m.uid && idx < m.connectorIdx))
          out.push([{ uid: p.uid, idx }, { uid: m.uid, idx: m.connectorIdx }]);
      } else free.push({ uid: p.uid, idx });
    });
  // Free ends that face each other closely are joints the drawing left open.
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  const used = new Set<number>();
  free.forEach((a, i) =>
    free.forEach((b, j) => {
      if (j <= i || used.has(i) || used.has(j)) return;
      const ca = worldConnector(byUid.get(a.uid)!, a.idx);
      const cb = worldConnector(byUid.get(b.uid)!, b.idx);
      if (Math.hypot(ca.pos.x - cb.pos.x, ca.pos.y - cb.pos.y) < 20) {
        used.add(i);
        used.add(j);
        out.push([a, b]);
      }
    }),
  );
  return out;
}

/**
 * Lays a layout's track out again rigidly from its ideal geometry, joint by
 * joint outward from `rootUid`, recording every joint it uses. `open` joints
 * are never used, and any joint that would close a loop is left open too — so
 * the result is the layout as built up to (but not including) its last joints.
 * Borders are dropped; they play no part in closure.
 */
export function layOutRigidly(
  track: Track,
  joints: [End, End][],
  rootUid: string,
  open: [End, End][] = [],
  swap: Record<string, string> = {},
): Track {
  const isOpen = (a: End, b: End) =>
    open.some(([x, y]) => (same(x, a) && same(y, b)) || (same(x, b) && same(y, a)));
  const source = new Map(track.pieces.map((p) => [p.uid, p]));
  const placed = new Map<string, Placed>();
  const fresh = (uid: string): Placed => {
    const defId = swap[uid] ?? source.get(uid)!.defId;
    return { uid, defId, pos: { x: 0, y: 0 }, rotation: 0, mates: new Array(getDef(defId).connectors.length).fill(null) };
  };
  const root = fresh(rootUid);
  root.pos = { ...source.get(rootUid)!.pos };
  root.rotation = source.get(rootUid)!.rotation;
  placed.set(rootUid, root);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [x, y] of joints) {
      if (isOpen(x, y)) continue;
      const [from, to] = placed.has(x.uid) && !placed.has(y.uid) ? [x, y] : placed.has(y.uid) && !placed.has(x.uid) ? [y, x] : [null, null];
      if (!from || !to) continue;
      const near = worldConnector(placed.get(from.uid)!, from.idx);
      const piece = fresh(to.uid);
      const c = endOn(piece.defId, to.idx);
      piece.rotation = (((near.angle + 180 - c.angle) % 360) + 360) % 360;
      const r = (piece.rotation * Math.PI) / 180;
      piece.pos = {
        x: near.pos.x - (Math.cos(r) * c.pos.x - Math.sin(r) * c.pos.y),
        y: near.pos.y - (Math.sin(r) * c.pos.x + Math.cos(r) * c.pos.y),
      };
      const host = placed.get(from.uid)!;
      host.mates = withMate(host, from.idx, { uid: to.uid, connectorIdx: to.idx });
      piece.mates = withMate(piece, to.idx, { uid: from.uid, connectorIdx: from.idx });
      placed.set(to.uid, piece);
      grew = true;
    }
  }
  return { ...track, pieces: [...placed.values()] };
}

const same = (a: End, b: End) => a.uid === b.uid && a.idx === b.idx;
