import { describe, expect, test } from "vitest";
import { getDef } from "../catalogue";
import type { Placed } from "../types";
import { carryingOn, findChainSnap, worldConnector } from "./snap";

const at = (uid: string, defId: string, more: Partial<Placed> = {}): Placed => ({
  uid, defId, pos: { x: 500, y: 400 }, rotation: 0, mates: getDef(defId).connectors.map(() => null), ...more,
});
const S = "c8205-straight";

describe("adding a piece on to the selected one", () => {
  test.each([[S, 0], ["c8206-r2-curve", 45], ["c8210-straight-crossover", 90]])("carries on from %s turned %d\u00b0, ready to snap", (defId, rotation) => {
    const laid = at("a", defId, { rotation });
    const next = carryingOn(at("b", "c8206-r2-curve", { pos: { x: 0, y: 0 } }), laid)!;
    const end = worldConnector(laid, getDef(defId).connectors.length - 1);
    const mine = worldConnector(next, 0);
    expect(Math.hypot(end.pos.x - mine.pos.x, end.pos.y - mine.pos.y)).toBeCloseTo(0);
    expect(findChainSnap([next], [laid], 1)).not.toBeNull();
  });

  test("uses the other end once the last is taken, and gives up when both are", () => {
    const mate = { uid: "z", connectorIdx: 0 };
    const next = carryingOn(at("b", S), at("a", S, { mates: [null, mate] }))!;
    expect(worldConnector(next, 0).pos.x).toBeCloseTo(500);
    expect(next.rotation).toBe(180);
    expect(carryingOn(at("b", S), at("a", S, { mates: [mate, mate] }))).toBeNull();
  });

  test("single-lane track takes half an end, then the other half", () => {
    const one = "c7016-single-lane-half-straight";
    const laid = at("a", S);
    const first = carryingOn(at("b", one), laid)!;
    expect(first.pos.x).toBeCloseTo(850);
    expect(Math.abs(first.pos.y - 400)).toBeCloseTo(39);
    expect(carryingOn(at("b", S), at("a", one))).not.toBeNull();
  });

  test("a border has no ends to join", () => {
    expect(carryingOn(at("b", "c8228-r2-outer-border"), at("a", "c8206-r2-curve"))).toBeNull();
  });
});
