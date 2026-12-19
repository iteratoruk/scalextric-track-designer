import { describe, expect, test } from "vitest";
import type { RoomRect } from "../types";
import { addToRoom, defaultRoom, drawnRect, rectangularRoom, roomBounds, roomOutline } from "./room";

const add = (x: number, y: number, w: number, h: number): RoomRect => ({ op: "add", x, y, w, h });
const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
/** Corners as text, starting from the top-left one, so loops compare simply. */
const loops = (room: RoomRect[]) => roomOutline(room).map((l) => l.map((p) => `${p.x},${p.y}`).join(" "));

describe("the room's outline", () => {
  test("one rectangle", () => {
    expect(loops(rectangularRoom(4000, 3000))).toEqual(["0,0 4000,0 4000,3000 0,3000"]);
  });

  test("an L: one outline round both, with no line where they meet", () => {
    expect(loops([add(0, 0, 4000, 3000), add(4000, 1000, 1500, 2000)])).toEqual([
      "0,0 4000,0 4000,1000 5500,1000 5500,3000 0,3000",
    ]);
  });

  test("overlapping rectangles merge, in either order", () => {
    const a = add(0, 0, 200, 200);
    const b = add(100, 100, 200, 200);
    const merged = ["0,0 200,0 200,100 300,100 300,300 100,300 100,200 0,200"];
    expect(loops([a, b])).toEqual(merged);
    expect(loops([b, a])).toEqual(merged);
  });

  test("rectangles that don't touch have an outline each", () => {
    expect(loops([add(0, 0, 100, 100), add(300, 0, 100, 100)])).toHaveLength(2);
  });

  test("rectangles that only share a corner stay separate", () => {
    const got = loops([add(0, 0, 100, 100), add(100, 100, 100, 100)]);
    expect(got).toEqual(["0,0 100,0 100,100 0,100", "100,100 200,100 200,200 100,200"]);
  });

  test("a gap enclosed by the room is a second outline", () => {
    const ring = [add(0, 0, 300, 100), add(0, 200, 300, 100), add(0, 0, 100, 300), add(200, 0, 100, 300)];
    expect(loops(ring)).toHaveLength(2);
  });
});

describe("the room's bounds", () => {
  test("take in every rectangle, wherever its corner is", () => {
    expect(roomBounds([add(0, 0, 4000, 3000), add(-500, 1000, 600, 500)])).toEqual(rect(-500, 0, 4500, 3000));
  });
});

describe("adding to the room", () => {
  test("adds to it once there is track on the canvas", () => {
    const room = addToRoom(defaultRoom(), rect(4000, 0, 1000, 1000), true);
    expect(room).toEqual([add(0, 0, 4000, 3000), add(4000, 0, 1000, 1000)]);
  });

  test("the first rectangle on an empty canvas replaces the default room", () => {
    expect(addToRoom(defaultRoom(), rect(100, 100, 2500, 2000), false)).toEqual([add(100, 100, 2500, 2000)]);
  });

  test("the second adds to the first, even with no track yet", () => {
    const first = addToRoom(defaultRoom(), rect(0, 0, 2500, 2000), false);
    expect(addToRoom(first, rect(2500, 0, 500, 500), false)).toHaveLength(2);
  });

  test("a rectangle already inside the room changes nothing", () => {
    const room = defaultRoom();
    expect(addToRoom(room, rect(100, 100, 500, 500), true)).toBe(room);
  });
});

describe("drawing a rectangle", () => {
  test("snaps its corners to 50 mm, dragged in any direction", () => {
    expect(drawnRect({ x: 1012, y: 988 }, { x: 2520, y: 1760 })).toEqual(rect(1000, 1000, 1500, 750));
    expect(drawnRect({ x: 2520, y: 1760 }, { x: 1012, y: 988 })).toEqual(rect(1000, 1000, 1500, 750));
  });

  test("one with no area is nothing", () => {
    expect(drawnRect({ x: 1000, y: 1000 }, { x: 1020, y: 2000 })).toBeNull();
  });
});
