import { describe, expect, test } from "vitest";
import type { RoomRect } from "../types";
import { addToRoom, defaultRoom, rectangularRoom, rectBetween, removeFromRoom, roomBounds, roomOutline, snapCorner, wallLengths } from "./room";

const add = (x: number, y: number, w: number, h: number): RoomRect => ({ op: "add", x, y, w, h });
const remove = (x: number, y: number, w: number, h: number): RoomRect => ({ op: "remove", x, y, w, h });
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

  test("adds to the room a new layout starts with, too", () => {
    for (const beyond of [rect(3500, 1000, 900, 1000), rect(4000, 0, 1000, 1000), rect(-500, -500, 600, 600)])
      expect(addToRoom(defaultRoom(), beyond, false)).toEqual([...defaultRoom(), { op: "add", ...beyond }]);
  });

  test("one drawn inside a new layout's room becomes the room, to make it smaller", () => {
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

describe("removing from the room", () => {
  const room = defaultRoom();

  test("a chimney breast: a notch in one wall, still one outline", () => {
    const got = removeFromRoom(room, rect(1500, 0, 1000, 400));
    expect(got).toEqual([...room, remove(1500, 0, 1000, 400)]);
    expect(loops(got)).toEqual(["0,0 1500,0 1500,400 2500,400 2500,0 4000,0 4000,3000 0,3000"]);
  });

  test("a column: an outline of its own inside the room's", () => {
    const got = loops(removeFromRoom(room, rect(2000, 1000, 300, 300)));
    expect(got).toHaveLength(2);
    expect(got[0]).toBe("0,0 4000,0 4000,3000 0,3000");
    expect(got[1]!.split(" ").sort()).toEqual(["2000,1000", "2000,1300", "2300,1000", "2300,1300"]);
  });

  test("a corner cut off, even when the rectangle reaches outside", () => {
    expect(loops(removeFromRoom(room, rect(3000, 2000, 5000, 5000)))).toEqual([
      "0,0 4000,0 4000,2000 3000,2000 3000,3000 0,3000",
    ]);
  });

  test("the room's corner moves when a whole side goes", () => {
    expect(roomBounds(removeFromRoom(room, rect(-100, -100, 600, 4000)))).toEqual(rect(500, 0, 3500, 3000));
  });

  test("a strip right across leaves two parts", () => {
    expect(loops(removeFromRoom(room, rect(1000, 0, 500, 3000)))).toHaveLength(2);
  });

  test("the order matters: adding over a gap fills it in again", () => {
    const holed = removeFromRoom(room, rect(2000, 1000, 300, 300));
    const filled = addToRoom(holed, rect(2000, 1000, 300, 300), true);
    expect(filled).toHaveLength(3);
    expect(loops(filled)).toEqual(loops(room));
  });

  test("it carves the default room, even on an empty canvas", () => {
    expect(addToRoom(removeFromRoom(room, rect(0, 0, 500, 500)), rect(4000, 0, 500, 500), false)).toHaveLength(3);
  });

  test("outside the room, or where it is already gone, changes nothing", () => {
    expect(removeFromRoom(room, rect(5000, 0, 500, 500))).toBe(room);
    const holed = removeFromRoom(room, rect(2000, 1000, 300, 300));
    expect(removeFromRoom(holed, rect(2100, 1100, 100, 100))).toBe(holed);
  });

  test("the whole room can't be removed", () => {
    expect(removeFromRoom(room, rect(-100, -100, 9000, 9000))).toBe(room);
  });
});

describe("drawing a rectangle", () => {
  test("corners snap to 50 mm, or 10 mm for fine work", () => {
    expect(snapCorner({ x: 1012, y: 988 }, false)).toEqual({ x: 1000, y: 1000 });
    expect(snapCorner({ x: 1012, y: 988 }, true)).toEqual({ x: 1010, y: 990 });
    expect(snapCorner({ x: -1012, y: -38 }, true)).toEqual({ x: -1010, y: -40 });
  });

  test("it can be dragged in any direction", () => {
    const [a, b] = [{ x: 1010, y: 1000 }, { x: 2500, y: 1750 }];
    expect(rectBetween(a, b)).toEqual(rect(1010, 1000, 1490, 750));
    expect(rectBetween(b, a)).toEqual(rect(1010, 1000, 1490, 750));
  });

  test("one with no area is nothing", () => {
    expect(rectBetween({ x: 1000, y: 1000 }, { x: 1000, y: 2000 })).toBeNull();
  });
});

describe("the lengths of the walls", () => {
  const summary = (room: RoomRect[]) => wallLengths(room).map((w) => `${w.length} at ${w.middle.x},${w.middle.y} facing ${w.outward.x},${w.outward.y}`);

  test("a plain rectangle needs none: its overall size says it all", () => {
    expect(wallLengths(rectangularRoom(4000, 3000))).toEqual([]);
  });

  test("a chimney breast: the walls it breaks up, and its own three sides", () => {
    expect(summary([add(0, 0, 3700, 2400), remove(1300, 2100, 1000, 300)]).sort()).toEqual([
      "1000 at 1800,2100 facing 0,1",
      "1300 at 650,2400 facing 0,1",
      "1400 at 3000,2400 facing 0,1",
      "300 at 1300,2250 facing 1,0",
      "300 at 2300,2250 facing -1,0",
    ]);
  });

  test("a column in the middle is measured from inside it", () => {
    const walls = summary([add(0, 0, 4000, 3000), remove(1000, 1000, 400, 200)]);
    expect(walls).toContain("400 at 1200,1000 facing 0,1");
    expect(walls).toHaveLength(4);
  });
});
