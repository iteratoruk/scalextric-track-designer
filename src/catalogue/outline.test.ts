import { describe, expect, test } from "vitest";
import { catalogue } from ".";
import { area } from "./shape";

describe("every piece's outline", () => {
  test.each(catalogue.map((d) => [d.id, d] as const))("%s fills its bounding box", (_, { outline, bbox }) => {
    const xs = outline.flat().map((p) => p.x);
    const ys = outline.flat().map((p) => p.y);
    // The bridge's posts stand half a millimetre proud of its ends.
    const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(0.5);
    near(Math.min(...xs), bbox.x);
    near(Math.min(...ys), bbox.y);
    near(Math.max(...xs), bbox.x + bbox.w);
    near(Math.max(...ys), bbox.y + bbox.h);
  });

  test("bends have their true area, not their box's", () => {
    const { outline } = catalogue.find((d) => d.id === "c8206-r2-curve")!;
    expect(area(outline[0]!) / ((Math.PI / 8) * (370 ** 2 - 214 ** 2))).toBeCloseTo(1, 3);
  });
});
