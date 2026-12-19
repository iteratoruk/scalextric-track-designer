import type { Rect } from "../layout/bounds";
import { getDef } from "../catalogue";
import { canBank } from "../layout/banking";
import { componentOf } from "../layout/component";
import { baseOf, withMate, type End } from "../layout/ends";
import { heightsOf, withHeldAt } from "../layout/heights";
import { addToRoom, defaultRoom, removeFromRoom } from "../layout/room";
import type { Placed, RoomRect, Track, Mate } from "../types";

type State = {
  track: Track;
  /** Every piece selected. */
  selected: string[];
  /** The piece selected, if it is the only one. */
  selectedUid: string | null;
};

/** The layout being edited, as against its state at one moment. Undo can go back
 *  past Open to another layout, so each step of history says which it belongs to. */
type Doc = {
  /** The saved layout that Save writes to, or null if it has none yet. */
  savedAs: string | null;
  /** The track as JSON when it was last saved, opened or started. Null if what
   *  was saved is gone. */
  clean: string | null;
};
type Step = { doc: Doc; track: string };

const blankTrack = (): Track => ({ version: 2, name: "untitled", room: defaultRoom(), pieces: [] });

type Listener = (state: State) => void;

/** How many gestures can be undone. */
export const HISTORY_LIMIT = 100;

export function createStore() {
  const state: State = {
    track: blankTrack(),
    selected: [],
    selectedUid: null,
  };

  let doc: Doc = { savedAs: null, clean: JSON.stringify(state.track) };

  const listeners = new Set<Listener>();

  function getState(): State {
    return state;
  }

  function subscribe(fn: Listener): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }

  function emit() {
    for (const fn of listeners) fn(state);
  }

  /** Open a layout. `savedAs` is its name among the saved ones, if it is one. */
  function setTrack(track: Track, savedAs: string | null = null) {
    state.track = track;
    doc = { savedAs, clean: JSON.stringify(track) };
    setSelected([]);
    emit();
  }

  /** Carry on with a layout whose changes were never saved. */
  function recoverTrack(track: Track, savedAs: string | null) {
    setTrack(track, savedAs);
    doc.clean = null;
    emit();
  }

  function clearTrack() {
    setTrack(blankTrack());
  }

  /** Add a rectangle to the room, or cut it out. */
  function changeRoom(op: RoomRect["op"], rect: Rect) {
    const { track } = state;
    track.room = op === "add" ? addToRoom(track.room, rect, track.pieces.length > 0) : removeFromRoom(track.room, rect);
    emit();
  }

  function addPiece(...pieces: Placed[]) {
    state.track.pieces.push(...pieces);
    emit();
  }

  function updatePiece(uid: string, patch: Partial<Placed>) {
    const p = state.track.pieces.find((p) => p.uid === uid);
    if (!p) return;
    Object.assign(p, patch);
    emit();
  }

  function applyUpdates(updates: Map<string, Partial<Placed>>) {
    for (const [uid, patch] of updates) {
      const p = state.track.pieces.find((pp) => pp.uid === uid);
      if (p) Object.assign(p, patch);
    }
    emit();
  }

  function connectedComponent(uid: string): string[] {
    return componentOf(state.track.pieces, uid);
  }

  function removePiece(uid: string) {
    const idx = state.track.pieces.findIndex((p) => p.uid === uid);
    if (idx === -1) return;
    const piece = state.track.pieces[idx];
    leaveHeights(piece);
    for (const mate of piece.mates) {
      if (!mate) continue;
      const neighbour = state.track.pieces.find((p) => p.uid === mate.uid);
      if (neighbour) neighbour.mates = withMate(neighbour, mate.connectorIdx, null);
    }
    // Orphan any borders clipped onto the piece being removed.
    for (const p of state.track.pieces) {
      if (p.host === uid) p.host = undefined;
    }
    state.track.pieces.splice(idx, 1);
    setSelected(state.selected.filter((u) => u !== uid));
    emit();
  }

  function select(uid: string | null) {
    selectAll(uid === null ? [] : [uid]);
  }

  function selectAll(uids: string[]) {
    setSelected(uids);
    emit();
  }

  function setSelected(uids: string[]) {
    state.selected = uids;
    state.selectedUid = uids.length === 1 ? uids[0]! : null;
  }

  function detach(uid: string) {
    const piece = state.track.pieces.find((p) => p.uid === uid);
    if (!piece) return;
    leaveHeights(piece);
    let changed = false;
    for (let i = 0; i < piece.mates.length; i++) {
      const m = piece.mates[i];
      if (!m) continue;
      const n = state.track.pieces.find((p) => p.uid === m.uid);
      if (n) n.mates = withMate(n, m.connectorIdx, null);
      changed = true;
    }
    piece.mates = getDef(piece.defId).connectors.map(() => null);
    // A border detaches from its host (it has no mates of its own).
    if (piece.host) {
      piece.host = undefined;
      changed = true;
    }
    if (changed) {
      hold(piece, piece.mates.map((_, i) => i), null); // what held it up stays behind
      emit();
    }
  }

  function hold(piece: Placed, idxs: number[], height: number | null) {
    for (const idx of idxs) {
      const heldAt = withHeldAt(piece, idx, height);
      if (heldAt) piece.heldAt = heldAt;
      else delete piece.heldAt;
    }
  }

  /** Before a piece goes, see that its neighbours know how high their joints with
   *  it are held: it may have been the only one, if they were joined later. */
  function leaveHeights(piece: Placed) {
    piece.mates.forEach((m, i) => {
      const neighbour = m && state.track.pieces.find((p) => p.uid === m.uid);
      const height = piece.heldAt?.[baseOf(piece.defId, i)] ?? null;
      if (!neighbour || height === null) return;
      const idx = baseOf(neighbour.defId, m.connectorIdx);
      hold(neighbour, [idx], Math.max(height, neighbour.heldAt?.[idx] ?? 0));
    });
  }

  /** Put curves on banking supports, or take them off. */
  function toggleBank(...uids: string[]) {
    const curves = state.track.pieces.filter((p) => uids.includes(p.uid) && canBank(p.defId));
    if (curves.length === 0) return;
    const flat = curves.every((p) => p.banked); // if only some are banked, bank the rest
    for (const p of curves) {
      if (flat) delete p.banked;
      else p.banked = true;
    }
    emit();
  }

  /** Hold a joint at a height, or leave it to find its own level. A bridge's ends
   *  can't be changed. */
  function setHeight(end: End, height: number | null) {
    const joint = heightsOf(state.track).joints.find((j) => j.ends.some((e) => e.uid === end.uid && e.idx === end.idx));
    if (!joint || joint.by === "piece") return;
    for (const { uid, idx } of joint.ends) hold(state.track.pieces.find((p) => p.uid === uid)!, [idx], height);
    emit();
  }

  function setMate(uid: string, connectorIdx: number, mate: Mate | null) {
    const piece = state.track.pieces.find((p) => p.uid === uid);
    if (!piece) return;
    piece.mates = withMate(piece, connectorIdx, mate);
    emit();
  }

  // ---------------------------------------------------------------------------
  // History: one entry per gesture. A gesture (a drop, a whole drag, a rotation)
  // makes several changes, and undo reverses them together. Entries hold the
  // track as JSON text, which later in-place edits cannot alter.

  const past: Step[] = [];
  const future: Step[] = [];
  let openGestures = 0;
  let beforeGesture: Step = now();

  function now(): Step {
    return { doc, track: JSON.stringify(state.track) };
  }

  /** Start recording a gesture that spans several events, such as a drag. Every
   *  call must be matched by `commitGesture`; a gesture begun inside another is
   *  part of it. */
  function beginGesture() {
    if (openGestures++ === 0) beforeGesture = now();
  }

  /** Finish a gesture, recording it only if it changed the track. */
  function commitGesture() {
    if (openGestures === 0 || --openGestures > 0) return;
    if (JSON.stringify(state.track) !== beforeGesture.track || doc.savedAs !== beforeGesture.doc.savedAs) {
      past.push(beforeGesture);
      if (past.length > HISTORY_LIMIT) past.shift();
      future.length = 0;
    }
    emit(); // what can be undone may have changed, if only because the gesture is over
  }

  /** Give up on a gesture, putting everything back as it was before. */
  function cancelGesture() {
    if (openGestures !== 1) return;
    openGestures = 0;
    doc = beforeGesture.doc;
    state.track = JSON.parse(beforeGesture.track) as Track;
    emit();
  }

  /** Run a gesture that completes at once. */
  function gesture(change: () => void) {
    beginGesture();
    try {
      change();
    } finally {
      commitGesture();
    }
  }

  /** Reverse the last gesture. Returns false if there is nothing to undo, or a
   *  gesture is still in progress. */
  function undo(): boolean {
    return step(past, future);
  }

  /** Reapply the last gesture undone. */
  function redo(): boolean {
    return step(future, past);
  }

  /** Whether a gesture is under way, such as a drag. */
  const gestureOpen = () => openGestures > 0;
  const canUndo = () => openGestures === 0 && past.length > 0;
  const canRedo = () => openGestures === 0 && future.length > 0;

  function step(from: Step[], to: Step[]): boolean {
    if (openGestures > 0 || from.length === 0) return false;
    to.push(now());
    const step = from.pop()!;
    doc = step.doc;
    state.track = JSON.parse(step.track) as Track;
    // Naming a layout isn't a change to it, so undo doesn't reverse that.
    if (doc.savedAs !== null) state.track.name = doc.savedAs;
    setSelected(state.selected.filter((uid) => state.track.pieces.some((p) => p.uid === uid)));
    emit();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Saving: which saved layout this is, and whether it has changed since. These
  // follow what happens to the saved layouts, so they aren't gestures.

  const savedAs = () => doc.savedAs;
  const hasUnsavedChanges = () => JSON.stringify(state.track) !== doc.clean;

  /** The layout has been saved under this name, over any that had it before. */
  function markSaved(name: string) {
    const taken = doc.savedAs !== name; // over a different layout
    state.track.name = name;
    for (const other of docsSavedAs(name)) if (taken && other !== doc) forget(other);
    doc.savedAs = name;
    // Undo can go back to when this same layout was opened before.
    for (const same of docsSavedAs(name)) same.clean = JSON.stringify(state.track);
    emit();
  }

  function savedLayoutRenamed(from: string, to: string) {
    for (const d of docsSavedAs(from)) {
      d.savedAs = to;
      if (d.clean !== null) d.clean = JSON.stringify({ ...(JSON.parse(d.clean) as Track), name: to });
    }
    if (doc.savedAs === to) state.track.name = to;
    emit();
  }

  function savedLayoutGone(name: string) {
    docsSavedAs(name).forEach(forget);
    emit();
  }

  function forget(d: Doc) {
    d.savedAs = null;
    d.clean = null;
  }

  function docsSavedAs(name: string): Doc[] {
    return [...new Set([doc, ...[...past, ...future].map((s) => s.doc)])].filter((d) => d.savedAs === name);
  }

  return {
    getState,
    subscribe,
    setTrack,
    recoverTrack,
    clearTrack,
    changeRoom,
    addPiece,
    updatePiece,
    applyUpdates,
    connectedComponent,
    removePiece,
    select,
    selectAll,
    detach,
    setMate,
    setHeight,
    toggleBank,
    beginGesture,
    commitGesture,
    cancelGesture,
    gesture,
    gestureOpen,
    undo,
    redo,
    canUndo,
    canRedo,
    savedAs,
    hasUnsavedChanges,
    markSaved,
    savedLayoutRenamed,
    savedLayoutGone,
  };
}

/** The app's one store; `createStore` exists so tests needn't share it. */
export const {
  getState,
  subscribe,
  setTrack,
  recoverTrack,
  clearTrack,
  changeRoom,
  addPiece,
  updatePiece,
  applyUpdates,
  connectedComponent,
  removePiece,
  select,
  selectAll,
  detach,
  setMate,
  setHeight,
  toggleBank,
  beginGesture,
  commitGesture,
  cancelGesture,
  gesture,
  gestureOpen,
  undo,
  redo,
  canUndo,
  canRedo,
  savedAs,
  hasUnsavedChanges,
  markSaved,
  savedLayoutRenamed,
  savedLayoutGone,
} = createStore();

export function newUid(): string {
  return Math.random().toString(36).slice(2, 10);
}