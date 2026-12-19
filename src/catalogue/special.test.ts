import { describe, expect, test } from "vitest";
import { misfits } from "../layout/fit";
import type { Track } from "../types";
import { getDef } from ".";
import { collectDrawings, corners, drawn } from "./fixtures";
import { area } from "./shape";

collectDrawings();

test.each([
  ["c7018-start-grid", 175],
  ["c8545-powerbase", 175],
  ["c8211-leap-ramp", 350],
  ["c7036-straight-lane-change", 525],
])("%s is a straight %i mm long", (id, length) => {
  expect(getDef(id).connectors).toEqual([
    { pos: { x: 0, y: 0 }, angle: 180 },
    { pos: { x: length, y: 0 }, angle: 0 },
  ]);
});

test("the start grid has a box on each lane, staggered", () => {
  const boxes = drawn(getDef("c7018-start-grid"), "mark").map(corners);
  expect(boxes.map((b) => Math.max(...b.map((p) => p.x)))).toEqual([87, 160]);
  expect(boxes.map((b) => Math.sign(b[0]!.y + b[2]!.y))).toEqual([-1, 1]);
});

test("the lane change runs both lanes straight through, and crosses each to the other", () => {
  const slots = drawn(getDef("c7036-straight-lane-change"), "slot").map(corners);
  const ends = slots.map((s) => [s[0]!, s.at(-1)!].map((p) => `${p.x},${p.y}`).join(" to "));
  expect(ends).toEqual(["0,-39 to 525,-39", "0,39 to 525,39", "175,39 to 525,-39", "175,-39 to 525,39"]);
});

describe("the powerbase's sockets", () => {
  const room = (y: number): Track => ({
    version: 2,
    name: "test",
    room: [{ op: "add", x: 0, y: 0, w: 2000, h: 1000 }],
    pieces: [{ uid: "pb", defId: "c8545-powerbase", pos: { x: 500, y }, rotation: 0, mates: [null, null] }],
  });

  test("need room beside the track", () => {
    expect(misfits(room(1000 - 78 - 45))).toEqual([]);
    expect(misfits(room(1000 - 78 - 20))).toHaveLength(1);
    expect(misfits(room(80))).toEqual([]); // the other side can go against a wall
  });

  test("keep borders off that side, but not the other", () => {
    expect(getDef("c8545-powerbase").edges).toEqual([{ from: { x: 0, y: 0 }, angle: 0, length: 175 }]);
  });
});

describe("the leap ramp", () => {
  const def = getDef("c8211-leap-ramp");

  test("leaves the gap open between its ramps", () => {
    const xs = def.outline.map((shape) => [Math.min(...shape.map((p) => p.x)), Math.max(...shape.map((p) => p.x))]);
    expect(xs).toEqual([[0, 173], [226, 350]]);
    for (const p of drawn(def, "hatch").flatMap(corners)) expect(p.x <= 173.01 || p.x >= 225.99).toBe(true);
  });

  test("is about half yellow, in chevrons that point the way cars go", () => {
    const stripes = drawn(def, "hatch").map(corners);
    const ground = drawn(def, "hatch-ground").map(corners).reduce((sum, s) => sum + area(s), 0);
    const share = stripes.reduce((sum, s) => sum + area(s), 0) / ground;
    expect(share).toBeGreaterThan(0.43);
    expect(share).toBeLessThan(0.57);
    for (const s of stripes) {
      const along = s.map((p) => p.x + Math.abs(p.y)); // constant along a stripe: furthest on in the middle
      expect(Math.max(...along) - Math.min(...along)).toBeLessThanOrEqual(17.1);
    }
  });
});

describe("discontinued Digital curves", () => {
  // Distance from the centre of the bend where the way across starts and ends, as
  // a car meets them: a left-hand bend is entered at connector 1.
  test.each([
    ["c7007-lane-change-curve", 1, 331, 253],
    ["c7008-lane-change-curve", 0, 331, 253],
    ["c7009-lane-change-curve", 1, 253, 331],
    ["c7010-lane-change-curve", 0, 253, 331],
  ])("%s, entered at end %i, leads from %i to %i mm out", (id, entry, from, to) => {
    const def = getDef(id);
    const out = (p: { x: number; y: number }) => Math.round(Math.hypot(p.x, p.y - 292));
    const way = corners(drawn(def, "slot")[2]!);
    const radii = [out(way[0]!), out(way.at(-1)!)];
    expect(entry === 0 ? radii : radii.reverse()).toEqual([from, to]);
    // The sensor is by that end, on the lane a car leaves.
    const { attrs } = drawn(def, "sensor")[0]!;
    const at = { x: +attrs.cx!, y: +attrs.cy! };
    expect(out(at)).toBe(from);
    const end = def.connectors[entry]!.pos;
    expect(Math.hypot(at.x - end.x, at.y - end.y)).toBeLessThan(60);
  });

  test.each(["c7007", "c7008", "c7009", "c7010"])("%s replaces two C8206s exactly", (code) => {
    const def = getDef(`${code}-lane-change-curve`);
    expect(def.arc).toEqual({ centreRadius: 292, angleDeg: 90 });
    expect(def.connectors).toEqual(getDef("c8193-racing-curve").connectors);
  });
});
