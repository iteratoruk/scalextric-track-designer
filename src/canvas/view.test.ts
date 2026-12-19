import { describe, expect, test } from "vitest";
import { panned } from "./view";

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
