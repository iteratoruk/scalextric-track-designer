import { describe, expect, test } from "vitest";
import { onScreen } from "./overlay";

/** Where a point drawn at `px` inside the group lands, in screen pixels from
 *  the canvas origin, once the canvas itself is scaled by `pxPerMm`. */
function screenPoint(transform: string, px: { x: number; y: number }, pxPerMm: number) {
  const [, tx, ty, k] = transform.match(/^translate\((\S+) (\S+)\) scale\((\S+)\)$/)!.map(Number);
  return { x: (tx! + k! * px.x) * pxPerMm, y: (ty! + k! * px.y) * pxPerMm };
}

describe("drawing controls at a constant size on screen", () => {
  const anchor = { x: 1500, y: 800 }; // mm of track

  test.each([0.1, 0.265, 1, 4.6])("at %f px per mm, 14 px is 14 px, measured from the anchor", (zoom) => {
    const t = onScreen(anchor, zoom);
    const centre = screenPoint(t, { x: 0, y: 0 }, zoom);
    const edge = screenPoint(t, { x: 14, y: -26 }, zoom);
    expect(centre.x).toBeCloseTo(anchor.x * zoom);
    expect(centre.y).toBeCloseTo(anchor.y * zoom);
    expect(edge.x - centre.x).toBeCloseTo(14);
    expect(edge.y - centre.y).toBeCloseTo(-26);
  });
});
