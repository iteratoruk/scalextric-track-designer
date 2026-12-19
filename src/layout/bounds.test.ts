import { describe, expect, test } from "vitest";
import type { Placed, Track } from "../types";
import { fitView, worldBounds } from "./bounds";
import { rectangularRoom } from "./room";

const room = rectangularRoom(4000, 3000);
const straight = (x: number, y: number, rotation = 0): Placed => ({
  uid: `${x},${y}`, defId: "c8205-straight", pos: { x, y }, rotation, mates: [null, null],
});
const track = (...pieces: Placed[]): Track => ({ version: 2, name: "t", room, pieces });
const wholeRoom = { x: -300, y: -300, w: 4600, h: 3600 };

describe("the bounds of a placed piece", () => {
  test("a straight lying along the room", () => {
    expect(worldBounds(straight(1000, 500))).toEqual({ x: 1000, y: 422, w: 350, h: 156 });
  });

  test("a straight turned a quarter", () => {
    const b = worldBounds(straight(1000, 500, 90));
    expect(b.x).toBeCloseTo(922);
    expect(b.y).toBeCloseTo(500);
    expect(b.w).toBeCloseTo(156);
    expect(b.h).toBeCloseTo(350);
  });
});

describe("zoom to fit", () => {
  test("an empty room is framed with a 300 mm margin", () => {
    expect(fitView(track())).toEqual(wholeRoom);
  });

  test("pieces inside the room don't change the frame", () => {
    expect(fitView(track(straight(0, 100), straight(3600, 2900)))).toEqual(wholeRoom);
  });

  test("the frame grows to take in every piece outside the room, with the same margin", () => {
    const view = fitView(track(straight(-2000, 500), straight(5000, 4000)));
    expect(view).toEqual({ x: -2300, y: -300, w: 5350 + 2300 + 300, h: 4078 + 300 + 300 });
  });

  test("a piece partly outside is wholly in view", () => {
    const view = fitView(track(straight(3900, 500)));
    expect(view).toEqual({ ...wholeRoom, w: 4250 + 600 });
  });

  test("a room of any shape is framed whole, wherever its corner is", () => {
    const t = { ...track(), room: [...room, { op: "add" as const, x: -1000, y: 500, w: 1000, h: 4000 }] };
    expect(fitView(t)).toEqual({ x: -1300, y: -300, w: 5600, h: 5100 });
  });
});
