import { describe, expect, test } from "vitest";
import { rulerScale } from "./ruler";

const majors = (from: number, to: number, pxPerMm: number) =>
  rulerScale(from, to, pxPerMm).ticks.filter((t) => t.label !== null);

describe("ruler scale", () => {
  test("with the whole room in view: every 500 mm, labelled in metres", () => {
    const { unit } = rulerScale(-300, 2100, 0.265);
    expect(unit).toBe("m");
    expect(majors(-300, 2100, 0.265).map((t) => [t.at, t.label])).toEqual([
      [0, "0"], [500, "0.5"], [1000, "1"], [1500, "1.5"], [2000, "2"],
    ]);
  });

  test("zoomed in: every 100 mm, labelled in centimetres", () => {
    const { unit } = rulerScale(180, 420, 1);
    expect(unit).toBe("cm");
    expect(majors(180, 420, 1).map((t) => [t.at, t.label])).toEqual([[200, "20"], [300, "30"], [400, "40"]]);
  });

  test("ten minor ticks to each labelled one", () => {
    const { ticks } = rulerScale(0, 500, 0.265);
    expect(ticks.map((t) => t.at)).toEqual([0, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500]);
    expect(ticks.filter((t) => t.label !== null)).toHaveLength(2);
  });

  test.each([0.02, 0.1, 0.265, 0.7, 1.1, 2.6, 8, 40])("at %f px per mm, ticks are neither crowded nor sparse", (pxPerMm) => {
    const span = 1500 / pxPerMm; // a wide window
    const { ticks } = rulerScale(-span / 3, span, pxPerMm);
    const gaps = (at: number[]) => at.slice(1).map((v, n) => (v - at[n]!) * pxPerMm);
    const minor = gaps(ticks.map((t) => t.at));
    const major = gaps(ticks.filter((t) => t.label !== null).map((t) => t.at));
    expect(Math.min(...minor)).toBeGreaterThanOrEqual(7 - 1e-6);
    expect(Math.min(...major)).toBeGreaterThanOrEqual(70 - 1e-6);
    expect(Math.max(...major)).toBeLessThanOrEqual(175 + 1e-6);
  });

  test("the room's corner is always a labelled zero, with negatives outside it", () => {
    const labels = majors(-600, 600, 0.265).map((t) => t.label);
    expect(labels).toEqual(["-0.5", "0", "0.5"]);
  });

  test("labels have no rounding noise", () => {
    for (const t of majors(0, 60, 25)) expect(t.label).toMatch(/^\d+(\.\d{1,2})?$/);
  });
});
