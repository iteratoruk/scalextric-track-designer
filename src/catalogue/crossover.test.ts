import { describe, expect, test } from "vitest";
import { getDef } from ".";

// Sources agree: the official Scalextric Track Designer models, a 2010 designer
// export of a physically built circuit, and that circuit's rigid closure (the
// crossings close within 1 mm with these figures, 7.8 mm out with the old ones).

// Connectors are numbered around the crossing point (the local origin):
// 0 = west, 1 = east (segment A); 2 = north, 3 = south (segment B).
const distanceFromCrossing = (id: string) =>
  getDef(id).connectors.map((c) => Math.hypot(c.pos.x, c.pos.y));

describe("C8210 straight crossover", () => {
  test("each 409 mm segment crosses the other 117 mm from one end and 292 mm from the other", () => {
    const [west, east, north, south] = distanceFromCrossing("c8210-straight-crossover");
    expect(west).toBeCloseTo(117);
    expect(east).toBeCloseTo(292);
    expect(north).toBeCloseTo(117);
    expect(south).toBeCloseTo(292);
  });
});

describe("C8295 elevated crossover", () => {
  test("two 233 mm segments cross at their midpoints", () => {
    for (const d of distanceFromCrossing("c8295-elevated-crossover")) {
      expect(d).toBeCloseTo(233 / 2);
    }
  });
});
