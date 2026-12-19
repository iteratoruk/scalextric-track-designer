import { describe, expect, test } from "vitest";
import type { Placed, Track } from "../types";
import { worldBounds } from "./bounds";
import { jointFlex } from "./closure";
import { copiesOf, setBeside } from "./duplicate";
import { circuit01 } from "./fixtures/rebuild";
import { rectangularRoom } from "./room";
import { rotateTogether } from "./rotate";
import { readTrack } from "../state/track-file";

const S = "c8205-straight";
const names = () => {
  let n = 0;
  return () => `copy${n++}`;
};
const row = (w = 4000, h = 3000, y = 1000): Track => ({
  version: 2,
  name: "",
  room: rectangularRoom(w, h),
  pieces: [0, 1, 2].map((i): Placed => ({
    uid: `s${i}`, defId: S, pos: { x: 500 + 350 * i, y }, rotation: 0,
    mates: [i > 0 ? { uid: `s${i - 1}`, connectorIdx: 1 } : null, i < 2 ? { uid: `s${i + 1}`, connectorIdx: 0 } : null],
  })),
});

describe("duplicating", () => {
  test("copies are joined to each other, and not to what was left behind", () => {
    const copies = copiesOf(row(), ["s0", "s1"], names());
    expect(copies.map((p) => [p.uid, p.mates])).toEqual([
      ["copy0", [null, { uid: "copy1", connectorIdx: 0 }]],
      ["copy1", [{ uid: "copy0", connectorIdx: 1 }, null]],
    ]);
  });

  test("the whole built circuit copies soundly, borders and half ends and all", () => {
    const track = circuit01();
    const copies = copiesOf(track, track.pieces.map((p) => p.uid), names());
    const both = { ...track, pieces: [...track.pieces, ...setBeside(track, copies)] };
    expect(() => readTrack(structuredClone(both))).not.toThrow();
    expect(readTrack(structuredClone(both)).pieces).toEqual(both.pieces);
    expect(copies.filter((p) => p.host)).toHaveLength(track.pieces.filter((p) => p.host).length);
    expect(jointFlex(both)).toHaveLength(2 * jointFlex(track).length);
  });

  test("a border copied without its curve is free", () => {
    const track = circuit01();
    const border = track.pieces.find((p) => p.host)!;
    expect(copiesOf(track, [border.uid], names())[0]).not.toHaveProperty("host");
  });

  test("a copy is its own: changing it leaves the original alone", () => {
    const track = row();
    const [copy] = copiesOf(track, ["s0"], names());
    copy!.pos.x = 0;
    expect(track.pieces[0]!.pos.x).toBe(500);
  });

  test.each([["below", row(), 0, 1], ["above, if there is no room below", row(4000, 1200, 1100), 0, -1]])("is set down %s", (_, track, x, y) => {
    const placed = setBeside(track, copiesOf(track, ["s0", "s1"], names()));
    expect(Math.sign(placed[0]!.pos.x - 500)).toBe(x);
    expect(Math.sign(placed[0]!.pos.y - track.pieces[0]!.pos.y)).toBe(y);
    const apart = Math.abs(worldBounds(placed[0]!).y - worldBounds(track.pieces[0]!).y);
    expect(apart).toBeCloseTo(156 + 60);
  });
});

describe("turning several pieces", () => {
  const place = (t: Track) => t.pieces.map((p) => [p.pos.x, p.pos.y, p.rotation].map((n) => Math.round(n * 1000) / 1000 + 0));

  test("joined ones turn as they would from any one of them", () => {
    expect(rotateTogether(row(), ["s0", "s2"], 45)).toEqual(rotateTogether(row(), ["s0"], 45));
  });

  test("separate ones keep their places among each other, and turning back retraces it", () => {
    const apart = row();
    for (const p of apart.pieces) p.mates = [null, null];
    const once = rotateTogether(apart, ["s0", "s2"], 90);
    expect(place(once)).toEqual([[850, 650, 90], [850, 1000, 0], [850, 1350, 90]]);
    expect(place(rotateTogether(once, ["s0", "s2"], -90))).toEqual(place(apart));
  });
});
