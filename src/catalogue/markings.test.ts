import { describe, expect, test } from "vitest";
import type { Vec } from "../types";
import drawingCss from "../drawing.css?raw";
import { catalogue, getDef } from ".";
import { collectDrawings, corners, drawn } from "./fixtures";
import { area } from "./shape";

collectDrawings();

const track = catalogue.filter((d) => d.connectors.length > 0);

describe("every track piece", () => {
  test.each(track.map((d) => d.id))("%s: each slot runs along a rail", (id) => {
    const runs = (cls: string) => drawn(getDef(id), cls).map((el) => el.attrs.d).sort();
    expect(runs("slot").length).toBeGreaterThan(0);
    expect(runs("rail")).toEqual(runs("slot"));
  });

  test.each(track.map((d) => d.id))("%s: a seam marks every end", (id) => {
    const def = getDef(id);
    const seams = drawn(def, "seam").map(corners);
    for (const { pos } of def.connectors) {
      // Between its ends, rather than at its middle, as C7017 joins on its edge.
      const onSeam = seams.some(([a, b]) => {
        const along = Math.hypot(pos.x - a!.x, pos.y - a!.y) + Math.hypot(pos.x - b!.x, pos.y - b!.y);
        return Math.abs(along - Math.hypot(a!.x - b!.x, a!.y - b!.y)) < 0.01;
      });
      expect(onSeam).toBe(true);
    }
  });
});

test("everything drawn has a style, shared by the screen and the PNG", () => {
  const classes = new Set(catalogue.flatMap((d) => drawn(d).map((el) => el.attrs.class)));
  for (const cls of classes) expect(drawingCss).toContain(`.${cls} `);
});

// The hatching is yellow on black, filling the floor between the lane that
// swerves and the track's near edge. Read from photographs of real pairs.
describe("C8246 chicanes", () => {
  const hatching = (id: string) => ({
    ground: corners(drawn(getDef(id), "hatch-ground")[0]!),
    stripes: drawn(getDef(id), "hatch").map(corners),
  });
  const widthAt = (ground: Vec[], x: number) => 78 - Math.min(...ground.filter((p) => Math.abs(p.x - x) < 0.01).map((p) => p.y));

  test.each([["c8246-sideswipe-narrowing", 0, 350], ["c8246-sideswipe-expanding", 350, 0]])(
    "%s: hatched beside the swerving lane, wider where the lanes close up",
    (id, wideEnd, narrowEnd) => {
      const { ground } = hatching(id);
      const atWide = widthAt(ground, wideEnd);
      const atNarrow = widthAt(ground, narrowEnd);
      expect(atNarrow - atWide).toBeCloseTo(39 - 7.5);
      expect(atWide).toBeGreaterThan(25); // clear of the rail, out to the edge
      expect(atWide).toBeLessThan(39);
    },
  );

  test.each(["c8246-sideswipe-narrowing", "c8246-sideswipe-expanding"])("%s: yellow covers about half of it", (id) => {
    const { ground, stripes } = hatching(id);
    const share = stripes.reduce((sum, s) => sum + area(s), 0) / area(ground);
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
    for (const p of stripes.flat()) {
      expect(p.y).toBeLessThanOrEqual(78.01);
      expect(p.x).toBeGreaterThanOrEqual(-0.01);
      expect(p.x).toBeLessThanOrEqual(350.01);
    }
  });

  test("the stripes lean the same way on both, though the pair is handed", () => {
    for (const id of ["c8246-sideswipe-narrowing", "c8246-sideswipe-expanding"]) {
      for (const stripe of hatching(id).stripes) {
        // Constant x + y along a stripe: up to the right, as y points down.
        const across = stripe.map((p) => p.x + p.y);
        expect(Math.max(...across) - Math.min(...across)).toBeLessThanOrEqual(16.01);
      }
    }
  });
});

test("only the chicanes, the crossroads and the leap ramp are hatched", () => {
  const hatched = catalogue.filter((d) => drawn(d, "hatch").length > 0).map((d) => d.id);
  expect(hatched.sort()).toEqual(["c8210-straight-crossover", "c8211-leap-ramp", "c8246-sideswipe-expanding", "c8246-sideswipe-narrowing"]);
});

test("the C8210's hatching fills the square where its tracks cross, and no more", () => {
  const def = getDef("c8210-straight-crossover");
  expect(area(corners(drawn(def, "hatch-ground")[0]!))).toBeCloseTo(156 * 156);
  for (const p of drawn(def, "hatch").flatMap(corners)) {
    expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThanOrEqual(78);
  }
  // Slots are drawn over it, so they still show.
  const order = drawn(def).map((el) => el.attrs.class);
  expect(order.lastIndexOf("hatch")).toBeLessThan(order.indexOf("rail"));
});

test("the C8295's bridge stands on a post at each corner of the crossing, inside its footprint", () => {
  const posts = drawn(getDef("c8295-elevated-crossover"), "post");
  expect(posts.map(({ attrs }) => `${Math.sign(+attrs.cx!)},${Math.sign(+attrs.cy!)}`).sort()).toEqual(["-1,-1", "-1,1", "1,-1", "1,1"]);
  for (const { attrs } of posts) {
    expect(Math.abs(+attrs.cx!) - +attrs.r!).toBeGreaterThanOrEqual(78); // clear of the track
    expect(Math.abs(+attrs.cx!) + +attrs.r!).toBeLessThanOrEqual(233 / 2 + 1);
  }
});
