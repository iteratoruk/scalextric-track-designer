import { beforeEach, describe, expect, test } from "vitest";
import { rectangularRoom } from "../layout/room";
import type { Track } from "../types";
import { createLibrary, type Library } from "./library";

const KEY = "scalextric:tracks";
const layout = (name: string, w = 4000): Track => ({ version: 2, name, room: rectangularRoom(w, 3000), pieces: [] });

let stored: Map<string, string>;
let library: Library;
beforeEach(() => {
  stored = new Map();
  library = createLibrary(() => ({
    getItem: (k) => stored.get(k) ?? null,
    setItem: (k, v) => void stored.set(k, v),
  }));
});
const names = () => library.list().map((l) => l.name);

describe("saved layouts", () => {
  test("a layout opens exactly as it was saved", () => {
    library.save(layout("attic", 5000));
    expect(library.load("attic")).toEqual(layout("attic", 5000));
  });

  test("are listed with when each was saved, latest first", () => {
    library.save(layout("attic"), 1000);
    library.save(layout("garage"), 3000);
    library.save(layout("loft"), 2000);
    expect(library.list().map((l) => [l.name, l.savedAt])).toEqual([["garage", 3000], ["loft", 2000], ["attic", 1000]]);
    expect(library.list()[0]!.track).toEqual(layout("garage"));
  });

  test("saved before times were kept, or before rooms had shapes, are still there", () => {
    const old = { version: 1, name: "old", room: { w: 5000, h: 2500 }, pieces: [] };
    stored.set(KEY, JSON.stringify({ old, "also old": { ...old, name: "also old" } }));
    library.save(layout("new"));
    expect(names()).toEqual(["new", "also old", "old"]);
    expect(library.list()[2]).toMatchObject({ savedAt: null, track: { room: rectangularRoom(5000, 2500) } });
  });

  test("saving again replaces the one of that name, and only that one", () => {
    library.save(layout("attic"));
    library.save(layout("loft"));
    library.save(layout("attic", 6000));
    expect(names().sort()).toEqual(["attic", "loft"]);
    expect(library.load("attic").room).toEqual(rectangularRoom(6000, 3000));
  });

  test("can be renamed, keeping when they were saved", () => {
    library.save(layout("attic"), 1000);
    library.rename("attic", "loft");
    expect(library.list()).toEqual([{ name: "loft", savedAt: 1000, track: layout("loft") }]);
  });

  test("can't be renamed over one another", () => {
    library.save(layout("attic"));
    library.save(layout("loft", 5000));
    expect(() => library.rename("attic", "loft")).toThrow();
    expect(library.load("loft").room).toEqual(rectangularRoom(5000, 3000));
  });

  test("can be deleted", () => {
    library.save(layout("attic"));
    library.remove("attic");
    expect(library.has("attic")).toBe(false);
    expect(library.list()).toEqual([]);
  });

  test("can have any name", () => {
    for (const name of ["__proto__", "constructor", "12"]) {
      expect(library.has(name)).toBe(false);
      library.save(layout(name));
      expect(library.load(name)).toEqual(layout(name));
    }
  });

  test("one that can't be read is listed with what is wrong, beside the rest", () => {
    const bad = { ...layout("bad"), pieces: [{ uid: "p", defId: "c9999-loop", pos: { x: 0, y: 0 }, rotation: 0, mates: [] }] };
    stored.set(KEY, JSON.stringify({ bad, good: layout("good") }));
    const [first, second] = library.list();
    expect(first).toMatchObject({ name: "bad", track: null, problem: expect.stringContaining("c9999-loop") });
    expect(second!.track).toEqual(layout("good"));
  });
});

describe("saved layouts that can't be read", () => {
  test.each(['{"attic": {"versi', "[1, 2]", "null"])("such as %s are kept when another is saved", (damaged) => {
    stored.set(KEY, damaged);
    expect(library.isDamaged()).toBe(true);
    expect(names()).toEqual([]);
    library.save(layout("new"));
    expect(names()).toEqual(["new"]);
    expect(library.isDamaged()).toBe(false);
    expect([...stored].filter(([k]) => k !== KEY).map(([, v]) => v)).toEqual([damaged]);
  });

  test("one that isn't a layout is listed with the problem, and the rest are fine", () => {
    library.save(layout("attic"));
    stored.set(KEY, JSON.stringify({ ...JSON.parse(stored.get(KEY)!), bad: null }));
    expect(library.isDamaged()).toBe(false);
    expect(library.list().map((l) => [l.name, l.track !== null])).toEqual([["attic", true], ["bad", false]]);
  });
});

describe("a layout open in two tabs", () => {
  const otherTab = () =>
    createLibrary(() => ({ getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => void stored.set(k, v) }));

  test("is noticed when the other has saved it since", () => {
    library.save(layout("attic"), 1000);
    const other = otherTab();
    other.opened("attic", 1000);
    expect(library.changedElsewhere("attic")).toBe(false);
    other.save(layout("attic", 5000), 2000);
    expect(library.changedElsewhere("attic")).toBe(true);
    expect(other.changedElsewhere("attic")).toBe(false);
    library.opened("attic", 2000);
    expect(library.changedElsewhere("attic")).toBe(false);
  });

  test("other layouts, deleted ones and renamed ones don't count", () => {
    library.save(layout("attic"), 1000);
    otherTab().save(layout("loft"), 2000);
    library.rename("attic", "garage");
    expect(library.changedElsewhere("garage")).toBe(false);
    expect(library.changedElsewhere("loft")).toBe(false);
    otherTab().remove("garage");
    expect(library.changedElsewhere("garage")).toBe(false);
  });
});
