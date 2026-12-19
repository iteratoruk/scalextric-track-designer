import { describe, expect, test } from "vitest";
import { findChainSnap, snapped } from "../canvas/snap";
import { getDef } from "../catalogue";
import { createStore } from "../state/store";
import { readTrack } from "../state/track-file";
import type { Placed, Track, Vec } from "../types";
import { closeLoops, jointFlex, openLoops } from "./closure";
import { endOn, freeEnds, hasEnd, openEnds, withMate } from "./ends";
import { defaultRoom } from "./room";

const STRAIGHT = "c8205-straight";
const SINGLE = "c7016-single-lane-half-straight";

const at = (uid: string, defId: string, pos: Vec, rotation = 0): Placed => ({
  uid, defId, pos, rotation, mates: getDef(defId).connectors.map(() => null),
});

/** A layout built as the canvas does it: each piece dropped a few mm off, then
 *  snapped, and any loop it completes closed. */
function build(...drops: [uid: string, defId: string, x: number, y: number][]): Track {
  let track: Track = { version: 2, name: "test", room: defaultRoom(), pieces: [] };
  for (const [uid, defId, x, y] of drops) {
    const piece = at(uid, defId, { x: x + 6, y: y - 5 });
    const snap = findChainSnap([piece], track.pieces);
    if (snap) {
      Object.assign(piece, snapped(piece, snap));
      piece.mates = withMate(piece, snap.movingIdx, { uid: snap.targetUid, connectorIdx: snap.targetIdx });
      const target = track.pieces.find((p) => p.uid === snap.targetUid)!;
      target.mates = withMate(target, snap.targetIdx, { uid, connectorIdx: snap.movingIdx });
    }
    track = closeLoops({ ...track, pieces: [...track.pieces, piece] }, [uid]);
  }
  return track;
}
const joined = (track: Track, uid: string) => track.pieces.find((p) => p.uid === uid)!.mates.map((m) => m?.uid ?? null);
const open = (track: Track) => track.pieces.flatMap((p) => openEnds(p).map((i) => `${p.uid}${i}`));

describe("a two-lane end", () => {
  const free = at("a", STRAIGHT, { x: 0, y: 0 });

  test("can be joined whole or by either half, and counts as one open end", () => {
    expect(freeEnds(free)).toEqual([0, 2, 3, 1, 4, 5]);
    expect(openEnds(free)).toEqual([0, 1]);
  });

  test("has its halves on its slots, left then right looking out", () => {
    expect(endOn(STRAIGHT, 4).pos).toEqual({ x: 350, y: -39 });
    expect(endOn(STRAIGHT, 5).pos).toEqual({ x: 350, y: 39 });
    expect(endOn(STRAIGHT, 2).pos.y).toBeCloseTo(39);
  });

  test("joined by one half, leaves the other open and can't be joined whole", () => {
    const half = { ...free, mates: withMate(free, 4, { uid: "b", connectorIdx: 0 }) };
    expect(freeEnds(half)).toEqual([0, 2, 3, 5]);
    expect(openEnds(half)).toEqual([0, 5]);
  });

  test("is as it was once a half is freed again", () => {
    const half = { ...free, mates: withMate(free, 4, { uid: "b", connectorIdx: 0 }) };
    expect(withMate(half, 4, null)).toEqual(free.mates);
  });

  test("single-lane ends have no halves", () => {
    expect(hasEnd(STRAIGHT, 5)).toBe(true);
    expect(hasEnd(STRAIGHT, 6)).toBe(false);
    expect(hasEnd(SINGLE, 2)).toBe(false);
  });
});

describe("dropping single-lane track", () => {
  test("two fill the two halves of an end, without turning round", () => {
    const track = build(["a", STRAIGHT, 0, 0], ["l", SINGLE, 350, -39], ["r", SINGLE, 350, 39]);
    expect(joined(track, "a")).toEqual([null, null, null, null, "l", "r"]);
    expect(track.pieces.map((p) => [Math.round(p.pos.x), Math.round(p.pos.y), p.rotation])).toEqual([
      [6, -5, 0], [356, -44, 0], [356, 34, 0],
    ]);
  });

  test("two-lane track joins on to both at once", () => {
    const track = build(["a", STRAIGHT, 0, 0], ["l", SINGLE, 350, -39], ["r", SINGLE, 350, 39], ["b", STRAIGHT, 525, 0]);
    expect(joined(track, "b")).toEqual([null, null, "r", "l"]);
    expect(open(track)).toEqual(["a0", "b1"]);
    expect(openLoops(track)).toEqual([]);
  });

  test("two-lane track doesn't join another one lane across", () => {
    const track = build(["a", STRAIGHT, 0, 0], ["b", STRAIGHT, 350, 70]);
    expect(open(track)).toHaveLength(4);
  });
});

test.each([
  ["right", "c7015", 1],
  ["left", "c7014", -1],
])("a whole pit lane on the %s closes exactly, with only its two outer ends open", (hand, code, side) => {
  // The main track's far lane runs alongside on single-lane straights; its near
  // lane and the pit lane share two-lane track between the entry and the exit.
  const single = (n: number): [string, string, number, number] => [`s${n}`, SINGLE, 350 + n * 175, -39 * side];
  const track = build(
    ["a", STRAIGHT, 0, 0],
    ["in", `${code}-pit-entry-${hand}`, 350, 39 * side],
    ["pit", STRAIGHT, 875, 78 * side],
    ["out", `${code}-pit-exit-${hand}`, 1225, 78 * side],
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(single),
    ["b", STRAIGHT, 1750, 0],
  );
  expect(open(track)).toEqual(["a0", "b1"]);
  expect(openLoops(track)).toEqual([]);
  for (const { mm, deg } of jointFlex(track)) {
    expect(mm).toBeLessThan(1e-6);
    expect(deg).toBeLessThan(1e-6);
  }
});

test("removing or freeing a single-lane piece leaves no trace on its neighbours", () => {
  for (const change of ["removePiece", "detach"] as const) {
    const store = createStore();
    store.setTrack(build(["a", STRAIGHT, 0, 0], ["l", SINGLE, 350, -39], ["b", STRAIGHT, 525, 0]));
    store[change]("l");
    expect(store.getState().track.pieces.filter((p) => p.uid !== "l").map((p) => p.mates)).toEqual([[null, null], [null, null]]);
    expect(JSON.stringify(store.getState().track)).not.toContain('"l","connectorIdx"');
  }
});

describe("opening a layout saved when a C7017 took up a whole end", () => {
  const INNER = "c7017-r3-single-lane";
  const R3 = "c8204-r3-curve";
  const old = (): Track => ({
    version: 2,
    name: "old",
    room: defaultRoom(),
    pieces: [
      { ...at("a", STRAIGHT, { x: 650, y: 1000 }), mates: [null, { uid: "c", connectorIdx: 0 }] },
      { ...at("c", INNER, { x: 1000, y: 1000 }), mates: [{ uid: "a", connectorIdx: 1 }, { uid: "b", connectorIdx: 0 }] },
      {
        ...at("b", R3, { x: 1000 + 448 * Math.sin(Math.PI / 8), y: 1000 + 448 * (1 - Math.cos(Math.PI / 8)) }, 22.5),
        mates: [{ uid: "c", connectorIdx: 1 }, null],
      },
    ],
  });

  test("joins it to the half it lies against, and moves nothing", () => {
    const track = readTrack(old());
    expect(track.pieces.map(({ pos, rotation }) => ({ pos, rotation }))).toEqual(old().pieces.map(({ pos, rotation }) => ({ pos, rotation })));
    expect(joined(track, "a")).toEqual([null, null, null, null, null, "c"]);
    expect(joined(track, "c")).toEqual(["a", "b"]);
    for (const { mm } of jointFlex(track)) expect(mm).toBeLessThan(1e-6);
  });

  test("reads the same a second time", () => {
    const once = readTrack(old());
    expect(readTrack(structuredClone(once))).toEqual(once);
  });

  test("takes apart two that were joined back to front, as their lanes don't meet", () => {
    const track = readTrack({
      ...old(),
      pieces: [
        { ...at("c", INNER, { x: 1000, y: 1000 }), mates: [{ uid: "d", connectorIdx: 0 }, null] },
        { ...at("d", INNER, { x: 1000, y: 1000 }, 180), mates: [{ uid: "c", connectorIdx: 0 }, null] },
      ],
    });
    expect(track.pieces.map((p) => p.mates)).toEqual([[null, null], [null, null]]);
  });
});

test("a layout with an end joined whole and by a half is refused as damaged", () => {
  const track = build(["a", STRAIGHT, 0, 0], ["l", SINGLE, 350, -39], ["b", STRAIGHT, 2000, 0]);
  const [a, , b] = track.pieces;
  a!.mates[1] = { uid: "b", connectorIdx: 0 };
  b!.mates[0] = { uid: "a", connectorIdx: 1 };
  expect(() => readTrack(track)).toThrow(/damaged/);
});
