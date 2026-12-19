import { describe, expect, test } from "vitest";
import { catalogue, getDef } from "../catalogue";
import { packs } from "../catalogue/packs";
import { circuit01 } from "../layout/fixtures/rebuild";
import type { Placed } from "../types";
import { isEmpty, shoppingLines, shoppingList } from "./shopping";

const S = "c8205-straight";
const pieces = (counts: Record<string, number>, more: Partial<Placed> = {}): Placed[] =>
  Object.entries(counts).flatMap(([defId, n]) =>
    Array.from({ length: n }, (_, i) => ({ uid: defId + i, defId, pos: { x: 0, y: 0 }, rotation: 0, mates: [], ...more })),
  );
const lines = (counts: Record<string, number>, owned: Record<string, number> = {}) =>
  shoppingLines(shoppingList(pieces(counts), new Map(Object.entries(owned))));
const bought = (...args: Parameters<typeof lines>) => lines(...args).buy.map((l) => [l.count, l.code, l.detail]);

describe("packs", () => {
  test("hold only pieces in the catalogue", () => {
    for (const { holds } of packs) {
      expect(Object.keys(holds).length).toBeGreaterThan(0);
      for (const id of Object.keys(holds)) expect(getDef(id).id).toBe(id);
    }
  });

  test("cover everything but what is no longer sold, and the extra long straight", () => {
    const sold = new Set(packs.flatMap((p) => Object.keys(p.holds)));
    const not = catalogue.filter((d) => !sold.has(d.id));
    expect(not.map((d) => d.id)).toEqual(["c8505-extra-long-straight", ...catalogue.filter((d) => d.discontinued).map((d) => d.id)]);
  });
});

describe("the shopping list", () => {
  test("whole packs of what is short, with any spare", () => {
    expect(bought({ [S]: 5 }, { [S]: 2 })).toEqual([[2, "C8205", "pack of 2, 3 needed, 1 spare"]]);
    expect(bought({ [S]: 4 })).toEqual([[2, "C8205", "pack of 2, 4 needed"]]);
    expect(bought({ "c8210-straight-crossover": 2 })).toEqual([[2, "C8210", "single, 2 needed"]]);
  });

  test("nothing for what is already owned, however much", () => {
    const list = shoppingList(pieces({ [S]: 3 }), new Map([[S, 20]]));
    expect(isEmpty(list)).toBe(true);
    expect(isEmpty(shoppingList([], new Map()))).toBe(true);
  });

  test("one pack for a pair, and a spare if only one of it is needed", () => {
    const [entry, exit] = ["c7014-pit-entry-left", "c7014-pit-exit-left"];
    expect(bought({ [entry]: 1, [exit]: 1 })).toEqual([[1, "C7014", "for 1 Pit Lane Entry (left), 1 Pit Lane Exit (left)"]]);
    expect(bought({ [entry]: 1 })).toEqual([[1, "C7014", "for 1 Pit Lane Entry (left), leaves 1 Pit Lane Exit (left) spare"]]);
  });

  test("what comes with a leap ramp counts towards the rest", () => {
    const { buy } = lines({ "c8211-leap-ramp": 1, [S]: 3, "c8246-sideswipe-narrowing": 1 });
    expect(buy.map((l) => [l.count, l.code])).toEqual([[1, "C8194"], [1, "C8205"]]);
    expect(buy[1]!.detail).toBe("pack of 2, 1 needed, 1 spare");
    expect(bought({ [S]: 2 }).map((l) => l[1])).toEqual(["C8205"]); // never bought for its straights
  });

  test("an R1 inner border's half-discs are each four sections", () => {
    expect(bought({ "c8279-r1-inner-border": 8 })).toEqual([[1, "C8279", "pack of 2 half-discs, each 4 sections, 8 needed"]]);
  });

  test("what isn't sold new is to be found second-hand", () => {
    const { buy, find } = lines({ "c7000-sensor-straight": 2, "c8505-extra-long-straight": 3 }, { "c8505-extra-long-straight": 2 });
    expect(buy).toEqual([]);
    expect(find).toEqual([
      { count: 1, code: "C8505", title: "Extra Long Straight", detail: "not in any pack we know of" },
      { count: 2, code: "C7000", title: "Sensor Half Straight", detail: "no longer sold" },
    ]);
  });

  test("banked curves are ordinary ones, with a word about supports", () => {
    const list = shoppingList(pieces({ "c8206-r2-curve": 2 }, { banked: true }), new Map());
    const { buy, note } = shoppingLines(list);
    expect(buy.map((l) => [l.count, l.code])).toEqual([[1, "C8206"]]);
    expect(note).toMatch(/^2 curves are banked/);
  });

  test("the built circuit: what is bought and what is spare add up to whole packs", () => {
    const track = circuit01();
    const list = shoppingList(track.pieces, new Map());
    const needed = list.packs.flatMap((p) => p.needed).reduce((n, a) => n + a.count, 0);
    expect(needed).toBe(track.pieces.length);
    for (const { pack, count, needed, spare } of list.packs)
      for (const [id, n] of Object.entries(pack.holds))
        expect([...needed, ...spare].filter((a) => a.id === id).reduce((s, a) => s + a.count, 0)).toBe(count * n);
  });
});
