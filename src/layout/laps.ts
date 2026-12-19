import { getDef } from "../catalogue";
import type { Lane, Placed, Track } from "../types";
import { baseOf, laneEnd, partnerOf } from "./ends";

/** One lane, followed all the way round until it meets itself. */
export type Lap = { length: number; steps: { uid: string; lane: Lane }[] };

/** Lanes that run side by side round the same track. */
export type Circuit = {
  /** Longest first. */
  lanes: Lap[];
  /** Whether the one lane goes round twice, so that cars change sides each lap. */
  swaps: boolean;
};

/** Every circuit in a layout, longest first. Cars are taken to stay in their lanes,
 *  so a Digital lane change or a pit lane is no part of a lap. Lengths are along the
 *  plan: a sound ramp adds under 0.4%, and the same to both lanes. */
export function circuitsOf(track: Track): Circuit[] {
  const key = (uid: string, idx: number) => `${uid}#${idx}`;
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  /** The lane at each end, and the end it leads to. */
  const onward = new Map<string, { lane: Lane; to: number }>();
  for (const { uid, defId } of track.pieces) {
    for (const lane of getDef(defId).lanes ?? []) {
      const [a, b] = lane.ends.map((e) => laneEnd(defId, e)) as [number, number];
      onward.set(key(uid, a), { lane, to: b });
      onward.set(key(uid, b), { lane, to: a });
    }
  }

  const seen = new Set<string>();
  const laps: (Lap & { passes: string[] })[] = [];
  for (const start of onward.keys()) {
    if (seen.has(start)) continue;
    const lap = { length: 0, steps: [] as Lap["steps"], passes: [] as string[] };
    let at: string | null = start;
    while (at !== null && !seen.has(at)) {
      const uid = at.slice(0, at.lastIndexOf("#"));
      const piece: Placed = byUid.get(uid)!;
      const { lane, to } = onward.get(at)!;
      seen.add(at).add(key(uid, to));
      lap.length += lane.length;
      lap.steps.push({ uid, lane });
      lap.passes.push(key(uid, baseOf(piece.defId, to)));
      const next = partnerOf(piece, to, (u) => byUid.get(u)!.defId);
      const nextKey: string | null = next && key(next.uid, next.idx);
      at = nextKey !== null && onward.has(nextKey) ? nextKey : null;
    }
    if (at === start) laps.push(lap);
  }

  // Lanes that share a joint are side by side, so belong to the same circuit. Those
  // that only meet at a crossroads don't.
  const groups: { laps: typeof laps; passes: Set<string> }[] = [];
  for (const lap of laps) {
    // Which end of a piece is left by depends on the way round, so count both sides.
    const joints = new Set(lap.passes.flatMap((p) => [p, jointOpposite(p, byUid)]));
    const beside = groups.filter((g) => [...joints].some((j) => g.passes.has(j)));
    for (const g of beside) groups.splice(groups.indexOf(g), 1);
    groups.push({
      laps: [...beside.flatMap((g) => g.laps), lap],
      passes: new Set([...beside.flatMap((g) => [...g.passes]), ...joints]),
    });
  }
  return groups
    .map(({ laps }): Circuit => {
      const joints = laps[0]!.passes.map((p) => [p, jointOpposite(p, byUid)].sort().join());
      return {
        lanes: laps.map(({ length, steps }) => ({ length, steps })).sort((a, b) => b.length - a.length),
        swaps: laps.length === 1 && new Set(joints).size < joints.length,
      };
    })
    .sort((a, b) => b.lanes[0]!.length - a.lanes[0]!.length);
}

/** The end that a two-lane end is joined to. For one lane wide track, itself will do:
 *  only the lane it carries passes there. */
function jointOpposite(end: string, byUid: Map<string, Placed>): string {
  const cut = end.lastIndexOf("#");
  const mate = byUid.get(end.slice(0, cut))!.mates[Number(end.slice(cut + 1))];
  return mate ? `${mate.uid}#${baseOf(byUid.get(mate.uid)!.defId, mate.connectorIdx)}` : end;
}

/** The circuit to show lane lengths for: the only one, or else the one that the
 *  selected piece is part of. */
export function circuitToShow(circuits: Circuit[], selectedUid: string | null): Circuit | null {
  if (circuits.length === 1) return circuits[0]!;
  return circuits.find((c) => c.lanes.some((l) => l.steps.some((s) => s.uid === selectedUid))) ?? null;
}
