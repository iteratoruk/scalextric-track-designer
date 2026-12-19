import { beforeEach, expect, test } from "vitest";
import { rectangularRoom } from "../layout/room";
import { createRecovery, type Work } from "./recovery";

let stored: Map<string, string>;
beforeEach(() => void (stored = new Map()));
const tab = (id: string) =>
  createRecovery(
    () => ({
      getItem: (k) => stored.get(k) ?? null,
      setItem: (k, v) => void stored.set(k, v),
      removeItem: (k) => void stored.delete(k),
      key: (i) => [...stored.keys()][i] ?? null,
      length: stored.size,
    }),
    id,
  );
const work = (name: string): Work => ({
  track: { version: 2, name, room: rectangularRoom(4000, 3000), pieces: [] },
  savedAs: name,
  savedAt: 1000,
});
const open = (...ids: string[]) => new Set(ids);

test("work left by a tab that closed is taken over, once", () => {
  tab("a").keep(work("attic"));
  expect(tab("b").takeOver(open("b"))).toEqual(work("attic"));
  expect(tab("c").takeOver(open("b", "c"))).toBeNull();
  // And is still safe if this one closes too.
  expect(tab("d").takeOver(open("d"))).toEqual(work("attic"));
});

test("the work of a tab that is still open is left alone", () => {
  tab("a").keep(work("attic"));
  expect(tab("b").takeOver(open("a", "b"))).toBeNull();
});

test("the latest comes first, and the rest wait their turn", () => {
  tab("a").keep(work("older"), 1);
  tab("b").keep(work("newer"), 2);
  expect(tab("c").takeOver(open("c"))?.savedAs).toBe("newer");
  expect(tab("d").takeOver(open("c", "d"))?.savedAs).toBe("older");
});

test("nothing is left once the work is saved", () => {
  tab("a").keep(work("attic"));
  tab("a").keep(null);
  expect(tab("b").takeOver(open("b"))).toBeNull();
  expect(stored.size).toBe(0);
});

test("damaged work is passed over", () => {
  tab("b").keep(work("attic"));
  stored.set("scalextric:unsaved:a", '{"track": {"ver');
  expect(tab("c").takeOver(open("c"))).toEqual(work("attic"));
});

test("storage that is full or turned off does no harm", () => {
  const broken = createRecovery(() => {
    throw new Error("denied");
  }, "a");
  expect(() => broken.keep(work("attic"))).not.toThrow();
  expect(broken.takeOver(open())).toBeNull();
});
