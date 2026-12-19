import type { Rect } from "../layout/bounds";
import { componentOf } from "../layout/component";
import { addToRoom, defaultRoom, removeFromRoom } from "../layout/room";
import type { Placed, RoomRect, Track, Mate } from "../types";

type State = {
  track: Track;
  selectedUid: string | null;
};

type Listener = (state: State) => void;

/** How many gestures can be undone. */
export const HISTORY_LIMIT = 100;

export function createStore() {
  const state: State = {
    track: { version: 2, name: "untitled", room: defaultRoom(), pieces: [] },
    selectedUid: null,
  };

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

  function setTrack(track: Track) {
    state.track = track;
    state.selectedUid = null;
    emit();
  }

  function clearTrack() {
    state.track = {
      version: 2,
      name: "untitled",
      room: defaultRoom(),
      pieces: [],
    };
    state.selectedUid = null;
    emit();
  }

  /** Add a rectangle to the room, or cut it out. */
  function changeRoom(op: RoomRect["op"], rect: Rect) {
    const { track } = state;
    track.room = op === "add" ? addToRoom(track.room, rect, track.pieces.length > 0) : removeFromRoom(track.room, rect);
    emit();
  }

  function addPiece(piece: Placed) {
    state.track.pieces.push(piece);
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
    for (const mate of piece.mates) {
      if (!mate) continue;
      const neighbour = state.track.pieces.find((p) => p.uid === mate.uid);
      if (neighbour) neighbour.mates[mate.connectorIdx] = null;
    }
    // Orphan any borders clipped onto the piece being removed.
    for (const p of state.track.pieces) {
      if (p.host === uid) p.host = undefined;
    }
    state.track.pieces.splice(idx, 1);
    if (state.selectedUid === uid) state.selectedUid = null;
    emit();
  }

  function select(uid: string | null) {
    state.selectedUid = uid;
    emit();
  }

  function detach(uid: string) {
    const piece = state.track.pieces.find((p) => p.uid === uid);
    if (!piece) return;
    let changed = false;
    for (let i = 0; i < piece.mates.length; i++) {
      const m = piece.mates[i];
      if (!m) continue;
      const n = state.track.pieces.find((p) => p.uid === m.uid);
      if (n) n.mates[m.connectorIdx] = null;
      piece.mates[i] = null;
      changed = true;
    }
    // A border detaches from its host (it has no mates of its own).
    if (piece.host) {
      piece.host = undefined;
      changed = true;
    }
    if (changed) emit();
  }

  function setMate(uid: string, connectorIdx: number, mate: Mate | null) {
    const piece = state.track.pieces.find((p) => p.uid === uid);
    if (!piece) return;
    const newMates = piece.mates.slice();
    newMates[connectorIdx] = mate;
    piece.mates = newMates;
    emit();
  }

  // ---------------------------------------------------------------------------
  // History: one entry per gesture. A gesture (a drop, a whole drag, a rotation)
  // makes several changes, and undo reverses them together. Entries are the track
  // as JSON text, which later in-place edits cannot alter.

  const past: string[] = [];
  const future: string[] = [];
  let openGestures = 0;
  let beforeGesture = "";

  /** Start recording a gesture that spans several events, such as a drag. Every
   *  call must be matched by `commitGesture`; a gesture begun inside another is
   *  part of it. */
  function beginGesture() {
    if (openGestures++ === 0) beforeGesture = JSON.stringify(state.track);
  }

  /** Finish a gesture, recording it only if it changed the track. */
  function commitGesture() {
    if (openGestures === 0 || --openGestures > 0) return;
    if (JSON.stringify(state.track) !== beforeGesture) {
      past.push(beforeGesture);
      if (past.length > HISTORY_LIMIT) past.shift();
      future.length = 0;
    }
    emit(); // what can be undone may have changed, if only because the gesture is over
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

  const canUndo = () => openGestures === 0 && past.length > 0;
  const canRedo = () => openGestures === 0 && future.length > 0;

  function step(from: string[], to: string[]): boolean {
    if (openGestures > 0 || from.length === 0) return false;
    to.push(JSON.stringify(state.track));
    state.track = JSON.parse(from.pop()!) as Track;
    if (!state.track.pieces.some((p) => p.uid === state.selectedUid)) state.selectedUid = null;
    emit();
    return true;
  }

  return {
    getState,
    subscribe,
    setTrack,
    clearTrack,
    changeRoom,
    addPiece,
    updatePiece,
    applyUpdates,
    connectedComponent,
    removePiece,
    select,
    detach,
    setMate,
    beginGesture,
    commitGesture,
    gesture,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}

/** The app's one store; `createStore` exists so tests needn't share it. */
export const {
  getState,
  subscribe,
  setTrack,
  clearTrack,
  changeRoom,
  addPiece,
  updatePiece,
  applyUpdates,
  connectedComponent,
  removePiece,
  select,
  detach,
  setMate,
  beginGesture,
  commitGesture,
  gesture,
  undo,
  redo,
  canUndo,
  canRedo,
} = createStore();

export function newUid(): string {
  return Math.random().toString(36).slice(2, 10);
}