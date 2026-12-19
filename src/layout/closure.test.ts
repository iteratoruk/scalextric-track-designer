import { describe, expect, test } from "vitest";
import { worldConnector } from "../canvas/snap";
import type { Placed, Track } from "../types";
import { trackFromJson, trackToJson } from "../state/track-file";
import { connectedComponent, setTrack } from "../state/store";
import { closeLoops, jointFlex, JOINT_SLACK, type End, type JointFlex } from "./closure";
import { defaultRoom } from "./room";
import { allJoints, circuit01, layOutRigidly } from "./fixtures/rebuild";

// Lays pieces end to end: each piece's connector 0 meets the previous piece's
// connector 1, facing it. Every joint is recorded except the one that would
// close the circuit, leaving the first and last pieces with a free end each.
function layEndToEnd(defIds: string[]): Track {
  const pieces: Placed[] = [];
  defIds.forEach((defId, n) => {
    const prev = pieces[n - 1];
    const at = prev ? worldConnector(prev, 1) : { pos: { x: 1000, y: 1000 }, angle: 0 };
    const piece: Placed = {
      uid: `p${n}`,
      defId,
      pos: { ...at.pos },
      rotation: prev ? at.angle : 0,
      mates: [null, null],
    };
    if (prev) {
      prev.mates[1] = { uid: piece.uid, connectorIdx: 0 };
      piece.mates[0] = { uid: prev.uid, connectorIdx: 1 };
    }
    pieces.push(piece);
  });
  return { version: 2, name: "test", room: defaultRoom(), pieces };
}

const R2 = "c8206-r2-curve";
const STRAIGHT = "c8205-straight";
const HAIRPIN = "c8201-r1-hairpin";

describe("Closing a loop within joint tolerance", () => {
  describe("a circuit that already closes exactly", () => {
    const oval = () =>
      layEndToEnd([STRAIGHT, R2, R2, R2, R2, STRAIGHT, R2, R2, R2, R2]);

    test("every piece end is joined once the last joint closes", () => {
      const closed = closeLoops(oval());
      for (const piece of closed.pieces) {
        expect(piece.mates.every((m) => m !== null)).toBe(true);
      }
      const first = closed.pieces[0]!;
      const last = closed.pieces[closed.pieces.length - 1]!;
      expect(first.mates[0]).toEqual({ uid: last.uid, connectorIdx: 1 });
      expect(last.mates[1]).toEqual({ uid: first.uid, connectorIdx: 0 });
    });

    test("no joint flexes at all", () => {
      for (const flex of jointFlex(closeLoops(oval()))) {
        expect(flex.mm).toBeCloseTo(0, 6);
        expect(flex.deg).toBeCloseTo(0, 6);
      }
    });

    test("every piece stays exactly where its ideal geometry puts it", () => {
      const before = oval();
      const after = closeLoops(before);
      after.pieces.forEach((piece, n) => {
        expect(piece.pos.x).toBeCloseTo(before.pieces[n]!.pos.x, 6);
        expect(piece.pos.y).toBeCloseTo(before.pieces[n]!.pos.y, 6);
        expect(piece.rotation).toBeCloseTo(before.pieces[n]!.rotation, 6);
      });
    });
  });

  describe("circuit-01, a circuit that fits physically", () => {
    const joints = allJoints(circuit01());
    const ROOT = "4gy5vjpe"; // a standard straight on the bottom run
    const end = (uid: string, idx: number): End => ({ uid, idx });
    const examples: [string, [End, End]][] = [
      ["between the top-right hairpin's diagonal and C8210", [end("lf6971cs", 1), end("8wy16pvg", 2)]],
      ["between the bottom R2 curve and its diagonal", [end("8r5ji5np", 0), end("6kidzu8e", 0)]],
      ["between two short straights on the top straight", [end("p9l7zygi", 1), end("eouub7oz", 0)]],
      ["between the R1 hairpin and a sideswipe on the left", [end("zhb1fuke", 1), end("ce93oxfe", 0)]],
    ];
    const key = (f: { a: End; b: End }) =>
      [`${f.a.uid}#${f.a.idx}`, `${f.b.uid}#${f.b.idx}`].sort().join("|");
    const flexAt = (flex: JointFlex[], [a, b]: [End, End]) =>
      flex.find((f) => key(f) === key({ a, b }))!;
    const budgetUse = (f: JointFlex) => Math.max(f.mm / JOINT_SLACK.mm, f.deg / JOINT_SLACK.deg);
    const trackPieces = (t: Track) => t.pieces.filter((p) => p.mates.length > 0);

    test("the layout as exported closes, with no joint flexing beyond tolerance", () => {
      const closed = closeLoops(circuit01());
      for (const piece of trackPieces(closed)) {
        expect(piece.mates.every((m) => m !== null)).toBe(true);
      }
      for (const f of jointFlex(closed)) {
        expect(f.mm).toBeLessThanOrEqual(JOINT_SLACK.mm);
        expect(f.deg).toBeLessThanOrEqual(JOINT_SLACK.deg);
      }
    });

    test("borders keep their exact placement on their host as the circuit settles", () => {
      const before = circuit01();
      const after = closeLoops(before);
      const pose = (t: Track, uid: string) => t.pieces.find((p) => p.uid === uid)!;
      for (const border of before.pieces.filter((p) => p.host)) {
        const hb = pose(before, border.host!);
        const ha = pose(after, border.host!);
        const ba = pose(after, border.uid);
        const relBefore = relative(hb, border);
        const relAfter = relative(ha, ba);
        expect(relAfter.x).toBeCloseTo(relBefore.x, 6);
        expect(relAfter.y).toBeCloseTo(relBefore.y, 6);
        expect(wrap(relAfter.t - relBefore.t)).toBeCloseTo(0, 6);
      }
    });

    describe.each(examples)("closed last %s", (_, last) => {
      const built = () => layOutRigidly(circuit01(), joints, ROOT, [last]);

      test("every piece end in the circuit is joined", () => {
        expect(built().pieces.some((p) => p.mates.some((m) => m === null))).toBe(true);
        const closed = closeLoops(built());
        for (const piece of closed.pieces) {
          expect(piece.mates.every((m) => m !== null)).toBe(true);
        }
      });

      test("no joint flexes by more than 0.5 mm or 0.5°", () => {
        for (const f of jointFlex(closeLoops(built()))) {
          expect(f.mm).toBeLessThanOrEqual(JOINT_SLACK.mm);
          expect(f.deg).toBeLessThanOrEqual(JOINT_SLACK.deg);
        }
      });

      test("the misfit is shared around the loop, not dumped on the last joint", () => {
        const flex = jointFlex(closeLoops(built()));
        const atLast = budgetUse(flexAt(flex, last));
        const others = flex.filter((f) => key(f) !== key({ a: last[0], b: last[1] })).map(budgetUse);
        expect(atLast).toBeLessThanOrEqual(Math.max(...others));
      });

      test("each joint ends up flexed the same, whichever joint was closed last", () => {
        const reference = jointFlex(closeLoops(layOutRigidly(circuit01(), joints, ROOT, [examples[0]![1]])));
        const flex = jointFlex(closeLoops(built()));
        expect(flex).toHaveLength(reference.length);
        for (const f of flex) {
          const r = reference.find((g) => key(g) === key(f))!;
          expect(f.mm).toBeCloseTo(r.mm, 4);
          expect(f.deg).toBeCloseTo(r.deg, 4);
        }
      });
    });

    test("a loop that cannot close leaves another loop through the same crossover free to close", () => {
      // A shorter piece on the top straight throws out every loop that runs
      // along the top; the left diamond shares the left C8210 with them but
      // doesn't use the top straight.
      const leftDiamondJoint = examples[3]![1];
      const topJoint = examples[2]![1];
      const built = layOutRigidly(circuit01(), joints, ROOT, [leftDiamondJoint, topJoint], {
        sy8qhhgb: "c8236-short-straight",
      });
      const closed = closeLoops(built);
      const mateOf = (t: Track, e: End) => t.pieces.find((p) => p.uid === e.uid)!.mates[e.idx];
      expect(mateOf(closed, leftDiamondJoint[0])).toEqual({ uid: leftDiamondJoint[1].uid, connectorIdx: leftDiamondJoint[1].idx });
      expect(mateOf(closed, topJoint[0])).toBeNull();
      for (const f of jointFlex(closed)) {
        expect(f.mm).toBeLessThanOrEqual(JOINT_SLACK.mm);
        expect(f.deg).toBeLessThanOrEqual(JOINT_SLACK.deg);
      }
    });

    test("a closed circuit stays closed, unmoved, after saving and reloading", () => {
      const closed = closeLoops(circuit01());
      const reloaded = trackFromJson(trackToJson(closed));
      expect(reloaded).toEqual(closed);
      expect(closeLoops(reloaded)).toEqual(closed);
    });

    test("a closed circuit moves as one rigid layout", () => {
      const closed = closeLoops(circuit01());
      setTrack(closed);
      const together = new Set(connectedComponent("p9l7zygi"));
      const trackAndHostedBorders = closed.pieces.filter((p) => p.mates.length > 0 || p.host);
      for (const piece of trackAndHostedBorders) {
        expect(together.has(piece.uid)).toBe(true);
      }
    });
  });

  describe("a misfit too large for the joints", () => {
    test.each([
      // Four R1 hairpins with a short straight (78 mm) on one side and a quarter
      // straight (87 mm) on the other: 9 mm out across only six tight joints.
      ["a 9 mm gap, within snap distance", [HAIRPIN, HAIRPIN, "c8236-short-straight", HAIRPIN, HAIRPIN, "c8200-quarter-straight"], 9],
      ["a 175 mm gap, beyond snap distance", [STRAIGHT, R2, R2, R2, R2, "c8222-half-straight", R2, R2, R2, R2], 175],
    ] as [string, string[], number][])("leaves the loop open and every piece where it was (%s)", (_, defIds, gapMm) => {
      const built = layEndToEnd(defIds);
      const first = worldConnector(built.pieces[0]!, 0);
      const last = worldConnector(built.pieces[built.pieces.length - 1]!, 1);
      expect(Math.hypot(first.pos.x - last.pos.x, first.pos.y - last.pos.y)).toBeCloseTo(gapMm, 1);
      const closed = closeLoops(built);
      expect(closed.pieces[0]!.mates[0]).toBeNull();
      expect(closed.pieces[closed.pieces.length - 1]!.mates[1]).toBeNull();
      expect(closed).toEqual(built);
    });
  });
});

function relative(host: Placed, other: Placed) {
  const r = (-host.rotation * Math.PI) / 180;
  const dx = other.pos.x - host.pos.x;
  const dy = other.pos.y - host.pos.y;
  return {
    x: Math.cos(r) * dx - Math.sin(r) * dy,
    y: Math.sin(r) * dx + Math.cos(r) * dy,
    t: other.rotation - host.rotation,
  };
}

function wrap(d: number) {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

