import { describe, expect, test } from "vitest";
import type { Placed } from "../types";
import { hintFor } from "./hint";

const piece = (defId: string, more: Partial<Placed> = {}): Placed => ({
  uid: "a", defId, pos: { x: 0, y: 0 }, rotation: 0, mates: [null, null], ...more,
});

describe("the hint", () => {
  test("to begin with, how to lay track", () => {
    expect(hintFor({ tool: null, selected: null })).toMatch(/^Drag a piece from the list/);
  });

  test("by touch, it never mentions keys or clicks", () => {
    for (const tool of [null, "heights", "add", "remove"] as const)
      for (const selected of [null, piece("c8206-r2-curve")])
        expect(hintFor({ tool, selected, touch: true })).not.toMatch(/Esc|Shift|Delete|click|scroll|\bR\b/i);
    expect(hintFor({ tool: null, selected: piece("c8205-straight"), touch: true })).toContain("join it on");
  });

  test("with several selected, what works on them all", () => {
    expect(hintFor({ tool: null, selected: null, several: 4 })).toMatch(/^4 pieces selected\. .*Ctrl\+D/);
    expect(hintFor({ tool: null, selected: null, several: 4, touch: true })).not.toMatch(/Ctrl|Shift|click/);
  });

  test("with heights in hand, how to set one", () => {
    expect(hintFor({ tool: "heights", selected: null })).toMatch(/^Click a joint to set its height/);
  });

  test("with a piece selected, what can be done to it", () => {
    const hint = hintFor({ tool: null, selected: piece("c8205-straight") });
    expect(hint).toMatch(/^Standard Straight selected\. R turns it/);
    expect(hint).toContain("Delete");
    expect(hint).not.toContain("frees"); // it isn't joined to anything
  });

  test("with a curve that can be banked, how to bank it and lay it flat", () => {
    expect(hintFor({ tool: null, selected: piece("c8206-r2-curve") })).toContain("B banks it.");
    expect(hintFor({ tool: null, selected: piece("c8206-r2-curve", { banked: true }) })).toContain("banked, selected. R turns it. B lays it flat.");
    expect(hintFor({ tool: null, selected: piece("c8205-straight") })).not.toContain("bank");
  });

  test("a joined piece turns with the rest, and can be freed", () => {
    const hint = hintFor({ tool: null, selected: piece("c8205-straight", { mates: [{ uid: "b", connectorIdx: 0 }, null] }) });
    expect(hint).toContain("everything joined to it");
    expect(hint).toContain("Double-click frees it");
  });

  test("a border on its host can't be turned", () => {
    const hint = hintFor({ tool: null, selected: piece("c8228-r2-outer-border", { mates: [], host: "b" }) });
    expect(hint).toMatch(/^R2 Outer Border selected/);
    expect(hint).not.toContain("turns");
  });

  test("with a room tool in hand, how to use it", () => {
    expect(hintFor({ tool: "add", selected: null })).toContain("add to the room");
    expect(hintFor({ tool: "add", selected: null })).not.toContain("smaller");
    expect(hintFor({ tool: "add", selected: null, newRoom: true })).toContain("inside them for a smaller room");
    expect(hintFor({ tool: "remove", selected: null })).toContain("cut out of the room");
    expect(hintFor({ tool: "add", selected: null })).toContain("Esc");
  });
});
