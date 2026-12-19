import { describe, expect, test } from "vitest";
import { getDef } from ".";

// Sport track is a concentric system: each radius's outer edge is the next
// radius's inner edge, so the radial pitch equals the track width. The Scalextric
// track-sections sheet gives the outer radii (214 / 370 / 526 / 682 mm), and the
// official Scalextric Track Designer (v1.1.2) models the track 156 mm wide.
const TRACK_WIDTH = 156;

const OUTER_EDGE = { R1: 214, R2: 370, R3: 526, R4: 682 };
const centreLine = (outer: number) => outer - TRACK_WIDTH / 2;

describe("Sport track width", () => {
  test.each([
    "c8205-straight",
    "c8505-extra-long-straight",
    "c8222-half-straight",
    "c8200-quarter-straight",
    "c8236-short-straight",
    "c8246-sideswipe-narrowing",
    "c8246-sideswipe-expanding",
  ])("%s is 156 mm wide", (id) => {
    const def = getDef(id);
    expect(def.bbox.h).toBe(TRACK_WIDTH);
    expect(def.bbox.y).toBe(-TRACK_WIDTH / 2);
  });

  test.each([
    "c8202-r1-curve",
    "c8206-r2-curve",
    "c8204-r3-curve",
    "c8235-r4-curve",
    "c8193-racing-curve",
  ])("%s starts with a 156 mm wide end", (id) => {
    expect(getDef(id).bbox.y).toBe(-TRACK_WIDTH / 2);
  });
});

describe("Sport curve radii", () => {
  test.each([
    ["c8202-r1-curve", OUTER_EDGE.R1],
    ["c8278-r1-half-curve", OUTER_EDGE.R1],
    ["c8201-r1-hairpin", OUTER_EDGE.R1],
    ["c8206-r2-curve", OUTER_EDGE.R2],
    ["c8234-r2-half-curve", OUTER_EDGE.R2],
    ["c8193-racing-curve", OUTER_EDGE.R2],
    ["c8204-r3-curve", OUTER_EDGE.R3],
    ["c8235-r4-curve", OUTER_EDGE.R4],
  ])("%s runs on the centre line of a bend with outer edge %i mm", (id, outer) => {
    expect(getDef(id).arc?.centreRadius).toBe(centreLine(outer));
  });

  test("the R1 hairpin's outer edge reaches 214 mm across its 90° sweep", () => {
    const def = getDef("c8201-r1-hairpin");
    expect(def.bbox.w).toBeCloseTo(OUTER_EDGE.R1);
  });

  test.each([
    ["c8240-r1-outer-border", OUTER_EDGE.R1],
    ["c8228-r2-outer-border", OUTER_EDGE.R2],
    ["c8239-r2-outer-border-half", OUTER_EDGE.R2],
    ["c8224-r3-outer-border", OUTER_EDGE.R3],
    ["c8238-r4-outer-border", OUTER_EDGE.R4],
    ["c8279-r1-inner-border", OUTER_EDGE.R1],
    ["c8280-r2-inner-border", OUTER_EDGE.R2],
    ["c8225-r2-inner-border", OUTER_EDGE.R2],
    ["c8281-r3-inner-border", OUTER_EDGE.R3],
    ["c8282-r4-inner-border", OUTER_EDGE.R4],
  ])("%s shares the centre line of its host bend (outer edge %i mm)", (id, outer) => {
    expect(getDef(id).arc?.centreRadius).toBe(centreLine(outer));
  });

  test("an outer border's track side lands on its host's outer edge", () => {
    // Built in the host's frame (centre of curvature at (0, R)). The band's far
    // edge Rout gives bbox.y = R − Rout, and its track-side edge Rin gives
    // bbox.h = Rout − Rin·cos(sweep), so Rin follows without assuming a band width.
    const def = getDef("c8240-r1-outer-border");
    const R = centreLine(OUTER_EDGE.R1);
    const rOut = R - def.bbox.y;
    const rIn = (rOut - def.bbox.h) / Math.cos(Math.PI / 4);
    expect(rIn).toBeCloseTo(OUTER_EDGE.R1);
  });

  test("an inner border's track side lands on its host's inner edge", () => {
    // Inner edge of an R2 bend = R1's outer edge = 214 mm, at y = R − 214.
    const def = getDef("c8280-r2-inner-border");
    const R = centreLine(OUTER_EDGE.R2);
    expect(def.bbox.y).toBeCloseTo(R - OUTER_EDGE.R1);
  });
});
