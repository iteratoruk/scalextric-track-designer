import { describe, expect, test } from "vitest";
import { pngScale } from "./png-scale";

describe("PNG scale", () => {
  test("2 px per mm for ordinary rooms", () => {
    expect(pngScale(4000, 3000)).toBe(2);
    expect(pngScale(8000, 5000)).toBe(2);
  });

  test.each([[12000, 8000], [30000, 2000], [20000, 20000]])("a %i × %i mm room is scaled to what a browser can draw", (w, h) => {
    const s = pngScale(w, h);
    expect(s).toBeLessThan(2);
    expect(Math.max(w, h) * s).toBeLessThanOrEqual(16000.001);
    expect(w * h * s * s).toBeLessThanOrEqual(160e6 * 1.001);
  });
});
