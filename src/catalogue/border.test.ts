import { describe, expect, test } from "vitest";
import { catalogue, getDef } from ".";
import { BORDER_PROFILE, LEAD_NARROW_WIDTH, R1_HUB_RADIUS } from "./border";
import { collectDrawings, drawn } from "./fixtures";

collectDrawings();

// Scalextric's own to-scale product diagrams and the official Track Designer
// models agree: every Sport border is 64 mm across, a 12–13 mm red/white rumble
// against the track, sand, then a ~10 mm barrier at the far edge — inner
// borders included ("kerb & barrier" on the track-sections sheet).

const R = { R1: 136, R2: 292, R3: 448, R4: 604 };
const HALF_TRACK = 78;

describe("Sport border cross-section", () => {
  test("64 mm across: 13 mm rumble at the track edge, sand, 10 mm barrier at the far edge", () => {
    expect(BORDER_PROFILE).toEqual({ width: 64, rumble: 13, barrier: 10 });
  });

  test.each([
    ["c8240-r1-outer-border", R.R1, 45],
    ["c8228-r2-outer-border", R.R2, 45],
    ["c8239-r2-outer-border-half", R.R2, 22.5],
    ["c8224-r3-outer-border", R.R3, 22.5],
    ["c8238-r4-outer-border", R.R4, 22.5],
  ])("%s reaches 64 mm beyond its host's outer edge", (id, centre) => {
    const def = getDef(id);
    // Built in the host's frame, centre of curvature at (0, R): bbox.y = R − far edge.
    expect(centre - def.bbox.y).toBeCloseTo(centre + HALF_TRACK + 64);
  });

  test.each([
    ["c8280-r2-inner-border", R.R2, 22.5],
    ["c8225-r2-inner-border", R.R2, 45],
    ["c8281-r3-inner-border", R.R3, 22.5],
    ["c8282-r4-inner-border", R.R4, 22.5],
  ])("%s reaches 64 mm inside its host's inner edge", (id, centre, sweep) => {
    const def = getDef(id);
    // The band's inner (far) radius r gives its lowest point at y = R − r·cos(sweep).
    const far = (centre - (def.bbox.y + def.bbox.h)) / Math.cos((sweep * Math.PI) / 180);
    expect(far).toBeCloseTo(centre - HALF_TRACK - 64);
  });

  test("C8279 fills the R1 hub with sand, from the track's inner edge to 5 mm from the centre", () => {
    expect(R1_HUB_RADIUS).toBe(5);
    const def = getDef("c8279-r1-inner-border");
    expect(def.arc).toEqual({ centreRadius: R.R1, angleDeg: 45 });
    expect(R.R1 - def.bbox.y).toBeCloseTo(58); // track side: the R1 inner edge
    const far = (R.R1 - (def.bbox.y + def.bbox.h)) / Math.cos(Math.PI / 4);
    expect(far).toBeCloseTo(5);
  });

  test("C8223 runs 175 mm along a straight and 64 mm out from it", () => {
    const def = getDef("c8223-half-straight-border");
    expect(def.bbox).toEqual({ x: 0, y: -HALF_TRACK - 64, w: 175, h: 64 });
  });

  test.each(["c8233-lead-in-border", "c8233-lead-out-border"])(
    "%s tapers from the full 64 mm down to rumble and barrier alone, 27 mm",
    (id) => {
      expect(LEAD_NARROW_WIDTH).toBe(27);
      const def = getDef(id);
      expect(def.bbox).toEqual({ x: 0, y: -HALF_TRACK - 64, w: 350, h: 64 });
    },
  );
});

describe("rumble stripes", () => {
  // The diagrams show 14 along the 175 mm border and 28 along the 350 mm ones.
  const STRIPE = 12.5;
  const stripes = (id: string) => drawn(getDef(id)).map((el) => el.attrs.class!).filter((c) => c.startsWith("kerb-rumble"));

  test("12.5 mm long on the straight borders", () => {
    expect(stripes("c8223-half-straight-border")).toHaveLength(175 / STRIPE);
    expect(stripes("c8233-lead-in-border")).toHaveLength(350 / STRIPE);
  });

  const curved = catalogue.filter((d) => d.arc && d.borderFor && d.id !== "c8279-r1-inner-border");
  test.each(curved.map((d) => d.id))("%s: the same size, whatever the radius", (id) => {
    const { centreRadius, angleDeg } = getDef(id).arc!;
    const middle = centreRadius + (id.includes("inner") ? -1 : 1) * (HALF_TRACK + BORDER_PROFILE.rumble / 2);
    const length = (middle * angleDeg * Math.PI) / 180 / stripes(id).length;
    expect(Math.abs(length - STRIPE)).toBeLessThan(STRIPE * 0.1);
  });

  test("every border starts red and ends white, so two in a row keep alternating", () => {
    for (const { id } of catalogue.filter((d) => d.borderFor && d.id !== "c8279-r1-inner-border")) {
      expect(stripes(id)[0]).toBe("kerb-rumble-red");
      expect(stripes(id).at(-1)).toBe("kerb-rumble-white");
    }
  });
});
