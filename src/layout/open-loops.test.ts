import { describe, expect, test } from "vitest";
import { worldConnector } from "../canvas/snap";
import type { Placed, Track } from "../types";
import { closeLoops, describeGap, NEAR_MISS, openLoops, type End } from "./closure";
import { defaultRoom } from "./room";
import { allJoints, circuit01, layOutRigidly } from "./fixtures/rebuild";

function layEndToEnd(defIds: string[]): Track {
  const pieces: Placed[] = [];
  defIds.forEach((defId, n) => {
    const prev = pieces[n - 1];
    const at = prev ? worldConnector(prev, 1) : { pos: { x: 1000, y: 1000 }, angle: 0 };
    const piece: Placed = { uid: `p${n}`, defId, pos: { ...at.pos }, rotation: prev ? at.angle : 0, mates: [null, null] };
    if (prev) {
      prev.mates[1] = { uid: piece.uid, connectorIdx: 0 };
      piece.mates[0] = { uid: prev.uid, connectorIdx: 1 };
    }
    pieces.push(piece);
  });
  return { version: 2, name: "test", room: defaultRoom(), pieces };
}

const R1_HALF = "c8278-r1-half-curve";
const R2 = "c8206-r2-curve";
const STRAIGHT = "c8205-straight";
const HALF = "c8222-half-straight";
const SHORT = "c8236-short-straight";
const HAIRPIN = "c8201-r1-hairpin";

describe("Open loops report their misfit", () => {
  test("a near miss is any gap too small to fill with a piece", () => {
    expect(NEAR_MISS.mm).toBe(78); // the shortest straight, C8236
    expect(NEAR_MISS.deg).toBe(22.5); // the smallest curve angle
  });

  test.each([
    // An R2 oval with 175 + 78 + 78 mm on one side against 350 mm on the other.
    ["19 mm short, beyond snap distance", [STRAIGHT, R2, R2, R2, R2, HALF, SHORT, SHORT, R2, R2, R2, R2], 19],
    // Four R1 hairpins with 78 mm on one side and 87 mm on the other: within
    // snap distance, but too much for six tight joints.
    ["9 mm short, too much for its joints", [HAIRPIN, HAIRPIN, SHORT, HAIRPIN, HAIRPIN, "c8200-quarter-straight"], 9],
  ] as [string, string[], number][])("an open loop shows how far it is from closing, at the open joint (%s)", (_, defIds, gapMm) => {
    const layout = closeLoops(layEndToEnd(defIds));
    const open = openLoops(layout);
    expect(open).toHaveLength(1);
    const [loop] = open;
    const first = layout.pieces[0]!;
    const last = layout.pieces[layout.pieces.length - 1]!;
    expect([loop!.a, loop!.b]).toEqual(expect.arrayContaining([{ uid: first.uid, idx: 0 }, { uid: last.uid, idx: 1 }]));
    expect(loop!.mm).toBeCloseTo(gapMm, 1);
    const p = worldConnector(first, 0).pos;
    const q = worldConnector(last, 1).pos;
    expect(loop!.at.x).toBeCloseTo((p.x + q.x) / 2, 6);
    expect(loop!.at.y).toBeCloseTo((p.y + q.y) / 2, 6);
  });

  test("a loop that closed within tolerance is not flagged", () => {
    expect(openLoops(closeLoops(circuit01()))).toEqual([]);
  });

  test("loops sharing a crossover are reported separately", () => {
    // Quarter straights (87 mm) in place of the three short straights (78 mm) on
    // circuit-01's top straight throw every loop along the top out by about
    // 27 mm more; the left diamond shares the left C8210 but closes.
    const leftDiamond: [End, End] = [{ uid: "zhb1fuke", idx: 1 }, { uid: "trz4qhls", idx: 1 }];
    const top: [End, End] = [{ uid: "p9l7zygi", idx: 1 }, { uid: "eouub7oz", idx: 0 }];
    const quarter = "c8200-quarter-straight";
    const built = layOutRigidly(circuit01(), allJoints(circuit01()), "4gy5vjpe", [leftDiamond, top], {
      p9l7zygi: quarter,
      eouub7oz: quarter,
      tfxocj5b: quarter,
    });
    const open = openLoops(closeLoops(built));
    expect(open).toHaveLength(1);
    expect([open[0]!.a, open[0]!.b]).toEqual(expect.arrayContaining(top));
    expect(open[0]!.mm).toBeGreaterThan(15);
    expect(open[0]!.mm).toBeLessThan(NEAR_MISS.mm);
  });

  test.each([
    ["a gap a straight would fill", [STRAIGHT, R2, R2, R2, R2, R2, R2, R2, R2]],
    ["a turn a curve would fill", [R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF, R1_HALF]],
    ["track still being laid", [STRAIGHT, R2, R2, STRAIGHT]],
  ])("unbuilt track is not an open loop: %s", (_, defIds) => {
    expect(openLoops(layEndToEnd(defIds))).toEqual([]);
  });

  test.each([
    [0, 0, "touching"],
    [0.04, 0, "touching"],
    [0.05, 0, "0.1 mm"],
    [0.7, 0, "0.7 mm"],
    [9, 0.4, "9.0 mm"],
    [12.96, 0, "13 mm"],
    [0, 1.25, "touching · 1.3°"],
    [19, 2, "19 mm · 2.0°"],
  ])("a %f mm, %f° gap is described as %s", (mm, deg, text) => {
    expect(describeGap({ mm, deg })).toBe(text);
  });
});
