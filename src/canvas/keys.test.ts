import { describe, expect, test } from "vitest";
import { historyShortcut } from "./keys";

const press = (key: string, mods: Partial<Record<"ctrlKey" | "metaKey" | "shiftKey" | "altKey", boolean>> = {}) =>
  historyShortcut({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });

describe("undo and redo shortcuts", () => {
  test.each([
    ["Ctrl+Z", press("z", { ctrlKey: true }), "undo"],
    ["Cmd+Z", press("z", { metaKey: true }), "undo"],
    ["Ctrl+Z with Caps Lock on", press("Z", { ctrlKey: true }), "undo"],
    ["Ctrl+Shift+Z", press("Z", { ctrlKey: true, shiftKey: true }), "redo"],
    ["Cmd+Shift+Z", press("z", { metaKey: true, shiftKey: true }), "redo"],
    ["Ctrl+Y", press("y", { ctrlKey: true }), "redo"],
    ["Z alone", press("z"), null],
    ["Ctrl+Alt+Z", press("z", { ctrlKey: true, altKey: true }), null],
    ["Cmd+Y (the browser's history)", press("y", { metaKey: true }), null],
    ["Ctrl+R", press("r", { ctrlKey: true }), null],
  ])("%s", (_, got, want) => {
    expect(got).toBe(want);
  });
});
