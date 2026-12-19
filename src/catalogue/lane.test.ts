import { describe, expect, test } from "vitest";
import { endOn, laneEnd } from "../layout/ends";
import { catalogue, getDef } from ".";
import { collectDrawings, drawn } from "./fixtures";
import { HAIRPIN_INNER_SLOT, SLOT_OFFSET } from "./track";

collectDrawings();
const track = catalogue.filter((d) => d.connectors.length > 0);
const lengths = (id: string) => getDef(id).lanes!.map((l) => l.length);

describe("lanes", () => {
  test.each(track.map((d) => d.id))("%s: each starts and finishes where its ends say", (id) => {
    const def = getDef(id);
    // A hairpin's inner slot is nearer the middle than its half of the track.
    const within = /c8201|c8246/.test(id) ? SLOT_OFFSET - HAIRPIN_INNER_SLOT + 0.01 : 0.01;
    for (const { path, ends } of def.lanes!) {
      const n = path.match(/-?\d+(\.\d+)?(e-?\d+)?/g)!.map(Number);
      [n.slice(0, 2), n.slice(-2)].forEach(([x, y], i) => {
        const { pos } = endOn(id, laneEnd(id, ends[i]!));
        expect(Math.hypot(pos.x - x!, pos.y - y!)).toBeLessThan(within);
      });
    }
  });

  test.each(track.map((d) => d.id))("%s: one lane leaves each half of an end, except into the pits", (id) => {
    const def = getDef(id);
    const used = def.lanes!.flatMap((l) => l.ends.map((e) => laneEnd(id, e)));
    expect(new Set(used).size).toBe(used.length);
    const halves = def.connectors.reduce((sum, c) => sum + (c.singleLane ? 1 : 2), 0);
    expect(used.length).toBe(/pit/.test(id) ? halves - 1 : halves);
  });

  test("are drawn where they are measured", () => {
    for (const def of track.filter((d) => d.id !== "c8211-leap-ramp")) { // which has a gap in it
      const slots = drawn(def, "slot").map((s) => s.attrs.d);
      for (const { path } of def.lanes!) expect(slots).toContain(path);
    }
  });

  test("are as long as their slots", () => {
    expect(lengths("c8205-straight")).toEqual([350, 350]);
    expect(lengths("c8206-r2-curve")).toEqual([(331 * Math.PI) / 4, (253 * Math.PI) / 4]);
    expect(lengths("c7017-r3-single-lane")[0]).toBeCloseTo((409 * Math.PI) / 8);
    expect(lengths("c8210-straight-crossover")).toEqual([409, 409, 409, 409]);
    expect(lengths("c7015-pit-entry-right")).toEqual([525]);
    const [straight, swerving] = lengths("c8246-sideswipe-narrowing");
    expect(straight).toBe(350);
    expect(swerving).toBeGreaterThan(351);
    expect(swerving).toBeLessThan(353);
    const [a, b] = lengths("c8193-racing-curve"); // one is the other driven backwards
    expect(a).toBeCloseTo(b!, 6);
  });
});
