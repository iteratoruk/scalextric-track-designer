import { describe, expect, test } from "vitest";
import { catalogue, getDef } from "../catalogue";
import { createStore } from "../state/store";
import { readTrack } from "../state/track-file";
import type { Placed, Track } from "../types";
import { heightWarnings } from "../ui/hint";
import { pieceList } from "../ui/plan";
import { BANK_RISE, bankLift, canBank } from "./banking";
import { crossings } from "./crossings";
import { heightsOf } from "./heights";
import { defaultRoom } from "./room";

const R2 = "c8206-r2-curve";
const at = (uid: string, defId: string, more: Partial<Placed> = {}): Placed => ({
  uid, defId, pos: { x: 1000, y: 1000 }, rotation: 0, mates: getDef(defId).connectors.map(() => null), ...more,
});
const layout = (...pieces: Placed[]): Track => ({ version: 2, name: "test", room: defaultRoom(), pieces });

test("ordinary R2 and R3 curves can be banked, and nothing else", () => {
  expect(catalogue.filter((d) => canBank(d.id)).map((d) => d.id).sort()).toEqual([
    "c8204-r3-curve", "c8206-r2-curve", "c8234-r2-half-curve",
  ]);
});

test("lifts the outer edge by 27 mm and the inner edge by none", () => {
  const curve = at("a", R2, { banked: true });
  expect([214, 292, 370].map((r) => Math.round(bankLift(curve, r) * 10) / 10)).toEqual([0, 13.5, 27.1]);
  expect(bankLift(at("a", R2), 370)).toBe(0);
});

describe("banking a curve", () => {
  const stored = (...pieces: Placed[]) => {
    const store = createStore();
    store.setTrack(layout(...pieces));
    return store;
  };

  test("doing it twice leaves the curve as it was, and it can be undone", () => {
    const store = stored(at("a", R2));
    const before = structuredClone(store.getState().track);
    store.gesture(() => store.toggleBank("a"));
    expect(store.getState().track.pieces[0]).toEqual({ ...before.pieces[0], banked: true });
    store.gesture(() => store.toggleBank("a"));
    expect(store.getState().track).toEqual(before);
    store.undo();
    expect(store.getState().track.pieces[0]!.banked).toBe(true);
  });

  test("does nothing to a straight", () => {
    const store = stored(at("a", "c8205-straight"));
    store.toggleBank("a");
    expect(store.getState().track.pieces[0]!.banked).toBeUndefined();
  });

  test("moves nothing, and leaves its joints at the height they were", () => {
    const store = stored(at("a", R2, { heldAt: [40, 30] }));
    store.toggleBank("a");
    const [piece] = store.getState().track.pieces;
    expect(piece).toMatchObject({ pos: { x: 1000, y: 1000 }, rotation: 0 });
    expect(heightsOf(store.getState().track).of(piece!)).toEqual([40, 30]);
  });
});

test("leaves less room under track that passes over the outer edge", () => {
  // A straight 70 mm up, across the middle of the curve.
  const a = Math.PI / 8;
  const middle = { x: 1000 + 292 * Math.sin(a), y: 1000 + 292 - 292 * Math.cos(a) };
  const over = at("over", "c8205-straight", {
    pos: { x: middle.x - 175 * Math.sin(a), y: middle.y + 175 * Math.cos(a) }, rotation: -67.5, heldAt: [70, 70],
  });
  const clear = (banked?: true) => {
    const track = layout(at("a", R2, banked ? { banked } : {}), over);
    const [crossing] = crossings(track);
    expect(crossing).toMatchObject({ upper: "over", lower: "a" });
    return { clear: crossing!.clear, warning: heightWarnings(track) };
  };
  expect(clear().clear).toBeCloseTo(62.4);
  expect(clear().warning).toBe("");
  expect(clear(true).clear).toBeGreaterThan(62.4 - BANK_RISE);
  expect(clear(true).clear).toBeLessThan(62.4 - BANK_RISE + 3);
  expect(clear(true).warning).toBe("1 crossing too low for a car");
});

test("banked curves have a line of their own in the piece list, next to flat ones", () => {
  const { track } = pieceList([at("a", R2), at("b", R2, { banked: true }), at("c", R2, { banked: true }), at("d", "c8204-r3-curve", { banked: true })]);
  expect(track.map(({ key, code, title, count }) => [key, code, title, count])).toEqual([
    ["1", "C8206", "R2 Curve", 1],
    ["2", "C8206", "R2 Curve, banked", 2],
    ["3", "C8204", "R3 Curve, banked", 1],
  ]);
});

test("saved layouts keep their banking, and are refused if it makes no sense", () => {
  const track = layout(at("a", R2, { banked: true }));
  expect(readTrack(structuredClone(track))).toEqual(track);
  expect(() => readTrack(layout(at("a", "c8205-straight", { banked: true })))).toThrow(/damaged/);
  expect(() => readTrack(layout({ ...at("a", R2), banked: "yes" as unknown as true }))).toThrow(/damaged/);
});
