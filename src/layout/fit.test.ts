import { describe, expect, test } from "vitest";
import { area } from "../catalogue/shape";
import type { Placed, RoomRect, Track, Vec } from "../types";
import { closeLoops } from "./closure";
import { misfits, pictureBounds } from "./fit";
import { circuit01 } from "./fixtures/rebuild";
import { rectangularRoom } from "./room";

const ROOM = rectangularRoom(4000, 3000);
const cut = (x: number, y: number, w: number, h: number): RoomRect => ({ op: "remove", x, y, w, h });
const place = (defId: string, pos: Vec, rotation = 0, uid = "p"): Placed => ({ uid, defId, pos, rotation, mates: [] });
const track = (room: RoomRect[], ...pieces: Placed[]): Track => ({ version: 2, name: "", room, pieces });
const marked = (room: RoomRect[], ...pieces: Placed[]) => misfits(track(room, ...pieces)).map((m) => m.uid);

const STRAIGHT = "c8205-straight"; // 350 × 156 mm, from the middle of its left end
const HALF = 78;

describe("track that doesn't fit in the room", () => {
  test.each<[string, RoomRect[], Vec]>([
    ["partly across an outside wall", ROOM, { x: 3800, y: 1000 }],
    ["wholly outside the room", ROOM, { x: 5000, y: 1000 }],
    ["past a corner of the room", ROOM, { x: -300, y: 20 }],
    ["over a gap in the middle of the room", [...ROOM, cut(1000, 1000, 800, 800)], { x: 900, y: 1200 }],
    ["wholly inside a gap", [...ROOM, cut(1000, 1000, 800, 800)], { x: 1200, y: 1400 }],
    ["over a column narrower than the track", [...ROOM, cut(1100, 1000, 50, 50)], { x: 1000, y: 1025 }],
  ])("is marked when it lies %s", (_, room, pos) => {
    expect(marked(room, place(STRAIGHT, pos))).toEqual(["p"]);
  });

  test("track in the open fits, and so does track across a join between two parts of the room", () => {
    expect(marked(ROOM, place(STRAIGHT, { x: 1000, y: 1000 }))).toEqual([]);
    const joined: RoomRect[] = [...ROOM, { op: "add", x: 4000, y: 500, w: 1000, h: 1000 }];
    expect(marked(joined, place(STRAIGHT, { x: 3800, y: 1000 }))).toEqual([]);
  });

  test("track lying exactly along a wall fits, at any wall", () => {
    expect(
      marked(
        ROOM,
        place(STRAIGHT, { x: 0, y: HALF }, 0, "top-left"),
        place(STRAIGHT, { x: 4000, y: 3000 - HALF }, 180, "bottom-right"),
        place(STRAIGHT, { x: HALF, y: 1000 }, 90, "left"),
      ),
    ).toEqual([]);
  });

  test("joint flex doesn't mark track along a wall, but 5 mm too far does", () => {
    const longest = "c8505-extra-long-straight";
    expect(marked(ROOM, place(longest, { x: 1000, y: HALF }, -0.25))).toEqual([]);
    expect(marked(ROOM, place(longest, { x: 1000, y: HALF - 5 }))).toEqual(["p"]);
  });

  test("a curve round a corner of a chimney breast fits, though the box round it doesn't", () => {
    // An R2 90° bend about (1000, 1000): its inner edge is 214 mm away, so a
    // square corner reaching 140 mm each way from the centre is clear of it.
    const bend = place("c8193-racing-curve", { x: 1000, y: 1000 - 292 });
    expect(marked([...ROOM, cut(1000, 1000 - 140, 140, 140)], bend)).toEqual([]);
    expect(marked([...ROOM, cut(1000, 1000 - 170, 170, 170)], bend)).toEqual(["p"]);
  });

  test("the empty corners of a crossroads don't count, but its arms do", () => {
    const crossroads = place("c8210-straight-crossover", { x: 1000, y: 1000 });
    expect(marked([...ROOM, cut(1100, 1100, 150, 150)], crossroads)).toEqual([]);
    expect(marked([...ROOM, cut(1250, 950, 100, 100)], crossroads)).toEqual(["p"]);
  });

  test("a border is marked by itself when only its barrier crosses the wall", () => {
    const curve = place("c8206-r2-curve", { x: 1000, y: HALF + 10 }, 0, "curve");
    const border = { ...place("c8228-r2-outer-border", curve.pos, 0, "border"), host: "curve" };
    expect(marked(ROOM, curve, border)).toEqual(["border"]);
  });

  test("moving it inside, or extending the room round it, clears the mark", () => {
    const piece = place(STRAIGHT, { x: 3800, y: 1000 });
    expect(marked(ROOM, piece)).toEqual(["p"]);
    expect(marked(ROOM, { ...piece, pos: { x: 3600, y: 1000 } })).toEqual([]);
    expect(marked([...ROOM, { op: "add", x: 4000, y: 0, w: 500, h: 3000 }], piece)).toEqual([]);
  });

  test("gives the part that is outside, to be shaded", () => {
    const [misfit] = misfits(track(ROOM, place(STRAIGHT, { x: 3800, y: 1000 })));
    const outside = misfit!.outside.reduce((sum, shape) => sum + area(shape), 0);
    expect(outside).toBeCloseTo(150 * 156);
    expect(misfit!.outside.flat().every((p) => p.x >= 4000)).toBe(true);
  });

  test("a picture of the layout takes in track outside the room", () => {
    const room = { x: 0, y: 0, w: 4000, h: 3000 };
    expect(pictureBounds(track(ROOM, place(STRAIGHT, { x: 0, y: HALF })))).toEqual(room);
    expect(pictureBounds(track(ROOM, place(STRAIGHT, { x: 3800, y: 1000 })))).toEqual({ ...room, w: 4150 });
  });

  test("circuit-01 fits the room it was built in", () => {
    expect(misfits(closeLoops(circuit01()))).toEqual([]);
  });
});
