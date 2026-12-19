import { describe, expect, test } from "vitest";
import { worldConnector } from "../canvas/snap";
import type { Placed, Track } from "../types";
import { closeLoops, jointFlex } from "./closure";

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
  return { version: 1, name: "test", room: { w: 4000, h: 3000 }, pieces };
}

const R2 = "c8206-r2-curve";
const STRAIGHT = "c8205-straight";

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
});
