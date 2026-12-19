import { describe, expect, test } from "vitest";
import { findChainSnap, snapped, worldConnector } from "../canvas/snap";
import { getDef } from "../catalogue";
import { createStore } from "../state/store";
import { readTrack } from "../state/track-file";
import type { Placed, Track, Vec } from "../types";
import { heightWarnings } from "../ui/hint";
import { closeLoops } from "./closure";
import { crossings, drawingOrder } from "./crossings";
import { withMate } from "./ends";
import { circuit01 } from "./fixtures/rebuild";
import { heightsOf, MAX_HEIGHT, RAMP_GRADIENT } from "./heights";
import { defaultRoom } from "./room";

const S350 = "c8205-straight";
const S175 = "c8222-half-straight";
const R2 = "c8206-r2-curve";
const BRIDGE = "c8295-elevated-crossover";

const at = (uid: string, defId: string, pos: Vec, rotation = 0): Placed => ({
  uid, defId, pos, rotation, mates: getDef(defId).connectors.map(() => null),
});
const layout = (...pieces: Placed[]): Track => ({ version: 2, name: "test", room: defaultRoom(), pieces });

/** Join a chain of pieces on from one end of the last piece laid. */
function extend(track: Track, from: string, idx: number, ...chain: [uid: string, defId: string][]): Track {
  let end = { uid: from, idx };
  for (const [uid, defId] of chain) {
    const target = worldConnector(track.pieces.find((p) => p.uid === end.uid)!, end.idx);
    const piece = at(uid, defId, target.pos, target.angle);
    const snap = findChainSnap([piece], track.pieces.filter((p) => p.uid === end.uid), 5)!;
    Object.assign(piece, snapped(piece, snap));
    piece.mates = withMate(piece, snap.movingIdx, { uid: end.uid, connectorIdx: snap.targetIdx });
    const host = track.pieces.find((p) => p.uid === end.uid)!;
    host.mates = withMate(host, snap.targetIdx, { uid, connectorIdx: snap.movingIdx });
    track = closeLoops({ ...track, pieces: [...track.pieces, piece] }, [uid]);
    end = { uid, idx: 1 - snap.movingIdx };
  }
  return track;
}
const ends = (track: Track, uid: string) =>
  heightsOf(track).of(track.pieces.find((p) => p.uid === uid)!).map((h) => Math.round(h * 10) / 10);
const hold = (track: Track, uid: string, idx: number, height: number | null) => {
  const store = createStore();
  store.setTrack(structuredClone(track));
  store.setHeight({ uid, idx }, height);
  return store.getState().track;
};

const bridge = () => layout(at("x", BRIDGE, { x: 2000, y: 1500 }));
const row = (n: number, defId = S350) =>
  extend(layout(at("s0", defId, { x: 0, y: 500 })), "s0", 1, ...Array.from({ length: n - 1 }, (_, i): [string, string] => [`s${i + 1}`, defId]));

describe("a ramp from a bridge", () => {
  test("comes down to the floor as far off as the official layouts have it", () => {
    const track = extend(bridge(), "x", 3, ["a", S350], ["b", S350], ["c", S175], ["d", S350]);
    expect(ends(track, "x")).toEqual([0, 0, 70, 70]);
    expect([ends(track, "a"), ends(track, "b"), ends(track, "c"), ends(track, "d")]).toEqual([[70, 42], [42, 14], [14, 0], [0, 0]]);
    expect(heightsOf(track).steep).toEqual([]);
  });

  test("is too steep if the track ends sooner", () => {
    const track = extend(bridge(), "x", 3, ["a", S350]);
    expect(ends(track, "a")).toEqual([70, 0]);
    expect(heightsOf(track).steep).toEqual([{ uid: "a", gradient: 0.2 }]);
    expect(heightWarnings(track)).toBe("1 piece too steep");
  });

  test("goes round bends, by the length of their centre line", () => {
    const track = extend(bridge(), "x", 3, ["a", R2], ["b", S350], ["c", S350]);
    const bend = (292 * Math.PI) / 4;
    expect(ends(track, "a")[1]).toBeCloseTo(70 * (1 - bend / (bend + 700)), 1);
  });

  test("leaves the track that goes under on the floor", () => {
    const track = extend(bridge(), "x", 1, ["a", S350]);
    expect(ends(track, "a")).toEqual([0, 0]);
  });
});

describe("holding a joint", () => {
  test("raises a hill in level track, down to the floor on each side", () => {
    const track = hold(row(10), "s4", 1, 56);
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ends(track, `s${i}`)[1])).toEqual([0, 0, 0, 28, 56, 28, 0, 0, 0, 0]);
  });

  test("slopes evenly to the next height held, whichever side it is set from", () => {
    const track = hold(hold(row(6), "s1", 1, 60), "s4", 0, 30);
    expect([1, 2, 3].map((i) => ends(track, `s${i}`)[1])).toEqual([60, 45, 30]);
  });

  test("keeps track between two equal heights level", () => {
    const track = hold(hold(row(8), "s1", 1, 60), "s4", 1, 60);
    expect([1, 2, 3, 4].map((i) => ends(track, `s${i}`)[1])).toEqual([60, 60, 60, 60]);
  });

  test("can hold a joint on the floor, and a loose end up", () => {
    const held = hold(hold(row(4), "s3", 1, 40), "s1", 1, 0);
    expect([1, 2, 3].map((i) => ends(held, `s${i}`)[1])).toEqual([0, 20, 40]);
  });

  test("never hangs a short loop level in the air from one support", () => {
    const oval = extend(layout(at("c0", R2, { x: 1000, y: 1000 })), "c0", 1, ...[1, 2, 3, 4, 5, 6, 7].map((i): [string, string] => [`c${i}`, R2]));
    expect(oval.pieces.every((p) => p.mates.every(Boolean))).toBe(true);
    const track = hold(oval, "c0", 0, 80);
    const heights = heightsOf(track).joints.map((j) => Math.round(j.height)).sort((a, b) => a - b);
    expect(heights).toEqual([0, 20, 20, 40, 40, 60, 60, 80]);
  });

  test("is undone by letting go, and leaves no trace", () => {
    const flat = row(5);
    expect(hold(hold(flat, "s2", 1, 50), "s2", 1, null)).toEqual(flat);
  });

  test("can't change a bridge", () => {
    const track = extend(bridge(), "x", 3, ["a", S350]);
    expect(hold(track, "a", 0, 20)).toEqual(track);
  });

  test("tilts a crossroads as one piece, with both roads level where they cross", () => {
    const cross = layout(at("x", "c8210-straight-crossover", { x: 1000, y: 1000 }));
    const track = [0, 1, 2, 3].reduce((t, idx) => hold(t, "x", idx, idx < 2 ? 20 : 40), cross);
    expect(ends(track, "x")).toEqual([20, 20, 40, 40]);
    expect(heightsOf(track).joints).toHaveLength(4);
  });

  test("both lanes of an end are at one height when single lanes join it", () => {
    let track = layout(at("a", S350, { x: 0, y: 0 }));
    for (const [uid, y] of [["l", -39], ["r", 39]] as const) {
      const piece = at(uid, "c7016-single-lane-half-straight", { x: 350, y });
      const snap = findChainSnap([piece], track.pieces, 5)!;
      piece.mates = withMate(piece, snap.movingIdx, { uid: "a", connectorIdx: snap.targetIdx });
      track.pieces[0]!.mates = withMate(track.pieces[0]!, snap.targetIdx, { uid, connectorIdx: snap.movingIdx });
      track = { ...track, pieces: [...track.pieces, piece] };
    }
    track = hold(track, "l", 0, 14);
    expect([ends(track, "a")[1], ends(track, "l")[0], ends(track, "r")[0]]).toEqual([14, 14, 14]);
    expect(heightsOf(track).joints.find((j) => j.height > 0)!.at).toEqual({ x: 350, y: 0 });
  });

  test("outlasts a piece being taken away, even one joined before its neighbour", () => {
    const store = createStore();
    store.setTrack(hold(layout(at("a", S350, { x: 0, y: 500 })), "a", 1, 30));
    store.setTrack(extend(store.getState().track, "a", 1, ["b", S350]));
    store.detach("a");
    const [a, b] = store.getState().track.pieces;
    expect(a!.heldAt).toBeUndefined();
    expect(b!.heldAt).toEqual([30, null]);
  });
});

describe("crossings", () => {
  const over = (height: number) => {
    const upper = [0, 1].reduce((t, idx) => hold(t, "u", idx, height), layout(at("u", S350, { x: 1000, y: 825 }, 90)));
    return layout(...upper.pieces, at("l", S350, { x: 825, y: 1000 }));
  };

  test("with the room a bridge gives are fine", () => {
    const [crossing] = crossings(over(70));
    expect(crossing).toMatchObject({ upper: "u", lower: "l" });
    expect(crossing!.at.x).toBeCloseTo(1000, 0);
    expect(heightWarnings(over(70))).toBe("");
  });

  test("with less are too low, and with none are overlaps", () => {
    expect(heightWarnings(over(50))).toBe("1 crossing too low for a car");
    expect(heightWarnings(over(0))).toBe("1 overlap");
  });

  test("the one on top is drawn last, even with the other selected", () => {
    const track = over(70);
    const order = (selected: string | null) =>
      drawingOrder(track, heightsOf(track), crossings(track), selected).map((p) => p.uid);
    expect(order(null)).toEqual(["l", "u"]);
    expect(order("l")).toEqual(["l", "u"]);
  });

  test("level track is drawn in the order it was laid, the selected piece last", () => {
    const track = row(4);
    expect(drawingOrder(track, heightsOf(track), [], "s1").map((p) => p.uid)).toEqual(["s0", "s2", "s3", "s1"]);
  });

  test("track laid side by side or end to end doesn't count", () => {
    const track = row(3);
    track.pieces.push(at("beside", S350, { x: 100, y: 500 + 156 }));
    expect(crossings(track)).toEqual([]);
  });
});

test("the circuit built for real has no overlaps or low crossings", () => {
  const track = circuit01();
  expect(crossings(track).filter((c) => c.clear < 62)).toEqual([]);
  expect(Math.max(...heightsOf(track).joints.map((j) => j.height))).toBe(70);
});

describe("saved layouts", () => {
  test("keep their heights", () => {
    const track = hold(row(5), "s2", 1, 50);
    expect(readTrack(structuredClone(track))).toEqual(track);
  });

  test.each([[[50]], [[-1, null]], [[MAX_HEIGHT + 1, null]], [["50", null]], ["50"]])("with heights of %j are refused", (heldAt) => {
    const track = row(1);
    Object.assign(track.pieces[0]!, { heldAt });
    expect(() => readTrack(track)).toThrow(/damaged/);
  });
});

test("a sound ramp climbs 8%", () => expect(RAMP_GRADIENT).toBeCloseTo(0.08));

describe("where track branches", () => {
  test("a ramp into a crossroads is as sound as one along plain track", () => {
    // 700 mm down to the crossroads, and at least 467 more beyond it.
    let track = layout(at("x", "c8210-straight-crossover", { x: 2000, y: 1500 }));
    for (const idx of [0, 1, 2, 3]) track = extend(track, "x", idx, [`${idx}a`, S350], [`${idx}b`, S350]);
    const top = track.pieces.find((p) => p.uid === "0b")!;
    track = hold(track, "0b", top.mates.indexOf(null), 70);
    expect(heightsOf(track).steep).toEqual([]);
    expect(Math.max(...ends(track, "0b"))).toBe(70);
  });

  test("no piece is steeper than the steepest way down makes it", () => {
    let track = extend(layout(at("x", "c8210-straight-crossover", { x: 1000, y: 1000 })), "x", 0, ["a", S350]);
    track = extend(extend(track, "x", 1, ["b", S350], ["c", S350]), "x", 2, ["d", S350], ["e", S350], ["f", S350]);
    track = hold(track, "a", track.pieces.find((p) => p.uid === "a")!.mates[0] ? 1 : 0, 60);
    const lengths = { a: 350, west: 117, south: 292 }; // to the nearest loose end, at the far side of the crossing
    const steepest = 60 / (lengths.a + lengths.west + lengths.south);
    for (const { gradient } of heightsOf(track).steep) expect(gradient).toBeLessThanOrEqual(steepest + 1e-9);
    const all = heightsOf(track).joints.map((j) => j.height);
    expect(Math.min(...all)).toBe(0);
    expect(Math.max(...all)).toBe(60);
  });

  test("the space over the middle of a tilted crossroads is measured from there", () => {
    const x = [0, 1, 2, 3].reduce(
      (t, idx) => hold(t, "x", idx, idx < 2 ? 70 : 0),
      layout(at("x", "c8210-straight-crossover", { x: 1000, y: 1000 })),
    );
    const middle = heightsOf(x).middleOf(x.pieces[0]!)!;
    expect(middle).toBeCloseTo(35);
    const over = at("o", "c8236-short-straight", { x: 961, y: 1000 }, 0);
    const track = layout(x.pieces[0]!, { ...over, heldAt: [110, 110] });
    expect(crossings(track)[0]!.clear).toBeGreaterThan(110 - 70 * 0.75 - 7.6);
  });
});
