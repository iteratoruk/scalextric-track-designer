import { describe, expect, test } from "vitest";
import { getDef } from "../catalogue";
import type { Placed, Track } from "../types";
import { laneSentence } from "../ui/hint";
import { closeLoops } from "./closure";
import { withMate } from "./ends";
import { circuit01 } from "./fixtures/rebuild";
import { circuitsOf, circuitToShow } from "./laps";
import { defaultRoom } from "./room";

const S = "c8205-straight";
const R2 = "c8206-r2-curve";
const RACING = "c8193-racing-curve";
const ONE = "c7016-single-lane-half-straight";

const track = (pieces: Placed[]): Track => ({ version: 2, name: "", room: defaultRoom(), pieces });
/** Pieces joined in a row, and the last to the first, with no need for them to fit. */
function ring(prefix: string, ...defs: string[]): Placed[] {
  const id = (i: number) => `${prefix}${(i + defs.length) % defs.length}`;
  return defs.map((defId, i) => ({
    uid: id(i), defId, pos: { x: 0, y: 0 }, rotation: 0,
    mates: [{ uid: id(i - 1), connectorIdx: 1 }, { uid: id(i + 1), connectorIdx: 0 }],
  }));
}
const join = (pieces: Placed[], a: string, i: number, b: string, j: number) => {
  for (const [from, idx, to, at] of [[a, i, b, j], [b, j, a, i]] as const) {
    const p = pieces.find((q) => q.uid === from)!;
    p.mates = withMate(p, idx, { uid: to, connectorIdx: at });
  }
};
const lengths = (pieces: Placed[]) => circuitsOf(track(pieces)).map((c) => c.lanes.map((l) => Math.round(l.length)));
const oval = [S, S, R2, R2, R2, R2, S, S, R2, R2, R2, R2];

describe("lane lengths", () => {
  test("a circuit's outer lane is longer by a full turn of the space between them", () => {
    const [circuit] = circuitsOf(track(ring("a", ...oval)));
    const [long, short] = circuit!.lanes;
    expect(long!.length).toBeCloseTo(1400 + 2 * Math.PI * 331);
    expect(long!.length - short!.length).toBeCloseTo(2 * Math.PI * 78);
    expect(laneSentence(circuit!)).toBe("Lanes 3.48 m and 2.99 m (490 mm difference)");
  });

  test("a bend turned end for end keeps its lanes on their own sides", () => {
    const s: Placed[] = [
      { uid: "a", defId: R2, pos: { x: 0, y: 0 }, rotation: 0, mates: [null, null] },
      { uid: "b", defId: R2, pos: { x: 0, y: 0 }, rotation: 0, mates: [null, null] },
    ];
    join(s, "a", 1, "b", 1); // right, then left
    join(s, "a", 0, "b", 0);
    const [circuit] = circuitsOf(track(s));
    expect(circuit!.lanes.map((l) => l.length / (Math.PI / 4))).toEqual([expect.closeTo(584), expect.closeTo(584)]);
    expect(laneSentence(circuit!)).toMatch(/\(equal\)$/);
  });

  test("one racing curve makes the lanes one, twice as long, and two keep them apart", () => {
    const [swapped] = circuitsOf(track(ring("a", S, RACING, S, R2, R2, R2, R2, R2, R2)));
    expect(swapped).toMatchObject({ swaps: true });
    expect(swapped!.lanes).toHaveLength(1);
    expect(swapped!.lanes[0]!.length).toBeGreaterThan(2 * (700 + 2 * Math.PI * 292));
    expect(laneSentence(swapped!)).toMatch(/^Lanes swap: \d\.\d\d m every two laps$/);
    const [apart] = circuitsOf(track(ring("a", S, RACING, S, R2, R2, RACING, R2, R2)));
    expect(apart).toMatchObject({ swaps: false });
    expect(apart!.lanes).toHaveLength(2);
  });

  test("track that doesn't join up has no laps", () => {
    const open = ring("a", ...oval);
    open[0]!.mates[0] = null;
    open.at(-1)!.mates[1] = null;
    expect(lengths(open)).toEqual([]);
    expect(lengths([])).toEqual([]);
  });

  test("separate circuits are told apart, and the selected one is shown", () => {
    const circuits = circuitsOf(track([...ring("a", S, S, S), ...ring("b", S, S)]));
    expect(circuits.map((c) => c.lanes.map((l) => l.length))).toEqual([[1050, 1050], [700, 700]]);
    expect(circuitToShow(circuits, null)).toBeNull();
    expect(circuitToShow(circuits, "b1")).toBe(circuits[1]);
    expect(circuitToShow(circuits.slice(0, 1), null)).toBe(circuits[0]);
  });

  test("circuits that only meet at a crossroads are separate", () => {
    const pieces: Placed[] = ["x", "a", "b"].map((uid) => {
      const defId = uid === "x" ? "c8210-straight-crossover" : S;
      return { uid, defId, pos: { x: 0, y: 0 }, rotation: 0, mates: getDef(defId).connectors.map(() => null) };
    });
    join(pieces, "x", 0, "a", 0);
    join(pieces, "x", 1, "a", 1);
    join(pieces, "x", 2, "b", 0);
    join(pieces, "x", 3, "b", 1);
    expect(lengths(pieces)).toEqual([[759, 759], [759, 759]]);
    const eight = structuredClone(pieces); // now one that crosses itself
    join(eight, "a", 1, "x", 2);
    join(eight, "b", 0, "x", 1);
    expect(lengths(eight)).toEqual([[1518, 1518]]);
  });

  test("single-lane track carries on one lane of the two, and the other counts once joined", () => {
    const pieces: Placed[] = ring("a", S, S);
    pieces[0]!.mates = [pieces[0]!.mates[0]!, null];
    pieces[1]!.mates = [null, pieces[1]!.mates[1]!];
    const single = (uid: string): Placed => ({ uid, defId: ONE, pos: { x: 0, y: 0 }, rotation: 0, mates: [null, null] });
    pieces.push(single("l"), single("r"));
    join(pieces, "a0", 4, "l", 0); // the left half, looking out
    join(pieces, "l", 1, "a1", 3); // which is the right half of what it meets
    expect(laneSentence(circuitsOf(track(pieces))[0]!)).toBe("One lane 0.88 m");
    join(pieces, "a0", 5, "r", 0);
    join(pieces, "r", 1, "a1", 2);
    expect(lengths(pieces)).toEqual([[875, 875]]);
  });

  test("lanes that part and take their own routes are each measured along them", () => {
    const pieces: Placed[] = ring("a", S, S);
    pieces[0]!.mates = [pieces[0]!.mates[0]!, null];
    pieces[1]!.mates = [null, pieces[1]!.mates[1]!];
    const single = (uid: string): Placed => ({ uid, defId: ONE, pos: { x: 0, y: 0 }, rotation: 0, mates: [null, null] });
    pieces.push(...["l", "r1", "r2", "r3"].map(single));
    join(pieces, "a0", 4, "l", 0);
    join(pieces, "l", 1, "a1", 3);
    join(pieces, "a0", 5, "r1", 0); // the long way round
    join(pieces, "r1", 1, "r2", 0);
    join(pieces, "r2", 1, "r3", 0);
    join(pieces, "r3", 1, "a1", 2);
    expect(lengths(pieces)).toEqual([[1225, 875]]);
  });

  test("the built circuit: every lane is followed once, and ends meet all the way round", () => {
    const built = closeLoops(circuit01());
    const circuits = circuitsOf(built);
    expect(circuits).toHaveLength(1);
    const steps = circuits[0]!.lanes.flatMap((l) => l.steps);
    expect(new Set(steps.map((s) => s.uid + s.lane.path)).size).toBe(steps.length);
    const all = built.pieces.reduce((n, p) => n + (getDef(p.defId).lanes?.length ?? 0), 0);
    expect(steps.length).toBe(all);
    expect(laneSentence(circuits[0]!)).toBe("Lanes 14.01 m and 14.01 m (equal)");
  });
});
