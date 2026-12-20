import {
  getState,
  subscribe,
  changeRoom,
  addPiece,
  removePiece,
  select,
  selectAll,
  detach,
  updatePiece,
  applyUpdates,
  setHeight,
  toggleBank,
  setMate,
  connectedComponent,
  newUid,
  beginGesture,
  cancelGesture,
  commitGesture,
  gesture,
  undo,
  redo,
} from "../state/store";
import { renderRoom } from "./room";
import { canBank } from "../layout/banking";
import { checksOf } from "../layout/checks";
import { CAR_CLEARANCE, type Crossing } from "../layout/crossings";
import type { Joint } from "../layout/heights";
import { askHeight } from "../ui/dialog";
import { keyPoint } from "../ui/plan";
import { renderTrack } from "./layers";
import { renderPiece } from "./piece";
import {
  findDropSnap,
  middleOf,
  rotate,
  snapRadius,
  SNAP_REACH,
  BORDER_SNAP_REACH,
  snapped,
  worldConnector,
  type ChainSnap,
  type BorderSnap,
  carryingOn,
} from "./snap";
import { isDrag, turnedInHand } from "./drag";
import { editShortcut, historyShortcut, nudgeFor } from "./keys";
import { onScreen } from "./overlay";
import { renderDimensions } from "./dimensions";
import { mountRulers, type Rulers } from "./ruler";
import { onTouchChange, usingTouch } from "./touch";
import { panned, pinched, type Pinch } from "./view";
import { getDef } from "../catalogue";
import { fitView, union, worldBounds, type Rect } from "../layout/bounds";
import { circuitToShow, type Circuit } from "../layout/laps";
import { movingWith } from "../layout/component";
import { copiesOf, setBeside } from "../layout/duplicate";
import { worldOutline, type Misfit } from "../layout/fit";
import { rectBetween, roomBounds, snapCorner } from "../layout/room";
import { rotateTogether, ROTATE_STEP_DEG } from "../layout/rotate";
import { closeLoops, describeGap, type OpenLoop } from "../layout/closure";
import { canJoin, freeEnds, openEnds } from "../layout/ends";
import type { Placed, RoomRect, Vec, Track } from "../types";

const NS = "http://www.w3.org/2000/svg";

let host: HTMLElement;
let svg: SVGSVGElement;
let roomLayer: SVGGElement;
let pieceLayer: SVGGElement;
let overlayLayer: SVGGElement;
let rulers: Rulers;
let drawnRoom: RoomRect[] | null = null; // the room as last rendered
const view = fitView(getState().track);

type DragState = {
  uids: string[];
  startPointer: Vec;
  startScreen: Vec;
  startPositions: Map<string, Vec>;
  moved: boolean;
  /** What to have selected if it turns out to be only a click. */
  ifClick: string[] | null;
};

let dragState: DragState | null = null;
/** What the pointer does when not laying track: draw a rectangle to add to the
 *  room or cut out of it, or set how high joints are. */
export type Tool = RoomRect["op"] | "heights" | null;
let tool: Tool = null;
/** The rectangle being drawn, by two opposite corners, already snapped. */
let drawing: { from: Vec; to: Vec } | null = null;
const toolListeners: ((tool: Tool) => void)[] = [];
let pressDragged = false; // whether the latest press turned into a drag
// The piece under the pointer, or being held: what a drag would act on.
let hoveredUid: string | null = null;
// The piece being dragged in from the palette, and where it is over the canvas.
let paletteDrag: { defId: string; at: Vec | null; byFinger?: true } | null = null;
/** A press that pans the canvas: one on empty canvas, or anywhere while Space is
 *  held. `moved` is false until it pans, as it may still be a plain click. */
type PanState = { start: Vec; last: Vec; moved: boolean; deselectIfClick: boolean };
let panState: PanState | null = null;
let spaceDown = false;
/** Where each finger on the canvas is, on screen. Two or more move the view. */
const fingers = new Map<number, Vec>();
let pinching = false;
/** What was selected before the latest press, to go back to if it was a pinch. */
let selectedBefore: string[] = [];
/** A box being drawn round pieces to select them, by two opposite corners. */
let marquee: { from: Vec; to: Vec } | null = null;
/** Whether a press adds to what is selected, as it does with Shift. For touch. */
let selectingMore = false;
/** Whether an arrow key is down. Holding it is one gesture, however far it goes. */
let nudging = false;

export function mountCanvas(el: HTMLElement) {
  host = el;
  svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "canvas");
  svg.setAttribute("viewBox", viewBoxString());
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  rulers = mountRulers(host);
  host.appendChild(svg);

  roomLayer = document.createElementNS(NS, "g");
  pieceLayer = document.createElementNS(NS, "g");
  overlayLayer = document.createElementNS(NS, "g");
  svg.appendChild(roomLayer);
  svg.appendChild(pieceLayer);
  svg.appendChild(overlayLayer);

  attachEvents();
  render();
  subscribe(render);
  onTouchChange(renderOverlay);
  // Overlay controls and rulers are drawn in screen pixels, which a resize
  // rescales.
  new ResizeObserver(() => {
    renderOverlay();
    renderRulers();
  }).observe(svg);
}

export function getSvg(): SVGSVGElement {
  return svg;
}

/** Bring the whole layout back into view: the room, and any piece outside it. */
export function zoomToFit() {
  Object.assign(view, fitView(getState().track));
  setViewBox();
  renderOverlay();
}

/** Zoom in (above 1) or out, about the middle of the view. */
export function zoomBy(factor: number) {
  zoomAbout({ x: view.x + view.w / 2, y: view.y + view.h / 2 }, 1 / factor);
}

/** Scale how much is in view, keeping one point of the track where it is. */
function zoomAbout(at: Vec, scale: number) {
  view.x = at.x - (at.x - view.x) * scale;
  view.y = at.y - (at.y - view.y) * scale;
  view.w *= scale;
  view.h *= scale;
  setViewBox();
  renderOverlay();
}

/** Pick up a tool, or put it down if it is already in hand. It stays in hand until
 *  then, so several rectangles can be drawn in a row. */
export function toggleTool(op: NonNullable<Tool>) {
  tool = tool === op ? null : op;
  drawing = null;
  host.classList.toggle("drawing-room", isForRoom(tool));
  if (tool) {
    setHovered(null);
    select(null); // its handles would be in the way
  } else renderOverlay();
  for (const fn of toolListeners) fn(tool);
}

const isForRoom = (t: Tool): t is RoomRect["op"] => t === "add" || t === "remove";

let lanesOn = false;

/** Show which lane is which on the plan, or stop showing it. */
export function showLanes(on: boolean) {
  lanesOn = on;
  renderOverlay();
}
export const lanesShown = () => lanesOn;

export function onTool(fn: (tool: Tool) => void) {
  toolListeners.push(fn);
}

/** Tell the canvas which piece a palette drag is carrying, or null when it ends.
 *  Browsers hide a drag's data until it is dropped, too late for a preview. */
export function setPaletteDrag(defId: string | null) {
  paletteDrag = defId === null ? null : { defId, at: null };
  renderOverlay();
}

/** Add a piece without dragging it: joined on to the selected piece if it can be, so
 *  that a run can be laid one after another, or else in the middle of the view. */
export function addFromPalette(defId: string) {
  const { track, selectedUid } = getState();
  const selected = track.pieces.find((p) => p.uid === selectedUid);
  const piece = newPiece(defId, { x: view.x + view.w / 2, y: view.y + view.h / 2 });
  const joined = selected && carryingOn(piece, selected);
  layPiece(joined ?? piece);
  if (joined) bringIntoView(worldBounds(joined));
}

/** Copy what is selected, and select the copy instead. One piece is joined on to the
 *  original if it can be; anything else is set down beside it. */
export function duplicateSelected() {
  const { track, selected } = getState();
  if (selected.length === 0 || dragState) return;
  const copies = copiesOf(track, selected, newUid);
  const original = track.pieces.find((p) => p.uid === selected[0])!;
  if (copies.length === 1) delete copies[0]!.heldAt; // it goes somewhere else
  const joined = copies.length === 1 ? carryingOn(copies[0]!, original) : null;
  if (joined) layPiece(joined);
  else {
    const placed = setBeside(track, copies);
    gesture(() => {
      addPiece(...placed);
      selectAll(placed.map((p) => p.uid));
    });
  }
  const laid = getState().track.pieces.filter((p) => getState().selected.includes(p.uid));
  bringIntoView(union(laid.map(worldBounds)));
}

export function deleteSelected() {
  gesture(() => getState().selected.forEach(removePiece));
}

export function bankSelected() {
  gesture(() => toggleBank(...getState().selected));
}

/** Have presses add to what is selected, or stop. */
export function selectMore(on: boolean) {
  selectingMore = on;
  render();
}
export const isSelectingMore = () => selectingMore;

/** Move what is selected, and all it is joined to. Nothing snaps: this is for putting
 *  track just where it is wanted. */
function nudge(by: Vec) {
  const { track, selected } = getState();
  const free = selected.filter((uid) => !track.pieces.find((p) => p.uid === uid)?.host);
  if (free.length === 0) return;
  if (!nudging) {
    nudging = true;
    beginGesture();
  }
  const moving = new Set(movingWith(track.pieces, free));
  applyUpdates(
    new Map(track.pieces.filter((p) => moving.has(p.uid)).map((p) => [p.uid, { pos: { x: p.pos.x + by.x, y: p.pos.y + by.y } }])),
  );
}

function finishNudge() {
  if (!nudging) return;
  nudging = false;
  commitGesture();
}

/** Move the view, if it has to, to show something. */
function bringIntoView({ x, y, w, h }: Rect) {
  if (x >= view.x && y >= view.y && x + w <= view.x + view.w && y + h <= view.y + view.h) return;
  Object.assign(view, { x: x + w / 2 - view.w / 2, y: y + h / 2 - view.h / 2 });
  setViewBox();
  renderOverlay();
}

/** Carry a piece from the palette by finger, which browsers don't do themselves.
 *  Returns whether it is over the plan, where it is drawn full size. */
export function carryFromPalette(defId: string, at: { clientX: number; clientY: number }): boolean {
  const { left, right, top, bottom } = svg.getBoundingClientRect();
  const over = at.clientX >= left && at.clientX <= right && at.clientY >= top && at.clientY <= bottom;
  const { x, y, w, h } = getDef(defId).bbox;
  const middle = pointerToWorld(at);
  paletteDrag = { defId, at: over ? { x: middle.x - x - w / 2, y: middle.y - y - h / 2 } : null, byFinger: true };
  renderOverlay();
  return over;
}

/** Lay the piece being carried, if it is over the plan. */
export function dropFromPalette() {
  const carried = paletteDrag;
  setPaletteDrag(null);
  if (carried?.at) layPiece(newPiece(carried.defId, carried.at));
}

/** Add a piece, snap it and close any loop, as one undoable step. */
function layPiece(piece: Placed) {
  gesture(() => {
    addPiece(piece);
    trySnap([piece.uid]);
    tryCloseLoops([piece.uid]);
    if (!tool) select(piece.uid); // its handles would be in a tool's way
  });
}

/** Where a piece dragged from the list goes when the mouse is at `pointer`. Track is
 *  held by its first end, to lay it from there. A border is held by its middle. */
function heldAt(defId: string, pointer: Vec): Vec {
  if (!getDef(defId).borderFor) return pointer;
  const middle = middleOf(newPiece(defId, { x: 0, y: 0 }));
  return { x: pointer.x - middle.x, y: pointer.y - middle.y };
}

function newPiece(defId: string, pos: Vec): Placed {
  const mates = getDef(defId).connectors.map(() => null);
  return { uid: newUid(), defId, pos, rotation: 0, mates };
}

function viewBoxString() {
  return `${view.x} ${view.y} ${view.w} ${view.h}`;
}

function setViewBox() {
  svg.setAttribute("viewBox", viewBoxString());
  renderRulers();
}

/** The rulers measure from the room's corner, wherever the view puts it. The
 *  view is centred in the canvas, so it starts part-way in on one axis. */
function renderRulers() {
  const { width, height } = svg.getBoundingClientRect();
  const corner = roomBounds(getState().track.room);
  const scale = pxPerMm();
  rulers.draw(
    { x: width, y: height },
    {
      x: (width - view.w * scale) / 2 + (corner.x - view.x) * scale,
      y: (height - view.h * scale) / 2 + (corner.y - view.y) * scale,
    },
    scale,
  );
}

/** Mark where the pointer is on the rulers. */
function pointOnRulers(ev: { clientX: number; clientY: number }) {
  const { left, top } = svg.getBoundingClientRect();
  rulers.point({ x: ev.clientX - left, y: ev.clientY - top });
}

function render() {
  const { track, selected } = getState();
  if (selected.length === 0) selectingMore = false;
  if (track.room !== drawnRoom) {
    drawnRoom = track.room;
    roomLayer.replaceChildren(...renderRoom(track.room));
    renderRulers(); // its corner may have moved
  }

  pieceLayer.replaceChildren(...renderTrack(track, selected));

  highlightTogether();
  renderOverlay();
}

/** Tint every piece that would move with the one under the pointer. Only toggles
 *  a class, so hovering doesn't redraw the canvas. */
function highlightTogether() {
  const together = new Set(hoveredUid ? connectedComponent(hoveredUid) : []);
  for (const el of pieceLayer.children) {
    el.classList.toggle("together", together.has(el.getAttribute("data-uid")!));
  }
}

function setHovered(uid: string | null) {
  if (uid === hoveredUid) return;
  hoveredUid = uid;
  highlightTogether();
}

/** Everything drawn over the track. Its controls are sized on screen, not in
 *  millimetres, so redraw it whenever the zoom changes too. */
/** Colour each lane of a circuit, longest first, as the status bar does. */
function renderLanes(track: Track, circuit: Circuit | null): SVGElement[] {
  const byUid = new Map(track.pieces.map((p) => [p.uid, p]));
  return (circuit?.lanes ?? []).flatMap(({ steps }, i) =>
    steps.map(({ uid, lane }) => {
      const { pos, rotation } = byUid.get(uid)!;
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", lane.path);
      path.setAttribute("class", `lane-shown lane-${Math.min(i, 1)}`);
      path.setAttribute("transform", `translate(${pos.x} ${pos.y}) rotate(${rotation})`);
      return path;
    }),
  );
}

function renderOverlay() {
  const { track, selectedUid } = getState();
  const checks = checksOf(track);
  overlayLayer.replaceChildren(...checks.misfits.flatMap(renderMisfit), ...renderDimensions(track.room, pxPerMm()));
  if (lanesOn) overlayLayer.append(...renderLanes(track, circuitToShow(checks.circuits, selectedUid)));
  const { heights } = checks;
  if (tool !== "heights") for (const piece of track.pieces) {
    for (const idx of openEnds(piece)) {
      const c = worldConnector(piece, idx);
      overlayLayer.appendChild(makeFreeDot(c.pos));
    }
  }
  overlayLayer.append(...renderDropPreview(), ...renderDrawing(), ...renderMarquee());
  for (const loop of checks.openLoops) {
    overlayLayer.appendChild(renderOpenLoop(loop));
  }
  if (!dragState?.moved) {
    // Not while dragging: what is in hand passes over everything on its way.
    overlayLayer.append(...checks.crossings.filter((c) => c.clear < CAR_CLEARANCE - 0.5).map(renderLowCrossing));
    overlayLayer.append(...heights.steep.map((s) => renderSteep(track.pieces.find((p) => p.uid === s.uid)!, s.gradient)));
  }
  if (tool === "heights") overlayLayer.append(...heights.joints.map(renderJoint)); // over any warning
  if (selectedUid) {
    const selected = track.pieces.find((p) => p.uid === selectedUid);
    // A hosted border can't be turned, so don't offer the handles.
    if (selected && !selected.host && !usingTouch()) {
      for (const h of renderRotationHandles(selected)) overlayLayer.appendChild(h);
    }
  }
}

/** A piece that doesn't fit in the room: a line round it, and the part that is
 *  outside shaded. */
function renderMisfit({ outline, outside }: Misfit): SVGElement[] {
  const shape = (shapes: Vec[][], cls: string) => {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", shapes.map((s) => `M ${s.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`).join(" "));
    path.setAttribute("class", cls);
    return path;
  };
  return [shape(outside, "misfit-outside"), shape(outline, "misfit-edge"), shape(outline, "misfit-line")];
}

/** The rectangle being drawn for the room, with its size. */
function renderMarquee(): SVGElement[] {
  const rect = marquee && rectBetween(marquee.from, marquee.to);
  return rect ? [makeBox(rect, "marquee")] : [];
}

function makeBox({ x, y, w, h }: Rect, cls: string): SVGRectElement {
  const box = document.createElementNS(NS, "rect");
  box.setAttribute("x", String(x));
  box.setAttribute("y", String(y));
  box.setAttribute("width", String(w));
  box.setAttribute("height", String(h));
  box.setAttribute("class", cls);
  return box;
}

function renderDrawing(): SVGElement[] {
  const rect = drawing && rectBetween(drawing.from, drawing.to);
  if (!rect) return [];
  const box = makeBox(rect, `room-drawing ${tool}`);
  const g = screenGroup({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });
  const label = document.createElementNS(NS, "text");
  label.setAttribute("class", "room-drawing-label");
  label.textContent = describeSize(rect);
  g.appendChild(label);
  return [box, g];
}

const describeSize = ({ w, h }: Rect) => `${w / 1000} × ${h / 1000} m`;

/** The pieces being dragged, and the rest of the track. A piece coming from the
 *  palette isn't placed yet, so stand in the one that dropping it would add. */
function dragged(): { moving: Placed[]; others: Placed[] } | null {
  const { pieces } = getState().track;
  if (dragState?.moved) {
    const uids = new Set(dragState.uids);
    return {
      moving: pieces.filter((p) => uids.has(p.uid)),
      others: pieces.filter((p) => !uids.has(p.uid)),
    };
  }
  if (paletteDrag?.at) {
    return { moving: [newPiece(paletteDrag.defId, paletteDrag.at)], others: pieces };
  }
  return null;
}

function dropSnap(moving: Placed[], others: Placed[]) {
  const scale = pxPerMm();
  return findDropSnap(moving, others, {
    end: snapRadius(SNAP_REACH, scale),
    slot: snapRadius(BORDER_SNAP_REACH, scale),
  });
}

/** Show where a drag will attach if dropped now, with a ghost of the piece that
 *  will be joined. Track also rings every free end with the current snap radius,
 *  and fills the one it will join. */
function renderDropPreview(): SVGElement[] {
  const drag = dragged();
  if (!drag) return [];
  const drop = dropSnap(drag.moving, drag.others);
  const out: SVGElement[] = [];

  if (drop) {
    const uid = drop.kind === "end" ? drop.snap.movingUid : drop.snap.borderUid;
    const joining = drag.moving.find((p) => p.uid === uid)!;
    const { pos, rotation } = drop.kind === "end" ? snapped(joining, drop.snap) : drop.snap;
    const ghost = renderPiece({ ...joining, pos, rotation }, true);
    ghost.removeAttribute("data-uid"); // a picture, not the piece
    ghost.setAttribute("class", "piece ghost");
    out.push(ghost);
  } else if (paletteDrag?.byFinger) {
    const ghost = renderPiece(drag.moving[0]!, true);
    ghost.removeAttribute("data-uid");
    ghost.setAttribute("class", "piece ghost");
    out.push(ghost);
  }

  if (drag.moving.every((p) => p.mates.length === 0)) return out; // borders take slots, not ends
  const radius = snapRadius(SNAP_REACH, pxPerMm());
  for (const piece of drag.others) {
    // A two-lane end catches two-lane track in the middle, and single lanes on
    // either half, so show only what the dragged pieces could join.
    const catches = freeEnds(piece).filter((idx) =>
      drag.moving.some((m) => freeEnds(m).some((i) => canJoin({ defId: m.defId, idx: i }, { defId: piece.defId, idx }))),
    );
    catches.forEach((idx) => {
      const c = worldConnector(piece, idx);
      const hit = drop?.kind === "end" && drop.snap.targetUid === piece.uid && drop.snap.targetIdx === idx;
      const ring = makeCircle(radius, hit ? "snap-ring target" : "snap-ring");
      ring.setAttribute("cx", String(c.pos.x));
      ring.setAttribute("cy", String(c.pos.y));
      out.push(ring);
    });
  }
  return out;
}

/** Screen pixels per mm at the current zoom (the viewBox is letterboxed). */
function pxPerMm(): number {
  const rect = svg.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return 1;
  return Math.min(rect.width / view.w, rect.height / view.h);
}

/** A group anchored to a point on the track and drawn in screen pixels. */
function screenGroup(at: Vec): SVGGElement {
  const g = document.createElementNS(NS, "g");
  g.setAttribute("transform", onScreen(at, pxPerMm()));
  return g;
}

function makeCircle(r: number, cls?: string): SVGCircleElement {
  const c = document.createElementNS(NS, "circle");
  c.setAttribute("r", String(r));
  if (cls) c.setAttribute("class", cls);
  return c;
}

/** A loop left open by a near miss: a ring round the gap, labelled with
 *  how far it is from closing. */
function renderOpenLoop(loop: OpenLoop): SVGGElement {
  const g = screenGroup(loop.at);
  const edge = makeCircle(15, "open-loop-edge"); // so it shows against track
  const ring = makeCircle(15, "open-loop-ring");
  const title = document.createElementNS(NS, "title");
  title.textContent = loop.mm < 0.05 ? "Open loop: ends touching but not joined" : `Open loop: ${describeGap(loop)} from closing`;
  ring.appendChild(title);

  const label = document.createElementNS(NS, "text");
  label.setAttribute("y", "-20");
  label.setAttribute("class", "open-loop-label");
  label.textContent = describeGap(loop);
  g.append(edge, ring, label);
  return g;
}

/** Where a car won't fit under other track: a ring, with the space there is. */
function renderLowCrossing({ clear, at }: Crossing): SVGGElement {
  const g = screenGroup(at);
  const label = document.createElementNS(NS, "text");
  label.setAttribute("y", "34");
  label.setAttribute("class", "open-loop-label");
  label.textContent = clear > 0 ? `${Math.floor(clear)} mm clear` : "Overlaps";
  g.append(makeCircle(15, "open-loop-edge"), makeCircle(15, "open-loop-ring"), label);
  return g;
}

/** How steeply a piece climbs, on the piece. */
function renderSteep(piece: Placed, gradient: number): SVGGElement {
  const middle = rotate(keyPoint(getDef(piece.defId)), piece.rotation);
  const g = screenGroup({ x: piece.pos.x + middle.x, y: piece.pos.y + middle.y });
  const label = document.createElementNS(NS, "text");
  label.setAttribute("y", "6");
  label.setAttribute("class", "steep-label");
  label.textContent = `${Math.round(gradient * 100)}% slope`;
  g.append(label);
  return g;
}

/** A joint to set the height of, with its height unless it is on the floor. */
function renderJoint(joint: Joint): SVGGElement {
  const g = screenGroup(joint.at);
  g.classList.add("joint");
  if (joint.by !== "track") g.classList.add(joint.by === "piece" ? "fixed" : "held");
  g.append(makeCircle(13, "target"), makeCircle(6, "dot"));
  const height = Math.round(joint.height);
  if (height > 0 || joint.by === "builder") {
    const label = document.createElementNS(NS, "text");
    label.setAttribute("y", "-12");
    label.textContent = String(height);
    g.append(label);
  }
  if (joint.by === "piece") return g;

  const open = () => void changeHeight(joint);
  g.setAttribute("tabindex", "0");
  g.setAttribute("role", "button");
  g.setAttribute("aria-label", `Joint at ${height} mm${joint.by === "builder" ? ", held there" : ""}. Set its height.`);
  // Not a press on the canvas, which would redraw this before it was released.
  g.addEventListener("pointerdown", (ev) => ev.stopPropagation());
  g.addEventListener("click", open);
  g.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") open();
  });
  return g;
}

async function changeHeight(joint: Joint) {
  const answer = await askHeight(Math.round(joint.height), joint.by === "builder");
  if (answer) gesture(() => setHeight(joint.ends[0]!, answer.height));
}

function makeFreeDot(at: Vec): SVGGElement {
  const g = screenGroup(at);
  g.appendChild(makeCircle(4, "free-connector"));
  return g;
}

function pointerToWorld(ev: { clientX: number; clientY: number }): Vec {
  const rect = svg.getBoundingClientRect();
  const px = (ev.clientX - rect.left) / rect.width;
  const py = (ev.clientY - rect.top) / rect.height;
  const vbAspect = view.w / view.h;
  const elAspect = rect.width / rect.height;
  let u: number, v: number;
  if (elAspect > vbAspect) {
    const scale = rect.height / view.h;
    const renderedW = view.w * scale;
    const offset = (rect.width - renderedW) / 2;
    u = (ev.clientX - rect.left - offset) / renderedW;
    v = py;
  } else {
    const scale = rect.width / view.w;
    const renderedH = view.h * scale;
    const offset = (rect.height - renderedH) / 2;
    u = px;
    v = (ev.clientY - rect.top - offset) / renderedH;
  }
  return { x: view.x + u * view.w, y: view.y + v * view.h };
}

function attachEvents() {
  svg.addEventListener("pointerover", (ev) => {
    if (dragState || panState || marquee || tool) return; // a held piece stays highlighted
    const target = ev.target as Element;
    // A rotation handle turns the same pieces a drag of the selection moves.
    setHovered(
      target.closest(".rotation-handle")
        ? getState().selectedUid
        : target.closest(".piece")?.getAttribute("data-uid") ?? null,
    );
  });
  svg.addEventListener("pointermove", pointOnRulers);
  svg.addEventListener("pointerleave", () => {
    rulers.point(null);
    if (!dragState) setHovered(null);
  });

  svg.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    finishNudge();
    const at = { x: ev.clientX, y: ev.clientY };
    if (ev.pointerType === "touch") {
      fingers.set(ev.pointerId, at);
      if (fingers.size > 1) {
        if (!pinching) abandonPress();
        pinching = true;
        svg.setPointerCapture(ev.pointerId);
        return;
      }
    }
    finishPress(); // a second pointer takes over: drop what the first was holding
    pressDragged = false;
    selectedBefore = getState().selected;
    if (spaceDown) {
      panState = { start: at, last: at, moved: true, deselectIfClick: false };
      document.body.classList.add("pan-active");
      svg.setPointerCapture(ev.pointerId);
      return;
    }
    if (isForRoom(tool)) {
      const from = snapCorner(pointerToWorld(ev), ev.shiftKey);
      drawing = { from, to: from };
      svg.setPointerCapture(ev.pointerId);
      return;
    }
    const target = tool ? null : ((ev.target as Element).closest(".piece") as SVGGElement | null);
    if (target) {
      const uid = target.getAttribute("data-uid")!;
      hoveredUid = uid; // a touch presses without hovering first
      const { selected } = getState();
      const already = selected.includes(uid);
      const more = ev.shiftKey || selectingMore;
      // Press one of several selected and they all move, but click it and it is the
      // only one left, or with Shift the only one let go.
      const others = selected.filter((u) => u !== uid);
      const ifClick = already && others.length > 0 ? (more ? others : [uid]) : already && more ? [] : null;
      selectAll(already ? selected : more ? [...selected, uid] : [uid]);
      const componentUids = movingWith(getState().track.pieces, getState().selected);
      const startPositions = new Map<string, Vec>();
      for (const cid of componentUids) {
        const p = getState().track.pieces.find((pp) => pp.uid === cid)!;
        startPositions.set(cid, { ...p.pos });
      }
      dragState = {
        uids: componentUids,
        startPointer: pointerToWorld(ev),
        startScreen: at,
        startPositions,
        moved: false,
        ifClick,
      };
      svg.setPointerCapture(ev.pointerId);
    } else if (ev.shiftKey && !tool) {
      const from = pointerToWorld(ev);
      marquee = { from, to: from };
      svg.setPointerCapture(ev.pointerId);
    } else {
      panState = { start: at, last: at, moved: false, deselectIfClick: true };
      svg.setPointerCapture(ev.pointerId);
    }
  });

  svg.addEventListener("pointermove", (ev) => {
    if (fingers.has(ev.pointerId)) {
      const before = [...fingers.values()].slice(0, 2);
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pinching) {
        const { px, scale, about } = pinched(before as Pinch, [...fingers.values()].slice(0, 2) as Pinch);
        Object.assign(view, panned(view, px, pxPerMm()));
        zoomAbout(pointerToWorld({ clientX: about.x, clientY: about.y }), scale);
        return;
      }
    }
    if (panState) {
      const now = { x: ev.clientX, y: ev.clientY };
      if (!panState.moved) {
        if (!isDrag(panState.start, now)) return;
        panState.moved = true;
        document.body.classList.add("pan-active");
      }
      const { last } = panState;
      Object.assign(view, panned(view, { x: now.x - last.x, y: now.y - last.y }, pxPerMm()));
      panState.last = now;
      setViewBox();
      return;
    }
    if (drawing) {
      drawing.to = snapCorner(pointerToWorld(ev), ev.shiftKey);
      renderOverlay();
      return;
    }
    if (marquee) {
      marquee.to = pointerToWorld(ev);
      renderOverlay();
      return;
    }
    if (!dragState) return;
    if (!dragState.moved) {
      // Until the press becomes a drag nothing moves, so a click can't nudge a
      // piece off its joints or a border off its host.
      if (!isDrag(dragState.startScreen, { x: ev.clientX, y: ev.clientY })) return;
      dragState.moved = true;
      pressDragged = true;
      beginGesture(); // finishDrag commits it
      // Dragging a border directly repositions it: drop its host link so it is
      // free to re-snap (to this or another host) on drop.
      const held = new Set(dragState.uids);
      for (const p of getState().track.pieces) if (held.has(p.uid) && p.host && !held.has(p.host)) detach(p.uid);
    }
    const world = pointerToWorld(ev);
    const dx = world.x - dragState.startPointer.x;
    const dy = world.y - dragState.startPointer.y;
    const updates = new Map<string, Partial<Placed>>();
    for (const uid of dragState.uids) {
      const start = dragState.startPositions.get(uid)!;
      updates.set(uid, { pos: { x: start.x + dx, y: start.y + dy } });
    }
    applyUpdates(updates);
  });

  // If any text is selected here, a press on it would start the browser's own drag of
  // that text, which takes the pointer away from ours.
  svg.addEventListener("dragstart", (ev) => ev.preventDefault());

  svg.addEventListener("pointerup", (ev) => {
    if (svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
    if (!liftFinger(ev.pointerId)) finishPress();
  });
  // The browser can take the pointer away mid-press (a touch turned into a
  // scroll, say) with no pointerup. End it, or a drag's gesture stays open and
  // blocks undo, and a pan goes on following the pointer.
  svg.addEventListener("pointercancel", (ev) => {
    if (liftFinger(ev.pointerId)) return;
    drawing = null; // unfinished, so not part of the room
    marquee = null;
    finishPress();
    renderOverlay();
  });

  // Double-click detaches. The browser never sends `dblclick` here: pressing a
  // piece redraws it, so the element pressed is gone by release. It still counts
  // the presses, so act on the second release, at whatever is under the pointer.
  svg.addEventListener("mouseup", (ev) => {
    if (ev.button !== 0 || ev.detail !== 2 || pressDragged || spaceDown || tool || usingTouch()) return;
    const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".piece[data-uid]");
    if (target) gesture(() => detach(target.getAttribute("data-uid")!));
  });

  svg.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      zoomAbout(pointerToWorld(ev), ev.deltaY > 0 ? 1.1 : 1 / 1.1);
    },
    { passive: false },
  );

  host.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
    pointOnRulers(ev);
    if (!paletteDrag) return;
    // This fires continually, even when the pointer is still.
    const at = heldAt(paletteDrag.defId, pointerToWorld(ev));
    if (at.x === paletteDrag.at?.x && at.y === paletteDrag.at.y) return;
    paletteDrag.at = at;
    renderOverlay();
  });
  host.addEventListener("dragleave", (ev) => {
    if (ev.relatedTarget && host.contains(ev.relatedTarget as Node)) return;
    rulers.point(null);
    if (paletteDrag) paletteDrag.at = null;
    renderOverlay();
  });
  host.addEventListener("drop", (ev) => {
    ev.preventDefault();
    paletteDrag = null;
    const defId = ev.dataTransfer?.getData("application/x-piece");
    if (!defId) return;
    layPiece(newPiece(defId, heldAt(defId, pointerToWorld(ev))));
  });

  // Capture-phase Space handling so a focused toolbar button can't activate
  // before we preventDefault, and so the body cursor flip is immediate.
  window.addEventListener(
    "keydown",
    (ev) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || document.querySelector("dialog[open]")) return;
      if (ev.code === "Space") {
        spaceDown = true;
        document.body.classList.add("pan-ready");
        ev.preventDefault();
      }
    },
    { capture: true },
  );
  window.addEventListener(
    "keyup",
    (ev) => {
      if (ev.code === "Space") {
        spaceDown = false;
        document.body.classList.remove("pan-ready");
      }
    },
    { capture: true },
  );
  // If focus leaves the window mid-pan (alt-tab, dialog) the keyup may never
  // fire — clear armed state so it doesn't get stuck.
  window.addEventListener("keyup", (ev) => {
    if (ev.key.startsWith("Arrow")) finishNudge();
  });
  window.addEventListener("blur", () => {
    finishNudge();
    spaceDown = false;
    document.body.classList.remove("pan-ready");
    document.body.classList.remove("pan-active");
  });

  window.addEventListener("keydown", (ev) => {
    const tag = (ev.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || document.querySelector("dialog[open]")) return;

    const shortcut = historyShortcut(ev);
    if (shortcut) {
      ev.preventDefault();
      if (shortcut === "undo") undo();
      else redo();
      return;
    }
    const edit = editShortcut(ev);
    if (edit && !dragState && !tool) {
      ev.preventDefault(); // it would bookmark the page, or select its text
      finishNudge();
      if (edit === "duplicate") duplicateSelected();
      else selectAll(getState().track.pieces.map((p) => p.uid));
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return; // the browser's: Ctrl+R reloads

    // Track in hand can be turned or banked, but the rest must wait until it is down.
    if (dragState && !/^[rb]$/i.test(ev.key)) return;

    const by = nudgeFor(ev);
    if (by) {
      const inList = (ev.target as Element | null)?.closest?.("#palette");
      if (inList || getState().selected.length === 0) return; // it scrolls
      ev.preventDefault();
      nudge(by);
      return;
    }
    if (ev.key !== "Shift") finishNudge();

    if (ev.key === "f" || ev.key === "F") {
      ev.preventDefault();
      zoomToFit();
      return;
    }

    if (ev.key === "h" || ev.key === "H") {
      toggleTool("heights");
      return;
    }

    if (ev.key === "Escape" && tool) {
      // First drop a rectangle half-drawn, then put the tool down.
      if (drawing) {
        drawing = null;
        renderOverlay();
      } else toggleTool(tool);
      return;
    }

    if (getState().selected.length === 0) return;

    if (ev.key === "Escape") {
      select(null);
    } else if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      deleteSelected();
    } else if (ev.key === "b" || ev.key === "B") {
      bankSelected();
    } else if (ev.key === "r" || ev.key === "R") {
      ev.preventDefault();
      rotateSelected(ev.shiftKey ? -1 : +1);
    }
  });
}

/** Take a finger off the canvas. Returns whether it was moving the view with another.
 *  The last one left goes on moving it, rather than picking up track. */
function liftFinger(id: number): boolean {
  if (!fingers.delete(id) || !pinching) return false;
  if (fingers.size === 1) {
    const [last] = fingers.values();
    panState = { start: last!, last: last!, moved: true, deselectIfClick: false };
  }
  if (fingers.size < 2) pinching = false;
  return true;
}

/** Forget the current press: a second finger shows it was the start of a pinch. */
function abandonPress() {
  drawing = null;
  marquee = null;
  panState = null;
  document.body.classList.remove("pan-active");
  const moved = dragState?.moved;
  dragState = null;
  hoveredUid = null;
  if (moved) cancelGesture();
  selectAll(selectedBefore);
}

/** Select everything wholly inside the box just drawn, besides what already is. */
function finishMarquee() {
  if (!marquee) return;
  const rect = rectBetween(marquee.from, marquee.to);
  marquee = null;
  if (!rect) return;
  const inside = ({ x, y }: Vec) => x >= rect.x && y >= rect.y && x <= rect.x + rect.w && y <= rect.y + rect.h;
  const { track, selected } = getState();
  const caught = track.pieces.filter((p) => worldOutline(p).flat().every(inside)).map((p) => p.uid);
  selectAll([...new Set([...selected, ...caught])]);
}

/** End the current press, whatever it was doing. */
function finishPress() {
  finishMarquee();
  finishDrawing();
  finishPan();
  finishDrag();
}

/** Add the rectangle just drawn to the room, or cut it out, as one undoable
 *  step. */
function finishDrawing() {
  if (!drawing || !isForRoom(tool)) return;
  const op = tool;
  const rect = rectBetween(drawing.from, drawing.to);
  drawing = null;
  if (rect) gesture(() => changeRoom(op, rect));
  else renderOverlay();
}

/** A press on empty canvas that never moved is a click there, which deselects.
 *  One that panned leaves the selection alone. */
function finishPan() {
  if (!panState) return;
  const { moved, deselectIfClick } = panState;
  panState = null;
  document.body.classList.remove("pan-active");
  if (!moved && deselectIfClick) select(null);
}

/** Drop whatever is being dragged: snap it, close any loop, and record the whole
 *  drag as one gesture. */
function finishDrag() {
  // Nothing held: leave the canvas alone. Redrawing on every release would
  // replace a rotation handle mid-click, and the browser then drops the click.
  if (!dragState) return;
  const dropped = dragState.moved ? dragState.uids : null;
  const { ifClick } = dragState;
  dragState = null;
  if (dropped) {
    try {
      trySnap(dropped);
      tryCloseLoops(dropped);
    } finally {
      commitGesture();
    }
  } else if (ifClick) selectAll(ifClick);
  render();
}

function trySnap(droppedUids: string[]) {
  const { pieces } = getState().track;
  const set = new Set(droppedUids);
  const drop = dropSnap(
    pieces.filter((p) => set.has(p.uid)),
    pieces.filter((p) => !set.has(p.uid)),
  );
  if (drop?.kind === "end") applyChainSnap(drop.snap, droppedUids);
  else if (drop?.kind === "slot") applyBorderSnap(drop.snap);
}

/** After a drop has snapped, close any loop the dropped pieces now complete,
 *  if it fits within joint tolerance. The layout settles as a whole, so every
 *  piece that moved (and every new joint) is written back. */
function tryCloseLoops(droppedUids: string[]) {
  const { track } = getState();
  const closed = closeLoops(track, droppedUids);
  const updates = new Map<string, Partial<Placed>>();
  closed.pieces.forEach((after, n) => {
    const before = track.pieces[n]!;
    if (
      after.pos.x !== before.pos.x ||
      after.pos.y !== before.pos.y ||
      after.rotation !== before.rotation ||
      after.mates.some((m, i) => m?.uid !== before.mates[i]?.uid || m?.connectorIdx !== before.mates[i]?.connectorIdx)
    ) {
      updates.set(after.uid, { pos: after.pos, rotation: after.rotation, mates: after.mates });
    }
  });
  if (updates.size > 0) applyUpdates(updates);
}

function applyBorderSnap(snap: BorderSnap) {
  updatePiece(snap.borderUid, {
    pos: { ...snap.pos },
    rotation: snap.rotation,
    host: snap.hostUid,
  });
}

function applyChainSnap(snap: ChainSnap, componentUids: string[]) {
  const updates = new Map<string, Partial<Placed>>();
  for (const uid of componentUids) {
    const piece = getState().track.pieces.find((p) => p.uid === uid);
    if (!piece) continue;
    updates.set(uid, snapped(piece, snap));
  }
  applyUpdates(updates);
  setMate(snap.movingUid, snap.movingIdx, {
    uid: snap.targetUid,
    connectorIdx: snap.targetIdx,
  });
  setMate(snap.targetUid, snap.targetIdx, {
    uid: snap.movingUid,
    connectorIdx: snap.movingIdx,
  });
}

/** Turn the selected piece and everything joined to it. It doesn't snap
 *  afterwards: a piece taken out of a chain still sits against its old
 *  neighbours, and a snap would turn it straight back. */
export function rotateSelected(direction: 1 | -1) {
  const { track, selected } = getState();
  const turned = rotateTogether(track, selected, ROTATE_STEP_DEG * direction);
  const updates = new Map<string, Partial<Placed>>();
  turned.pieces.forEach((after, n) => {
    if (after !== track.pieces[n]) updates.set(after.uid, { pos: after.pos, rotation: after.rotation });
  });
  if (updates.size === 0) return;
  if (dragState) dragState.startPositions = turnedInHand(dragState.startPositions, track.pieces, turned.pieces);
  gesture(() => applyUpdates(updates));
}

function renderRotationHandles(piece: Placed): SVGGElement[] {
  const bb = worldBounds(piece);
  const above = { x: bb.x + bb.w / 2, y: bb.y };
  return [
    makeHandle(above, -1, () => rotateSelected(-1)),
    makeHandle(above, 1, () => rotateSelected(+1)),
    ...(canBank(piece.defId) ? [makeBankHandle(above, piece)] : []),
  ];
}

// A circular arrow, drawn clockwise about the origin. A path rather than ↻,
// which looks different in every system font.
const TURN_ARROW = "M 6 0 A 6 6 0 1 1 3.9 -4.6 M 3.1 -9 L 3.9 -4.6 L -0.6 -4.6";

// Track tilted on a support, seen from the end.
const BANK_ICON = "M -8 5 L 7 -4 M 7 -4 V 6 M -8 5 H 7";

/** A handle to bank a curve or lay it flat, to the right of the rotation ones. */
function makeBankHandle(above: Vec, { uid, banked }: Placed): SVGGElement {
  const title = document.createElementNS(NS, "title");
  title.textContent = banked ? "Lay flat (B)" : "Bank (B)";
  const icon = document.createElementNS(NS, "path");
  icon.setAttribute("d", BANK_ICON);
  const g = makeHandleAt(above, 60, icon, () => gesture(() => toggleBank(uid)));
  g.append(title);
  return g;
}

/** A rotation handle 26 px above a point, to its right (clockwise) or left. */
function makeHandle(above: Vec, direction: 1 | -1, onClick: () => void): SVGGElement {
  const arrow = document.createElementNS(NS, "path");
  arrow.setAttribute("d", TURN_ARROW);
  arrow.setAttribute("transform", `scale(${direction} 1)`); // mirrored to turn back
  return makeHandleAt(above, 20 * direction, arrow, onClick);
}

/** A round button above a piece, so many px to the right of its middle. */
function makeHandleAt(above: Vec, right: number, icon: SVGElement, onClick: () => void): SVGGElement {
  const g = screenGroup(above);
  g.classList.add("rotation-handle");
  const button = document.createElementNS(NS, "g");
  button.setAttribute("transform", `translate(${right} -26)`);
  button.append(makeCircle(15), icon);
  g.appendChild(button);

  g.addEventListener("pointerdown", (ev) => {
    ev.stopPropagation();
  });
  g.addEventListener("click", (ev) => {
    ev.stopPropagation();
    onClick();
  });

  return g;
}
