import type { Placed, Track } from "../types";
import { union, worldBounds, type Rect } from "./bounds";
import { withMate } from "./ends";
import { roomBounds } from "./room";

/** Space left between a copy and what it was copied from, in mm. */
const GAP = 60;

/** Copies of some pieces, joined to each other as they are, and to nothing else. */
export function copiesOf(track: Track, uids: string[], newUid: () => string): Placed[] {
  const names = new Map(uids.map((uid) => [uid, newUid()]));
  return track.pieces
    .filter((p) => names.has(p.uid))
    .map(({ host, ...piece }) => {
      const copy: Placed = { ...structuredClone(piece), uid: names.get(piece.uid)! };
      piece.mates.forEach((mate, idx) => {
        if (!mate) return;
        const uid = names.get(mate.uid);
        copy.mates = withMate(copy, idx, uid === undefined ? null : { ...mate, uid });
      });
      const hostCopy = host && names.get(host);
      return hostCopy ? { ...copy, host: hostCopy } : copy;
    });
}

/** Move copies clear of what they were copied from: to whichever side has room, below
 *  by choice. */
export function setBeside(track: Track, copies: Placed[]): Placed[] {
  const box = union(copies.map(worldBounds));
  const room = roomBounds(track.room);
  const others = track.pieces.map(worldBounds);
  const sides = [
    { x: 0, y: box.h + GAP },
    { x: 0, y: -box.h - GAP },
    { x: box.w + GAP, y: 0 },
    { x: -box.w - GAP, y: 0 },
  ];
  const at = (d: { x: number; y: number }): Rect => ({ ...box, x: box.x + d.x, y: box.y + d.y });
  const inRoom = (r: Rect) => r.x >= room.x && r.y >= room.y && r.x + r.w <= room.x + room.w && r.y + r.h <= room.y + room.h;
  const clear = (r: Rect) => others.every((o) => r.x >= o.x + o.w || o.x >= r.x + r.w || r.y >= o.y + o.h || o.y >= r.y + r.h);
  const by = sides.find((d) => inRoom(at(d)) && clear(at(d))) ?? sides.find((d) => inRoom(at(d))) ?? sides[0]!;
  return copies.map((p) => ({ ...p, pos: { x: p.pos.x + by.x, y: p.pos.y + by.y } }));
}
