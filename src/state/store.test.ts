import { beforeEach, describe, expect, test } from "vitest";
import type { Placed } from "../types";
import { createStore, HISTORY_LIMIT } from "./store";

const piece = (uid: string, x = 0): Placed => ({
  uid, defId: "c8205-straight", pos: { x, y: 0 }, rotation: 0, mates: [null, null],
});

describe("undo and redo", () => {
  let store: ReturnType<typeof createStore>;
  const uids = () => store.getState().track.pieces.map((p) => p.uid);
  const xOf = (uid: string) => store.getState().track.pieces.find((p) => p.uid === uid)!.pos.x;
  const add = (uid: string, x = 0) => store.gesture(() => store.addPiece(piece(uid, x)));
  beforeEach(() => {
    store = createStore();
  });

  test("undo reverses one whole gesture, however many changes it made", () => {
    add("a");
    const before = structuredClone(store.getState().track);
    store.gesture(() => {
      store.addPiece(piece("b", 400));
      store.applyUpdates(new Map([["b", { pos: { x: 350, y: 0 } }]]));
      store.setMate("a", 1, { uid: "b", connectorIdx: 0 });
      store.setMate("b", 0, { uid: "a", connectorIdx: 1 });
      store.select("b");
    });
    expect(store.undo()).toBe(true);
    expect(store.getState().track).toEqual(before);
  });

  test("redo reapplies it", () => {
    add("a");
    add("b", 350);
    const after = structuredClone(store.getState().track);
    store.undo();
    expect(uids()).toEqual(["a"]);
    expect(store.redo()).toBe(true);
    expect(store.getState().track).toEqual(after);
  });

  test("a gesture can span several events, like a drag", () => {
    add("a");
    store.beginGesture();
    for (const x of [10, 20, 30]) store.applyUpdates(new Map([["a", { pos: { x, y: 0 } }]]));
    store.commitGesture();
    expect(xOf("a")).toBe(30);
    store.undo();
    expect(xOf("a")).toBe(0);
  });

  test("undo and redo step through several gestures in order", () => {
    add("a");
    add("b");
    add("c");
    store.undo();
    store.undo();
    expect(uids()).toEqual(["a"]);
    store.redo();
    expect(uids()).toEqual(["a", "b"]);
    store.redo();
    expect(uids()).toEqual(["a", "b", "c"]);
  });

  test("clearing the track, or loading another, can be undone", () => {
    add("a");
    store.gesture(() => store.clearTrack());
    store.undo();
    expect(uids()).toEqual(["a"]);
    store.gesture(() => store.setTrack({ version: 2, name: "other", room: [], pieces: [] }));
    store.undo();
    expect(store.getState().track.name).toBe("untitled");
    expect(uids()).toEqual(["a"]);
  });

  test("a gesture that changes nothing is not recorded", () => {
    add("a");
    store.gesture(() => store.select("a"));
    store.gesture(() => store.detach("a")); // already free
    store.undo();
    expect(uids()).toEqual([]);
  });

  test("a new gesture clears redo, but one that changes nothing doesn't", () => {
    add("a");
    add("b");
    store.undo();
    store.gesture(() => store.select("a"));
    expect(store.redo()).toBe(true);
    store.undo();
    add("c");
    expect(store.redo()).toBe(false);
    expect(uids()).toEqual(["a", "c"]);
  });

  test("later edits don't corrupt what undo and redo restore", () => {
    add("a");
    add("b");
    store.undo();
    store.applyUpdates(new Map([["a", { pos: { x: 999, y: 0 } }]])); // an edit outside any gesture
    store.redo();
    expect(xOf("a")).toBe(0);
  });

  test("only the last 100 gestures can be undone", () => {
    expect(HISTORY_LIMIT).toBe(100);
    for (let i = 0; i < 105; i++) add(`p${i}`);
    let undone = 0;
    while (store.undo()) undone++;
    expect(undone).toBe(100);
    expect(uids()).toHaveLength(5);
  });

  test("with nothing to undo or redo, neither does anything", () => {
    expect(store.undo()).toBe(false);
    expect(store.redo()).toBe(false);
  });

  test("the selection is kept if its piece still exists, and cleared if not", () => {
    add("a");
    add("b");
    store.select("a");
    store.undo();
    expect(store.getState().selectedUid).toBe("a");
    store.undo();
    expect(store.getState().selectedUid).toBeNull();
  });

  test("undo waits for a gesture in progress", () => {
    add("a");
    store.beginGesture();
    store.applyUpdates(new Map([["a", { pos: { x: 50, y: 0 } }]]));
    expect(store.undo()).toBe(false);
    expect(xOf("a")).toBe(50);
    store.commitGesture();
    expect(store.undo()).toBe(true);
    expect(xOf("a")).toBe(0);
  });

  test("a gesture inside another is part of it", () => {
    add("a");
    store.beginGesture();
    store.applyUpdates(new Map([["a", { pos: { x: 50, y: 0 } }]]));
    store.gesture(() => store.removePiece("a"));
    store.commitGesture();
    store.undo();
    expect(xOf("a")).toBe(0);
  });

  test("a gesture that fails part-way is still closed, and can be undone", () => {
    add("a");
    expect(() =>
      store.gesture(() => {
        store.removePiece("a");
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(store.undo()).toBe(true);
    expect(uids()).toEqual(["a"]);
  });

  test("listeners hear about an undo", () => {
    add("a");
    let heard = 0;
    store.subscribe(() => heard++);
    store.undo();
    expect(heard).toBe(1);
  });
});

describe("what can be undone, as listeners see it", () => {
  test("nothing at first; then a gesture, its undo and its redo each report the change", () => {
    const store = createStore();
    let seen = { undo: false, redo: false };
    store.subscribe(() => void (seen = { undo: store.canUndo(), redo: store.canRedo() }));
    expect([store.canUndo(), store.canRedo()]).toEqual([false, false]);
    store.gesture(() => store.addPiece(piece("a")));
    expect(seen).toEqual({ undo: true, redo: false });
    store.undo();
    expect(seen).toEqual({ undo: false, redo: true });
    store.redo();
    expect(seen).toEqual({ undo: true, redo: false });
  });

  test("not while a gesture is still going on", () => {
    const store = createStore();
    store.gesture(() => store.addPiece(piece("a")));
    store.beginGesture();
    expect(store.canUndo()).toBe(false);
    store.commitGesture();
    expect(store.canUndo()).toBe(true);
  });
});
