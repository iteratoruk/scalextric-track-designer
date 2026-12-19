import { beforeEach, describe, expect, test } from "vitest";
import { boxFromJson, boxToJson, createBox } from "./box";

const [S, R2] = ["c8205-straight", "c8206-r2-curve"];
let stored: Map<string, string>;
beforeEach(() => void (stored = new Map()));
const open = () => createBox(() => ({ getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => void stored.set(k, v) }));

describe("the track box", () => {
  test("starts empty, and remembers what is put in it", () => {
    expect(open().owned().size).toBe(0);
    open().set(S, 5);
    open().set(R2, 8);
    expect([...open().owned()]).toEqual([[S, 5], [R2, 8]]);
  });

  test("none of something is the same as never having said", () => {
    const box = open();
    box.set(S, 5);
    box.set(S, 0);
    expect(box.owned().has(S)).toBe(false);
  });

  test.each([-1, 1.5, NaN, 1e9])("%d of something isn't taken", (n) => {
    open().set(S, n);
    expect(open().owned().size).toBe(0);
  });

  test("one that can't be read is kept, not wiped", () => {
    stored.set("scalextric:box", '{"kind": "scal');
    open().set(S, 1);
    expect(open().owned().get(S)).toBe(1);
    expect([...stored.values()]).toContain('{"kind": "scal');
  });
});

describe("a track box file", () => {
  test("opens as it was exported", () => {
    const owned = new Map([[S, 5], [R2, 8]]);
    expect(boxFromJson(boxToJson(owned))).toEqual(owned);
  });

  test.each(["", "[]", "null", '{"version":2,"name":"attic","pieces":[]}', '{"kind":"scalextric-track-box","owned":[1]}'])(
    "%j isn't one",
    (text) => expect(() => boxFromJson(text)).toThrow(/isn't a track box/),
  );

  test("leaves out pieces it doesn't know, and counts that make no sense", () => {
    const text = JSON.stringify({ kind: "scalextric-track-box", owned: { monorail: 3, [S]: 2, [R2]: "lots", toString: 4 } });
    expect([...boxFromJson(text)]).toEqual([[S, 2]]);
  });
});
