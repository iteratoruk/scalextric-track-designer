import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { worldConnector } from "../canvas/snap";
import type { PieceDef, Placed, Vec } from "../types";
import { catalogue, getDef } from ".";

// Slots are only drawn, not modelled, so these tests read them off the drawing.
// `render()` needs just enough of a DOM to collect tags and attributes.
type Drawn = { tag: string; attrs: Record<string, string> };
const original = globalThis.document;
beforeAll(() => {
  globalThis.document = {
    createElementNS: (_: string, tag: string) => {
      const attrs: Record<string, string> = {};
      return { tag, attrs, setAttribute: (k: string, v: string) => void (attrs[k] = v) };
    },
  } as unknown as Document;
});
afterAll(() => {
  globalThis.document = original;
});

/** Both ends of every slot drawn on a piece, in its own frame. */
function slotEnds(def: PieceDef): Vec[] {
  const drawn = def.render() as unknown as Drawn[];
  return drawn.filter((el) => el.attrs.class === "slot").flatMap(({ tag, attrs }) => {
    const n = tag === "line"
      ? [attrs.x1, attrs.y1, attrs.x2, attrs.y2].map(Number)
      : attrs.d!.match(/-?\d+(\.\d+)?(e-?\d+)?/g)!.map(Number);
    return [{ x: n[0]!, y: n[1]! }, { x: n[n.length - 2]!, y: n[n.length - 1]! }];
  });
}

/** How far each slot leaves one end of a piece to the right of its centre line,
 *  looking out of that end. */
function slotsAt(def: PieceDef, idx: number): number[] {
  const c = def.connectors[idx]!;
  const a = (c.angle * Math.PI) / 180;
  return slotEnds(def)
    .map((p) => ({ x: p.x - c.pos.x, y: p.y - c.pos.y }))
    .filter((d) => Math.abs(d.x * Math.cos(a) + d.y * Math.sin(a)) < 0.01) // on the end face
    .map((d) => -d.x * Math.sin(a) + d.y * Math.cos(a))
    .filter((side) => Math.abs(side) < 78)
    .sort((p, q) => p - q);
}

function expectSlots(id: string, idx: number, want: number[]) {
  const got = slotsAt(getDef(id), idx);
  expect(got).toHaveLength(want.length);
  got.forEach((v, n) => expect(v).toBeCloseTo(want[n]!, 2));
}

// Offsets measured from the official Track Designer models.
const SPECIAL = ["c8201-r1-hairpin", "c8246-sideswipe-narrowing", "c8246-sideswipe-expanding", "c7017-r3-single-lane"];

describe("where the slots run", () => {
  const ordinary = catalogue.filter((d) => d.connectors.length > 0 && !SPECIAL.includes(d.id));
  test.each(ordinary.map((d) => d.id))("%s: 39 mm either side of centre at every end", (id) => {
    getDef(id).connectors.forEach((_, idx) => expectSlots(id, idx, [-39, 39]));
  });

  test("the R1 hairpin: both slots towards the outside, 39 mm out and 7.5 mm in", () => {
    expectSlots("c8201-r1-hairpin", 0, [-7.5, 39]); // looking back out of the start, outside is right
    expectSlots("c8201-r1-hairpin", 1, [-39, 7.5]);
  });

  test("chicanes: the outer slot runs straight and the other closes up to it", () => {
    expectSlots("c8246-sideswipe-narrowing", 0, [-39, 39]);
    expectSlots("c8246-sideswipe-narrowing", 1, [-39, 7.5]);
    expectSlots("c8246-sideswipe-expanding", 0, [-7.5, 39]);
    expectSlots("c8246-sideswipe-expanding", 1, [-39, 39]);
  });

  test("C7017 carries on the inner slot of an R3 bend", () => {
    expectSlots("c7017-r3-single-lane", 0, [-39]);
    expectSlots("c7017-r3-single-lane", 1, [39]);
  });
});

describe("slots line up across a joint", () => {
  /** Two ends meet facing opposite ways, so left on one is right on the other. */
  const meets = (a: string, i: number, b: string, j: number) => {
    const right = slotsAt(getDef(a), i);
    const left = slotsAt(getDef(b), j).map((v) => -v).sort((p, q) => p - q);
    return right.length === left.length && right.every((v, n) => Math.abs(v - left[n]!) < 0.01);
  };
  const HAIRPIN = "c8201-r1-hairpin";

  test("into and out of a hairpin: narrowing at its start, expanding at its end", () => {
    expect(meets("c8246-sideswipe-narrowing", 1, HAIRPIN, 0)).toBe(true);
    expect(meets(HAIRPIN, 1, HAIRPIN, 0)).toBe(true);
    expect(meets(HAIRPIN, 1, "c8246-sideswipe-expanding", 0)).toBe(true);
  });

  test("the two chicanes are a handed pair, so swapping them doesn't line up", () => {
    expect(meets("c8246-sideswipe-expanding", 0, HAIRPIN, 0)).toBe(false);
    expect(meets("c8246-sideswipe-narrowing", 1, HAIRPIN, 1)).toBe(false);
  });

  test("the wide end of a chicane meets ordinary track", () => {
    expect(meets("c8205-straight", 1, "c8246-sideswipe-narrowing", 0)).toBe(true);
    expect(meets("c8246-sideswipe-expanding", 1, "c8206-r2-curve", 0)).toBe(true);
  });
});

describe("C7017 R3 single-lane inner curve", () => {
  const id = "c7017-r3-single-lane";
  const at = (defId: string): Placed => ({ uid: defId, defId, pos: { x: 100, y: 200 }, rotation: 45, mates: [null, null] });

  test("turns 22.5° on the R3 centre line, so it replaces a C8204 exactly", () => {
    for (const idx of [0, 1]) {
      const single = worldConnector(at(id), idx);
      const full = worldConnector(at("c8204-r3-curve"), idx);
      expect(single.pos.x).toBeCloseTo(full.pos.x);
      expect(single.pos.y).toBeCloseTo(full.pos.y);
      expect(single.angle).toBeCloseTo(full.angle);
    }
  });

  test("covers the inner half of the bend, from 370 to 448 mm: 78 mm wide", () => {
    const { bbox } = getDef(id);
    const cos = Math.cos(Math.PI / 8);
    expect(448 - bbox.y).toBeCloseTo(448); // outer edge, at its start
    expect((448 - (bbox.y + bbox.h)) / cos).toBeCloseTo(370); // inner edge, at its end
    expect(bbox.w).toBeCloseTo(448 * Math.sin(Math.PI / 8));
  });
});
