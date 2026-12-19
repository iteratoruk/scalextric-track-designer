import { describe, expect, test } from "vitest";
import { jointFlex } from "../layout/closure";
import { defaultRoom } from "../layout/room";
import { rotateLayout, ROTATE_STEP_DEG } from "../layout/rotate";
import type { Placed, Track, Vec } from "../types";
import { DRAG_THRESHOLD_PX, isDrag, turnedInHand } from "./drag";

describe("telling a drag from a click", () => {
  const start = { x: 200, y: 100 };

  test("a press that doesn't move is a click", () => {
    expect(isDrag(start, start)).toBe(false);
  });

  test("a pixel or two of jitter is still a click", () => {
    expect(isDrag(start, { x: 201, y: 100 })).toBe(false);
    expect(isDrag(start, { x: 198, y: 102 })).toBe(false);
  });

  test("reaching the threshold in any direction is a drag", () => {
    expect(DRAG_THRESHOLD_PX).toBe(4);
    expect(isDrag(start, { x: 204, y: 100 })).toBe(true);
    expect(isDrag(start, { x: 200, y: 96 })).toBe(true);
    expect(isDrag(start, { x: 203, y: 103 })).toBe(true);
  });
});

test("joined track turned in hand stays joined as the drag goes on", () => {
  const at = (uid: string, x: number, mates: Placed["mates"]): Placed => ({ uid, defId: "c8205-straight", pos: { x, y: 0 }, rotation: 0, mates });
  const pieces = [
    at("a", 0, [null, { uid: "b", connectorIdx: 0 }]),
    at("b", 350, [{ uid: "a", connectorIdx: 1 }, { uid: "c", connectorIdx: 0 }]),
    at("c", 700, [{ uid: "b", connectorIdx: 1 }, null]),
  ];
  const starts = new Map(pieces.map((p) => [p.uid, p.pos]));
  const moved = (from: Map<string, Vec>, by: Vec, as: Placed[]) =>
    as.map((p) => ({ ...p, pos: { x: from.get(p.uid)!.x + by.x, y: from.get(p.uid)!.y + by.y } }));

  const track: Track = { version: 2, name: "", room: defaultRoom(), pieces: moved(starts, { x: 40, y: 30 }, pieces) };
  const turned = rotateLayout(track, "b", ROTATE_STEP_DEG);
  const dragged = moved(turnedInHand(starts, track.pieces, turned.pieces), { x: 90, y: 10 }, turned.pieces);
  expect(Math.max(...jointFlex({ ...track, pieces: dragged }).map((j) => j.mm))).toBeLessThan(1e-9);
  // And it has followed the pointer from where it was turned.
  dragged.forEach((p, i) => {
    expect(p.pos.x - turned.pieces[i]!.pos.x).toBeCloseTo(50);
    expect(p.pos.y - turned.pieces[i]!.pos.y).toBeCloseTo(-20);
  });
});
