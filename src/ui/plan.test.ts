import { describe, expect, test } from "vitest";
import { catalogue } from "../catalogue";
import { circuit01 } from "../layout/fixtures/rebuild";
import { pictureBounds } from "../layout/fit";
import type { Placed, Track, Vec } from "../types";
import { keyPoint, pieceList, planSheet } from "./plan";

const place = (defId: string, i: number): Placed => ({
  uid: `p${i}`,
  defId,
  pos: { x: 500, y: 500 },
  rotation: 0,
  mates: [],
});
const layout = (defIds: string[], w = 4000, h = 3000): Track => ({
  version: 2,
  name: "test",
  room: [{ op: "add", x: 0, y: 0, w, h }],
  pieces: defIds.map(place),
});

describe("piece list", () => {
  test("every kind used, by part number and name, with how many", () => {
    const { track } = pieceList(layout(["c8236-short-straight", "c8205-straight", "c8236-short-straight"]).pieces);
    expect(track.map(({ key, code, title, count }) => [key, code, title, count])).toEqual([
      ["1", "C8205", "Standard Straight", 1],
      ["2", "C8236", "Short Straight", 2],
    ]);
  });

  test("the half straight goes by the number it is sold under", () => {
    const { track } = pieceList(layout(["c8222-half-straight"]).pieces);
    expect(track[0]).toMatchObject({ code: "C8207", title: "Half Straight", size: "175 mm" });
  });

  test("borders are apart from track, with letters for keys", () => {
    const { track, borders } = pieceList(layout(["c8228-r2-outer-border", "c8206-r2-curve", "c8223-half-straight-border"]).pieces);
    expect(track.map((e) => [e.key, e.code])).toEqual([["1", "C8206"]]);
    expect(borders.map((e) => [e.key, e.code])).toEqual([["A", "C8228"], ["B", "C8223"]]);
  });

  test("accounts for every piece of a real circuit", () => {
    const { pieces } = circuit01();
    const { track, borders } = pieceList(pieces);
    expect([...track, ...borders].reduce((n, e) => n + e.count, 0)).toBe(pieces.length);
  });

  test("no two kinds share a key, even with the whole range in use", () => {
    const { track, borders } = pieceList(layout(catalogue.map((d) => d.id)).pieces);
    const keys = [...track, ...borders].map((e) => e.key);
    expect(new Set(keys).size).toBe(catalogue.length);
    expect(borders.every((e) => /^[A-Z]$/.test(e.key))).toBe(true);
  });
});

describe("where a piece's key goes", () => {
  const contains = (shape: Vec[], p: Vec) =>
    shape.reduce((inside, a, i) => {
      const b = shape[(i + 1) % shape.length];
      const crosses = a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
      return crosses ? !inside : inside;
    }, false);

  test.each(catalogue.map((d) => [d.id, d] as const))("on the %s itself", (_, def) => {
    expect(def.outline.some((shape) => contains(shape, keyPoint(def)))).toBe(true);
  });

  test.each(catalogue.filter((d) => !d.borderFor).map((d) => [d.id, d] as const))("well inside the %s", (_, def) => {
    const p = keyPoint(def);
    const toEdge = (a: Vec, b: Vec) => {
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    };
    const shape = def.outline.find((s) => contains(s, p))!;
    expect(Math.min(...shape.map((a, i) => toEdge(a, shape[(i + 1) % shape.length]!)))).toBeGreaterThan(25);
  });
});

describe("the plan's sheet", () => {
  test("turns to suit the room", () => {
    expect(planSheet(layout([], 4000, 3000)).orientation).toBe("landscape");
    expect(planSheet(layout([], 2000, 5000)).orientation).toBe("portrait");
  });

  test("is at a whole-number scale, the largest that fits", () => {
    const { scale, area, view } = planSheet(layout([], 4000, 3000));
    expect(Number.isInteger(scale)).toBe(true);
    expect(view.w).toBeCloseTo(area.w * scale);
    expect(view.h).toBeCloseTo(area.h * scale);
    expect(scale).toBe(20);
  });

  test.each([
    ["a small room", layout([], 1000, 800)],
    ["a long room", layout([], 9000, 1500)],
    ["a tall room", layout([], 1500, 9000)],
    ["track outside the room", { ...circuit01(), room: [{ op: "add" as const, x: 1000, y: 1000, w: 500, h: 500 }] }],
  ])("shows all of %s, with space for its size above and to the left", (_, track) => {
    const { view, scale } = planSheet(track);
    const all = pictureBounds(track);
    expect(view.x).toBeLessThan(all.x - 13 * scale);
    expect(view.y).toBeLessThan(all.y - 13 * scale);
    expect(view.x + view.w).toBeGreaterThan(all.x + all.w);
    expect(view.y + view.h).toBeGreaterThan(all.y + all.h);
  });

  test("leaves space below and to the right for the lengths of other walls", () => {
    const notched = layout([], 4000, 7000);
    notched.room.push({ op: "remove", x: 3000, y: 5000, w: 1000, h: 2000 });
    const { view, scale } = planSheet(notched);
    expect(view.x + view.w).toBeGreaterThan(4000 + 7 * scale);
    expect(view.y + view.h).toBeGreaterThan(7000 + 7 * scale);
  });
});
