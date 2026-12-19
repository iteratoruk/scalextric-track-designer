import { describe, expect, test } from "vitest";
import { DRAG_THRESHOLD_PX, isDrag } from "./drag";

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
