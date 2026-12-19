import { describe, expect, test } from "vitest";
import { panned, pinched } from "./view";

describe("panning", () => {
  const view = { x: -300, y: -300, w: 4600, h: 3600 };

  test.each([0.1, 0.265, 2.6])("at %f px per mm, the track under the cursor stays under it", (pxPerMm) => {
    const moved = panned(view, { x: 80, y: -30 }, pxPerMm);
    // Where the same point of track is drawn, before and after, in screen px.
    const onScreen = (v: typeof view) => ({ x: (1000 - v.x) * pxPerMm, y: (500 - v.y) * pxPerMm });
    expect(onScreen(moved).x - onScreen(view).x).toBeCloseTo(80);
    expect(onScreen(moved).y - onScreen(view).y).toBeCloseTo(-30);
  });

  test("the zoom doesn't change", () => {
    expect(panned(view, { x: 80, y: -30 }, 0.5)).toMatchObject({ w: 4600, h: 3600 });
  });
});

describe("pinching", () => {
  test("two fingers moving together only shift the view", () => {
    const { px, scale } = pinched([{ x: 100, y: 100 }, { x: 200, y: 100 }], [{ x: 130, y: 90 }, { x: 230, y: 90 }]);
    expect(px).toEqual({ x: 30, y: -10 });
    expect(scale).toBe(1);
  });

  test("spreading them to twice as far shows half as much, about the point between", () => {
    const { px, scale, about } = pinched([{ x: 100, y: 100 }, { x: 200, y: 100 }], [{ x: 50, y: 100 }, { x: 250, y: 100 }]);
    expect(px).toEqual({ x: 0, y: 0 });
    expect(scale).toBe(0.5);
    expect(about).toEqual({ x: 150, y: 100 });
  });

  test("fingers that all but touch don't make the view leap", () => {
    const { scale } = pinched([{ x: 100, y: 100 }, { x: 100, y: 100 }], [{ x: 100, y: 100 }, { x: 101, y: 100 }]);
    expect(scale).toBe(1);
  });
});
