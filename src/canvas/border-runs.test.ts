import { describe, expect, test } from "vitest";
import { catalogue, getDef } from "../catalogue";
import { closeLoops } from "../layout/closure";
import { circuit01 } from "../layout/fixtures/rebuild";
import type { Placed, Vec } from "../types";
import { findBorderSnap, rotate, worldConnector } from "./snap";

const HALF = "c8223-half-straight-border";
const LEAD = "c8233-lead-in-border";

/** Pieces joined end to end from the origin, heading east. A "~" lays a piece the
 *  other way round, and `tilt` bends every joint, as sharing out a misfit does. */
function lay(defIds: string[], tilt = 0): Placed[] {
  const out: Placed[] = [];
  let at = { pos: { x: 0, y: 0 }, angle: 0 };
  defIds.forEach((id, n) => {
    const defId = id.replace("~", "");
    const [into, outOf] = id.startsWith("~") ? [1, 0] : [0, 1];
    const c = getDef(defId).connectors[into]!;
    const rotation = (at.angle + 180 - c.angle + (n > 0 ? tilt : 0) + 720) % 360;
    const r = rotate(c.pos, rotation);
    out.push({ uid: `p${n}`, defId, pos: { x: at.pos.x - r.x, y: at.pos.y - r.y }, rotation, mates: [] });
    at = worldConnector(out[n]!, outOf);
  });
  return out;
}

const drop = (defId: string, pos: Vec, rotation: number, track: Placed[], radius = 20) =>
  findBorderSnap({ uid: "b", defId, pos, rotation, mates: [] }, track, radius);

const [SHORT, QUARTER, HALF_STRAIGHT, STRAIGHT] = [
  "c8236-short-straight", "c8200-quarter-straight", "c8222-half-straight", "c8205-straight",
];

describe("borders along straights made of several pieces", () => {
  test.each([
    [HALF, [QUARTER, QUARTER]], // 174 mm, sold as the same length as a half straight
    [HALF, [SHORT, SHORT, SHORT]],
    [LEAD, [HALF_STRAIGHT, HALF_STRAIGHT]],
    [LEAD, [HALF_STRAIGHT, QUARTER, QUARTER]],
    [LEAD, [QUARTER, SHORT, HALF_STRAIGHT, SHORT]],
  ])("%s fits along both edges of %j, starting from either end", (border, defIds) => {
    const track = lay(defIds);
    const { length } = getDef(border).straight!;
    const end = worldConnector(track.at(-1)!, 1).pos.x;
    for (const [x, rotation] of [[0, 0], [end - length, 0], [length, 180], [end, 180]] as const) {
      const snap = drop(border, { x, y: 4 }, rotation, track)!;
      expect(Math.abs(snap.pos.x - x)).toBeLessThanOrEqual(1);
      expect(snap.pos.y).toBeCloseTo(0);
      expect(snap.rotation).toBe(rotation);
    }
  });

  // Lined up with the far end of the run, a border starts part-way along the
  // first piece, so it only belongs to that piece if the run is unbroken.
  test("a straight laid the other way round is part of the run", () => {
    const track = lay([HALF_STRAIGHT, `~${HALF_STRAIGHT}`, SHORT]);
    expect(drop(LEAD, { x: 78, y: 0 }, 0, track)?.hostUid).toBe("p0");
  });

  test.each([-0.4, 0.4])("joints flexed by %s° don't break the run", (tilt) => {
    const track = lay([HALF_STRAIGHT, SHORT, SHORT, SHORT], tilt);
    expect(drop(LEAD, { x: 59, y: 0 }, 0, track)?.hostUid).toBe("p0");
  });

  test("a gap does break it", () => {
    const apart = lay([HALF_STRAIGHT, SHORT, SHORT, SHORT]);
    for (const p of apart.slice(1)) p.pos.x += 5;
    expect(drop(LEAD, { x: 64, y: 0 }, 0, apart, 10)?.hostUid).not.toBe("p0");
  });
});

describe("borders longer than the track they clip to", () => {
  test.each([
    ["a short straight", HALF, [SHORT], 78],
    ["two short straights", HALF, [SHORT, SHORT], 156],
    ["a short and a quarter", LEAD, [SHORT, QUARTER], 165],
  ])("%s holds one by either end, on either side", (_, border, defIds, run) => {
    const { length } = getDef(border).straight!;
    const track = lay(["c8206-r2-curve", ...defIds, "c8206-r2-curve"]).slice(1, -1);
    const first = track[0]!;
    const along = (d: number) => {
      const r = rotate({ x: d, y: 0 }, first.rotation);
      return { x: first.pos.x + r.x, y: first.pos.y + r.y };
    };
    for (const [d, turn] of [[0, 0], [run - length, 0], [length, 180], [run, 180]] as const) {
      const snap = drop(border, along(d), first.rotation + turn, track, 10)!;
      expect(snap.pos.x).toBeCloseTo(along(d).x);
      expect(snap.pos.y).toBeCloseTo(along(d).y);
    }
  });

  test("a 45° border clips to a lone 22.5° curve of its radius", () => {
    const [half] = lay(["c8234-r2-half-curve"]);
    expect(drop("c8228-r2-outer-border", { x: 0, y: 0 }, 0, [half!])?.hostUid).toBe("p0");
    expect(drop("c8228-r2-outer-border", { x: 0, y: 0 }, 0, lay(["c8204-r3-curve"]))).toBeNull();
  });

  test("but not by a sliver of its end", () => {
    // Four half-straight borders come to 700 mm, leaving 2 mm for a fifth.
    const track = lay(Array(9).fill(SHORT)); // 702 mm
    expect(drop(HALF, { x: 700, y: 0 }, 0, track, 5)?.rotation).not.toBe(0); // only the far side
  });
});

describe("borders round bends made of several pieces", () => {
  test("joints flexed within tolerance don't break the bend", () => {
    const bend = lay(["c8234-r2-half-curve", "c8234-r2-half-curve"], 0.4);
    expect(drop("c8228-r2-outer-border", { x: 0, y: 0 }, 0, bend)).not.toBeNull();
  });

  test("two R1 half curves take one R1 border, inside or out", () => {
    const bend = lay(["c8278-r1-half-curve", "c8278-r1-half-curve"]);
    for (const id of ["c8240-r1-outer-border", "c8279-r1-inner-border"])
      expect(drop(id, { x: 0, y: 0 }, 0, bend)).not.toBeNull();
  });

  test("a full circle takes a border across every joint", () => {
    const circle = lay(Array(16).fill("c8234-r2-half-curve"));
    for (const { pos, rotation } of circle)
      expect(drop("c8228-r2-outer-border", pos, rotation, circle, 5)?.pos.x).toBeCloseTo(pos.x);
  });
});

describe("borders beside a crossroads", () => {
  // Its arms are 117 mm (west, north) and 292 mm (east, south) from the middle;
  // the other track takes the first 78 mm of each.
  const crossroads: Placed = {
    uid: "x", defId: "c8210-straight-crossover", pos: { x: 0, y: 0 }, rotation: 0, mates: [null, null, null, null],
  };

  test.each([
    ["east arm, north side", { x: 78, y: 0 }, 0],
    ["east arm, south side", { x: 253, y: 0 }, 180],
    ["south arm, east side", { x: 0, y: 78 }, 90],
    ["south arm, west side", { x: 0, y: 253 }, 270],
  ])("a half-straight border fits the %s, right up to the crossing", (_, pos, rotation) => {
    const snap = drop(HALF, pos, rotation, [crossroads], 10)!;
    expect(snap.hostUid).toBe("x");
    expect(snap.pos.x).toBeCloseTo(pos.x);
    expect(snap.pos.y).toBeCloseTo(pos.y);
    expect(snap.rotation).toBe(rotation);
  });

  test("a border never lies across the other track", () => {
    for (const border of [HALF, LEAD])
      for (let x = -500; x <= 300; x += 5) {
        const { pos, rotation } = drop(border, { x, y: 0 }, 0, [crossroads], 400)!;
        if (rotation !== 0) continue;
        const clear = pos.x + getDef(border).straight!.length <= -78 + 0.01 || pos.x >= 78 - 0.01;
        expect(clear).toBe(true);
      }
  });

  test("an arm and the straight joined to it take one border between them", () => {
    const joined: Placed = { uid: "s", defId: STRAIGHT, pos: { x: 292, y: 0 }, rotation: 0, mates: [null, null] };
    expect(drop(LEAD, { x: 78, y: 0 }, 0, [crossroads, joined], 10)?.hostUid).toBe("x");
  });
});

describe("circuit-01, closed, with its misfit shared round every joint", () => {
  const { pieces } = closeLoops(circuit01());
  const track = pieces.filter((p) => p.mates.length > 0);
  const named = (uid: string) => track.find((p) => p.uid === uid)!;

  test("a lead-in fits the half straight and three shorts on the top straight", () => {
    const half = track.filter((p) => p.defId === HALF_STRAIGHT);
    expect(half).toHaveLength(2);
    for (const { pos, rotation, uid } of half)
      expect(drop(LEAD, pos, rotation, track)?.hostUid).toBe(uid);
  });

  test("a half-straight border fits where two shorts meet the crossroads", () => {
    for (const x of track.filter((p) => p.defId === "c8210-straight-crossover")) {
      const short = named(x.mates[2]!.uid);
      expect(short.defId).toBe(SHORT);
      const { pos } = worldConnector(x, 2);
      const along = rotate({ x: 0, y: 39 }, x.rotation); // to the edge of the crossing
      const mouth = { x: pos.x + along.x, y: pos.y + along.y };
      expect(drop(HALF, mouth, (x.rotation + 270) % 360, track, 10)).not.toBeNull();
    }
  });

  test("every border already in place still has its slot", () => {
    for (const b of pieces.filter((p) => p.mates.length === 0)) {
      const snap = drop(b.defId, b.pos, b.rotation, track)!;
      expect(Math.hypot(snap.pos.x - b.pos.x, snap.pos.y - b.pos.y)).toBeLessThan(0.1);
    }
  });
});

test("every track piece but the bridge, the single-lane curve and the pit lanes takes some border", () => {
  const taken = new Set(catalogue.flatMap((d) => d.borderFor ?? []));
  const refused = catalogue.filter((d) => !d.borderFor && !taken.has(d.id)).map((d) => d.id);
  expect(refused).toEqual([
    "c7017-r3-single-lane", "c8295-elevated-crossover",
    "c7014-pit-entry-left", "c7014-pit-exit-left", "c7015-pit-entry-right", "c7015-pit-exit-right",
  ]);
});
