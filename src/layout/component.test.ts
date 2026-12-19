import { describe, expect, test } from "vitest";
import type { Placed } from "../types";
import { componentOf } from "./component";

const at = { pos: { x: 0, y: 0 }, rotation: 0 };
const joined = (uid: string, left: string | null, right: string | null): Placed => ({
  uid, defId: "c8205-straight", ...at,
  mates: [left ? { uid: left, connectorIdx: 1 } : null, right ? { uid: right, connectorIdx: 0 } : null],
});
const border = (uid: string, host?: string): Placed => ({ uid, defId: "c8223-half-straight-border", ...at, mates: [], host });

// Two separate chains, a–b–c and x–y, each with borders, and a loose border.
const pieces = [
  joined("a", null, "b"), joined("b", "a", "c"), joined("c", "b", null),
  joined("x", null, "y"), joined("y", "x", null),
  border("ka", "a"), border("kc", "c"), border("kx", "x"), border("loose"),
];
const together = (uid: string) => componentOf(pieces, uid).sort();

describe("what moves together", () => {
  test.each(["a", "b", "c"])("from piece %s: its whole chain and the borders on it, and nothing else", (uid) => {
    expect(together(uid)).toEqual(["a", "b", "c", "ka", "kc"]);
  });

  test("a border moves alone, hosted or not", () => {
    expect(together("ka")).toEqual(["ka"]);
    expect(together("loose")).toEqual(["loose"]);
  });

  test("a closed loop is walked once", () => {
    const loop = [joined("p", "r", "q"), joined("q", "p", "r"), joined("r", "q", "p")];
    expect(componentOf(loop, "q").sort()).toEqual(["p", "q", "r"]);
  });
});
