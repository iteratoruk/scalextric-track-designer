import { addFromPalette, carryFromPalette, dropFromPalette, setPaletteDrag } from "../canvas/canvas";
import { isDrag } from "../canvas/drag";
import { onTouchChange, usingTouch } from "../canvas/touch";
import { catalogue } from "../catalogue";
import { getState, subscribe } from "../state/store";
import type { PieceDef } from "../types";
import { icon } from "../ui/icons";
import { availability, describePiece, matches, pieceGroups, usedCounts } from "./pieces";
import { makeThumb } from "./thumb";

/** Every picture is at this scale, so they show the pieces' relative sizes. The
 *  longest piece, at 584 mm, sets it. */
const THUMB_PX_PER_MM = 0.14;

export function mountPalette(el: HTMLElement) {
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Find by name or number";
  search.setAttribute("aria-label", "Find a piece");
  const find = document.createElement("label");
  find.className = "find";
  find.append(icon("search"), search);

  const help = document.createElement("div");
  help.className = "palette-help";
  const how = span("");
  const showHow = () => (how.textContent = usingTouch() ? "Tap or drag to add a piece" : "Drag a piece onto the plan");
  showHow();
  onTouchChange(showHow);
  help.append(how, span("Size, number used"));

  const list = document.createElement("div");
  list.className = "palette-list";
  const groups = pieceGroups(catalogue).map(({ title, defs }) => {
    const section = document.createElement("section");
    const heading = document.createElement("h2");
    heading.textContent = title;
    const items = defs.map((def) => ({ def, ...makeItem(def) }));
    section.append(heading, ...items.map((i) => i.row));
    return { section, items };
  });
  const none = document.createElement("p");
  none.className = "palette-none";
  none.textContent = "No pieces match. Try a part number, like C8206, or a word, like curve.";
  none.hidden = true;
  list.append(...groups.map((g) => g.section), none);
  el.replaceChildren(find, help, list);

  search.addEventListener("input", () => {
    for (const { section, items } of groups) {
      for (const { def, row } of items) row.hidden = !matches(def, search.value);
      section.hidden = items.every((i) => i.row.hidden);
    }
    none.hidden = groups.some((g) => !g.section.hidden);
    list.scrollTop = 0;
  });

  const showCounts = () => {
    const used = usedCounts(getState().track.pieces);
    for (const { def, count, row } of groups.flatMap((g) => g.items)) {
      const n = String(used.get(def.id) ?? 0);
      if (count.textContent === n) continue; // this runs on every move of a drag
      count.textContent = n;
      count.classList.toggle("used", n !== "0");
      const { code, title, size } = describePiece(def);
      row.setAttribute("aria-label", `${title}, ${code}${availability(def)}, ${size}, ${n} used. Press Enter to add one.`);
    }
  };
  showCounts();
  subscribe(showCounts);
}

function makeItem(def: PieceDef): { row: HTMLElement; count: HTMLElement } {
  const { code, title, size } = describePiece(def);
  // Not a <button>, which Firefox won't let you drag.
  const row = document.createElement("div");
  row.className = "palette-item";
  row.draggable = true;
  row.tabIndex = 0;
  row.setAttribute("role", "button");

  const thumb = span("", "thumb");
  thumb.appendChild(makeThumb(def, THUMB_PX_PER_MM));
  const label = span("", "label");
  label.append(span(title), span(code + availability(def), "code"));
  const count = span("", "count");
  row.append(thumb, label, span(size, "size"), count);

  row.addEventListener("dragstart", (ev) => {
    if (!ev.dataTransfer) return;
    ev.dataTransfer.setData("application/x-piece", def.id);
    ev.dataTransfer.effectAllowed = "copy";
    ev.dataTransfer.setDragImage(thumb, thumb.clientWidth / 2, thumb.clientHeight / 2);
    setPaletteDrag(def.id);
  });
  row.addEventListener("dragend", () => setPaletteDrag(null));
  row.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") addFromPalette(def.id);
  });

  carryByFinger(row, thumb, def);

  return { row, count };
}

/** How far above the finger a piece is carried, so that it can be seen (px). */
const ABOVE_FINGER = 50;

/** Add a piece with a tap, or carry it onto the plan. Browsers only drag for a mouse.
 *  A swipe along the list scrolls it: the browser then takes the press away. */
function carryByFinger(row: HTMLElement, thumb: HTMLElement, def: PieceDef) {
  let press: { id: number; from: { x: number; y: number }; picture: HTMLElement | null } | null = null;
  const letGo = () => {
    press?.picture?.remove();
    press = null;
  };
  row.addEventListener("pointerdown", (ev) => {
    row.draggable = ev.pointerType === "mouse"; // or holding still would start the browser's own drag
    if (ev.pointerType === "mouse" || press) return;
    press = { id: ev.pointerId, from: { x: ev.clientX, y: ev.clientY }, picture: null };
  });
  row.addEventListener("pointermove", (ev) => {
    if (press?.id !== ev.pointerId) return;
    if (!press.picture) {
      if (!isDrag(press.from, { x: ev.clientX, y: ev.clientY })) return;
      press.picture = thumb.cloneNode(true) as HTMLElement;
      press.picture.className = "carried";
      document.body.append(press.picture);
    }
    const at = { clientX: ev.clientX, clientY: ev.clientY - ABOVE_FINGER };
    press.picture.hidden = carryFromPalette(def.id, at);
    press.picture.style.left = `${at.clientX}px`;
    press.picture.style.top = `${at.clientY}px`;
  });
  row.addEventListener("pointerup", (ev) => {
    if (press?.id !== ev.pointerId) return;
    const carried = press.picture !== null;
    letGo();
    if (carried) dropFromPalette();
    else addFromPalette(def.id);
  });
  row.addEventListener("pointercancel", (ev) => {
    if (press?.id !== ev.pointerId) return;
    letGo();
    setPaletteDrag(null);
  });
  row.addEventListener("contextmenu", (ev) => {
    if (usingTouch()) ev.preventDefault(); // a long press
  });
}

function span(text: string, cls?: string): HTMLSpanElement {
  const el = document.createElement("span");
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
