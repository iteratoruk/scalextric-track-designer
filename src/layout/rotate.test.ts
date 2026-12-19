import { describe, expect, test } from "vitest";
import { worldConnector } from "../canvas/snap";
import type { Placed, Track } from "../types";
import { closeLoops, jointFlex } from "./closure";
import { circuit01 } from "./fixtures/rebuild";
import { defaultRoom } from "./room";
import { rotateLayout, ROTATE_STEP_DEG } from "./rotate";

const track = (pieces: Placed[]): Track => ({ version: 2, name: "t", room: defaultRoom(), pieces });

/** Straight – curve – straight, joined in a chain, with a border on the curve. */
function chain(): Track {
  const a: Placed = { uid: "a", defId: "c8205-straight", pos: { x: 1000, y: 1000 }, rotation: 0, mates: [null, { uid: "b", connectorIdx: 0 }] };
  const b: Placed = { uid: "b", defId: "c8206-r2-curve", pos: { x: 1350, y: 1000 }, rotation: 0, mates: [{ uid: "a", connectorIdx: 1 }, { uid: "c", connectorIdx: 0 }] };
  const end = worldConnector(b, 1);
  const c: Placed = { uid: "c", defId: "c8205-straight", pos: end.pos, rotation: end.angle, mates: [{ uid: "b", connectorIdx: 1 }, null] };
  const border: Placed = { uid: "k", defId: "c8228-r2-outer-border", pos: { ...b.pos }, rotation: b.rotation, mates: [], host: "b" };
  return track([a, b, c, border]);
}
const loose: Placed = { uid: "z", defId: "c8205-straight", pos: { x: 3000, y: 2000 }, rotation: 0, mates: [null, null] };
const get = (t: Track, uid: string) => t.pieces.find((p) => p.uid === uid)!;

function expectSamePlaces(after: Track, before: Track) {
  after.pieces.forEach((p, n) => {
    const q = before.pieces[n]!;
    expect(p.pos.x).toBeCloseTo(q.pos.x, 6);
    expect(p.pos.y).toBeCloseTo(q.pos.y, 6);
    expect(p.rotation).toBeCloseTo(q.rotation, 6);
    expect(p.mates).toEqual(q.mates);
  });
}

describe("rotating a layout", () => {
  test("turning an attached piece turns its whole chain, with every joint still joined", () => {
    const before = chain();
    const after = rotateLayout(before, "b", 45);
    for (const uid of ["a", "b", "c", "k"]) {
      expect(get(after, uid).rotation).toBeCloseTo(get(before, uid).rotation + 45);
    }
    expect(after.pieces.map((p) => p.mates)).toEqual(before.pieces.map((p) => p.mates));
    expect(jointFlex(after)).toHaveLength(2);
    for (const f of jointFlex(after)) {
      expect(f.mm).toBeCloseTo(0, 6);
      expect(f.deg).toBeCloseTo(0, 6);
    }
  });

  test("it turns about the selected piece's lowest-numbered joined end", () => {
    const b = rotateLayout(chain(), "b", 45);
    expect(worldConnector(get(b, "b"), 0).pos.x).toBeCloseTo(1350);
    expect(worldConnector(get(b, "b"), 0).pos.y).toBeCloseTo(1000);
    // The first straight is joined only at its far end, so that end stays put.
    const a = rotateLayout(chain(), "a", 90);
    expect(worldConnector(get(a, "a"), 1).pos.x).toBeCloseTo(1350);
    expect(worldConnector(get(a, "a"), 1).pos.y).toBeCloseTo(1000);
  });

  test("hosted borders turn with their hosts", () => {
    const after = rotateLayout(chain(), "a", 90);
    expect(get(after, "k").pos.x).toBeCloseTo(get(after, "b").pos.x);
    expect(get(after, "k").pos.y).toBeCloseTo(get(after, "b").pos.y);
    expect(get(after, "k").rotation).toBeCloseTo(get(after, "b").rotation);
    expect(get(after, "k").host).toBe("b");
  });

  test.each(["a", "b", "c"])("turning back undoes it exactly (from piece %s)", (uid) => {
    expectSamePlaces(rotateLayout(rotateLayout(chain(), uid, 45), uid, -45), chain());
  });

  test("a free piece turns on its own, about its origin", () => {
    const before = track([...chain().pieces, loose]);
    const after = rotateLayout(before, "z", 90);
    expect(get(after, "z")).toEqual({ ...loose, rotation: 90 });
    expect(after.pieces.slice(0, 4)).toEqual(before.pieces.slice(0, 4));
  });

  test("a chain leaves unconnected pieces where they are", () => {
    const after = rotateLayout(track([...chain().pieces, loose]), "b", 45);
    expect(get(after, "z")).toEqual(loose);
  });

  test("a border clipped onto a host doesn't turn: the host fixes its orientation", () => {
    expect(rotateLayout(chain(), "k", 45)).toEqual(chain());
  });

  test("a loose border turns on its own", () => {
    const border: Placed = { uid: "k", defId: "c8228-r2-outer-border", pos: { x: 10, y: 20 }, rotation: 350, mates: [] };
    expect(get(rotateLayout(track([border]), "k", 45), "k")).toEqual({ ...border, rotation: 35 });
  });

  test("a closed circuit turns without straining any joint further", () => {
    const closed = closeLoops(circuit01());
    const before = jointFlex(closed);
    const after = jointFlex(rotateLayout(closed, "hd86koad", 90));
    expect(after).toHaveLength(before.length);
    after.forEach((f, n) => {
      expect(f.mm).toBeCloseTo(before[n]!.mm, 6);
      expect(f.deg).toBeCloseTo(before[n]!.deg, 6);
    });
  });

  test("sixteen steps bring a chain full circle", () => {
    let t = chain();
    for (let i = 0; i < 16; i++) t = rotateLayout(t, "b", ROTATE_STEP_DEG);
    expectSamePlaces(t, chain());
  });

  test("the original track is left untouched", () => {
    const t = chain();
    rotateLayout(t, "b", 45);
    expect(t).toEqual(chain());
  });
});
