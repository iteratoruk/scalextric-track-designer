import { describe, expect, test } from "vitest";
import { ROTATE_STEP_DEG } from "../layout/rotate";
import { catalogue } from ".";

// Every Sport curve turns through a multiple of 22.5°, so a layout only ever
// faces in those directions, and one rotation step can reach them all. This
// holds for the ideal pieces; joint flex in a closed circuit tilts placed
// pieces slightly off it, so placements are never rounded to it.
describe("the 22.5° lattice", () => {
  test("a rotation step is 22.5°", () => {
    expect(ROTATE_STEP_DEG).toBe(22.5);
  });

  test.each(catalogue.filter((d) => d.connectors.length > 0).map((d) => [d.id, d] as const))(
    "every end of %s faces a multiple of 22.5°",
    (_, def) => {
      for (const c of def.connectors) {
        const steps = c.angle / ROTATE_STEP_DEG;
        expect(steps).toBeCloseTo(Math.round(steps), 9);
      }
    },
  );
});
