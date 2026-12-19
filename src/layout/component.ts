import type { Placed } from "../types";

/** Everything that moves when several pieces are dragged: each one, and all that moves
 *  with it. */
export const movingWith = (pieces: Placed[], uids: string[]): string[] => [
  ...new Set(uids.flatMap((uid) => componentOf(pieces, uid))),
];

/** Everything that moves together with a piece: the chain it is joined into,
 *  plus the borders hosted on that chain. */
export function componentOf(pieces: Placed[], uid: string): string[] {
  const byUid = new Map(pieces.map((p) => [p.uid, p]));
  const visited = new Set<string>();
  const queue = [uid];
  while (queue.length) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const m of byUid.get(cur)?.mates ?? []) {
      if (m && !visited.has(m.uid)) queue.push(m.uid);
    }
  }
  // Borders ride along with their host. One-directional on purpose: a host
  // pulls its borders, but grabbing a border alone only moves the border.
  for (const p of pieces) {
    if (p.host && visited.has(p.host)) visited.add(p.uid);
  }
  return Array.from(visited);
}
