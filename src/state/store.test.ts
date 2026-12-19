import { beforeEach, describe, expect, test } from "vitest";
import { defaultRoom } from "../layout/room";
import type { Placed, Track } from "../types";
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

describe("which saved layout is being edited", () => {
  const layout = (name: string): Track => ({ version: 2, name, room: defaultRoom(), pieces: [] });
  let store: ReturnType<typeof createStore>;
  beforeEach(() => {
    store = createStore();
  });
  const edit = (uid = "p") => store.gesture(() => store.addPiece(piece(uid)));
  const open = (name: string) => store.gesture(() => store.setTrack(layout(name), name));

  test("none, until it is saved or a saved one is opened", () => {
    expect(store.savedAs()).toBeNull();
    store.markSaved("attic");
    expect(store.savedAs()).toBe("attic");
    expect(store.getState().track.name).toBe("attic");
    open("loft");
    expect(store.savedAs()).toBe("loft");
  });

  test("an imported file isn't one of them, whatever its name", () => {
    store.gesture(() => store.setTrack(layout("attic")));
    expect(store.savedAs()).toBeNull();
    expect(store.hasUnsavedChanges()).toBe(false);
  });

  test("changes are unsaved until saved, or undone", () => {
    expect(store.hasUnsavedChanges()).toBe(false);
    edit();
    expect(store.hasUnsavedChanges()).toBe(true);
    store.markSaved("attic");
    expect(store.hasUnsavedChanges()).toBe(false);
    edit("q");
    store.undo();
    expect(store.hasUnsavedChanges()).toBe(false);
    store.undo();
    expect(store.hasUnsavedChanges()).toBe(true); // back before what was saved
  });

  test("undoing past a save keeps the layout's name, so saving again goes to the same place", () => {
    edit();
    store.markSaved("attic");
    store.undo();
    expect(store.savedAs()).toBe("attic");
    expect(store.getState().track.name).toBe("attic");
  });

  test("undoing Open goes back to the layout before, with its own name and changes", () => {
    open("attic");
    edit();
    open("loft");
    store.undo();
    expect(store.savedAs()).toBe("attic");
    expect(store.getState().track.name).toBe("attic");
    expect(store.hasUnsavedChanges()).toBe(true);
    store.redo();
    expect(store.savedAs()).toBe("loft");
    expect(store.hasUnsavedChanges()).toBe(false);
  });

  test("opening an identical layout can still be undone", () => {
    open("attic");
    store.gesture(() => store.setTrack(layout("attic")));
    expect(store.savedAs()).toBeNull();
    store.undo();
    expect(store.savedAs()).toBe("attic");
  });

  test("renaming a saved layout follows through to the one being edited, and to undo", () => {
    open("attic");
    edit();
    open("loft");
    store.savedLayoutRenamed("attic", "garage");
    expect(store.savedAs()).toBe("loft");
    store.undo();
    expect(store.savedAs()).toBe("garage");
    expect(store.getState().track.name).toBe("garage");
  });

  test("a layout whose saved copy is deleted has unsaved changes and nowhere to save", () => {
    open("attic");
    store.savedLayoutGone("attic");
    expect(store.savedAs()).toBeNull();
    expect(store.hasUnsavedChanges()).toBe(true);
  });

  test("saving one layout over another leaves the other unsaved", () => {
    open("attic");
    open("loft");
    store.markSaved("attic");
    store.undo();
    expect(store.savedAs()).toBeNull();
    expect(store.hasUnsavedChanges()).toBe(true);
  });

  test("New starts a layout that isn't saved", () => {
    open("attic");
    store.gesture(() => store.clearTrack());
    expect(store.savedAs()).toBeNull();
    expect(store.hasUnsavedChanges()).toBe(false);
  });
});

test("undoing past opening a layout again still knows which it is", () => {
  const store = createStore();
  const attic = (w: number) => ({ ...structuredClone(store.getState().track), name: "attic", room: [{ op: "add" as const, x: 0, y: 0, w, h: 3000 }] });
  store.gesture(() => store.setTrack(attic(4000), "attic"));
  store.gesture(() => store.changeRoom("add", { x: 0, y: 0, w: 5000, h: 3000 }));
  store.markSaved("attic");
  store.gesture(() => store.setTrack(structuredClone(store.getState().track), "attic"));
  store.gesture(() => store.changeRoom("add", { x: 0, y: 0, w: 6000, h: 3000 }));
  store.markSaved("attic");
  store.undo();
  store.undo();
  expect(store.savedAs()).toBe("attic");
  expect(store.hasUnsavedChanges()).toBe(true); // what is saved is the wider one
});

test("recovered work still has unsaved changes, and can't be undone away", () => {
  const store = createStore();
  store.recoverTrack({ ...structuredClone(store.getState().track), name: "attic" }, "attic");
  expect([store.savedAs(), store.hasUnsavedChanges(), store.canUndo()]).toEqual(["attic", true, false]);
  store.markSaved("attic");
  expect(store.hasUnsavedChanges()).toBe(false);
});

test("a gesture given up on leaves no trace", () => {
  const store = createStore();
  const before = structuredClone(store.getState().track);
  store.beginGesture();
  store.changeRoom("add", { x: 0, y: 0, w: 9000, h: 3000 });
  store.cancelGesture();
  expect(store.getState().track).toEqual(before);
  expect([store.gestureOpen(), store.canUndo(), store.hasUnsavedChanges()]).toEqual([false, false, false]);
});

test("several pieces can be selected, and there is one selected piece only when it is alone", () => {
  const store = createStore();
  const at = (uid: string, defId = "c8206-r2-curve") => ({ uid, defId, pos: { x: 0, y: 0 }, rotation: 0, mates: [null, null] });
  store.gesture(() => store.addPiece(at("a"), at("b"), at("c", "c8205-straight")));
  const now = () => [store.getState().selected, store.getState().selectedUid];
  store.selectAll(["a", "b", "c"]);
  expect(now()).toEqual([["a", "b", "c"], null]);

  const banked = () => store.getState().track.pieces.map((p) => p.banked === true);
  store.toggleBank("a");
  store.toggleBank("a", "b", "c"); // the rest follow, where they can
  expect(banked()).toEqual([true, true, false]);
  store.toggleBank("a", "b", "c");
  expect(banked()).toEqual([false, false, false]);

  store.removePiece("b");
  expect(now()).toEqual([["a", "c"], null]);
  store.undo(); // before there were any
  expect(now()).toEqual([[], null]);
  store.select("a");
  expect(now()).toEqual([["a"], "a"]);
});
