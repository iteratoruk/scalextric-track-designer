import { renderDimensions } from "../canvas/dimensions";
import { renderTrack } from "../canvas/layers";
import { renderRoom } from "../canvas/room";
import { rotate } from "../canvas/snap";
import { getDef } from "../catalogue";
import { checksOf } from "../layout/checks";
import type { Joint } from "../layout/heights";
import { roomBounds } from "../layout/room";
import { availability } from "../palette/pieces";
import { makeThumb } from "../palette/thumb";
import { box } from "../state/box";
import { getState } from "../state/store";
import type { Placed, Track } from "../types";
import { laneSentence } from "./hint";
import { isEmpty, shoppingLines, shoppingList, type ShoppingLine } from "./shopping";
import { keyPoint, kindOf, pieceList, planSheet, type ListEntry, type PlanSheet } from "./plan";

const NS = "http://www.w3.org/2000/svg";

/** CSS px to each mm of paper. */
const PX_PER_MM = 96 / 25.4;

/** Scale of the pictures in the list, at which the longest piece is 20 mm. */
const PICTURE_SCALE = 30;

/** How big a key is, in mm of track: as large as fits between the slots, or on
 *  the sand. Where that would be huge on paper, `KEY_PAPER_MM` limits it. */
const KEY_MM = { track: 60, border: 44 };
const KEY_PAPER_MM = 4;
const HEIGHT_PAPER_MM = 3;

/** Print the layout's plan and piece list instead of the app, however printing is
 *  started. The browser's print window is also what saves it as a PDF. */
export function mountPrinting() {
  let restore = () => {};
  window.addEventListener("beforeprint", () => {
    restore(); // in case the last print never said it had finished
    const { track } = getState();
    const sheet = planSheet(track);
    const plan = document.createElement("div");
    plan.id = "plan";
    plan.className = sheet.orientation;
    const paper = document.createElement("style");
    paper.textContent = `@page { size: A4 ${sheet.orientation}; margin: 0; }`;
    plan.append(paper, planPage(track, sheet));
    if (track.pieces.length > 0) plan.append(listPage(track), ...[shoppingPage(track)].filter((p) => p !== null));
    document.body.append(plan);

    const title = document.title;
    document.title = track.name; // the browser suggests it as the PDF's name
    restore = () => {
      plan.remove();
      document.title = title;
      restore = () => {};
    };
  });
  window.addEventListener("afterprint", () => restore());
}

function planPage(track: Track, { scale, area, view }: PlanSheet): HTMLElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
  svg.style.width = `${area.w}mm`;
  svg.style.height = `${area.h}mm`;
  const { track: pieces, borders } = pieceList(track.pieces);
  const keys = new Map([...pieces, ...borders].map((e) => [e.kind, e.key]));
  const raised = checksOf(track).heights.joints.filter((j) => Math.round(j.height) > 0);
  svg.append(
    ...renderRoom(track.room, "plan-room-shape"),
    ...renderTrack(track),
    ...track.pieces.map((p) => renderKey(p, keys.get(kindOf(p))!, scale)),
    ...raised.map((j) => renderHeight(j, scale)),
    ...renderDimensions(track.room, PX_PER_MM / scale),
  );
  const { w, h } = roomBounds(track.room);
  const lanes = checksOf(track).circuits.map((c) => `, ${laneSentence(c).replace(/^./, (l) => l.toLowerCase())}`).join("");
  return page(track.name, `Room ${mm(w)} × ${mm(h)} mm${lanes}${raised.length > 0 ? ", heights in mm in blue" : ""}`, `Scale 1:${scale} on A4`, svg);
}

function renderKey(piece: Placed, key: string, scale: number): SVGTextElement {
  const def = getDef(piece.defId);
  const at = rotate(keyPoint(def), piece.rotation);
  const size = Math.min(def.borderFor ? KEY_MM.border : KEY_MM.track, KEY_PAPER_MM * scale);
  const text = document.createElementNS(NS, "text");
  text.setAttribute("class", def.borderFor ? "key border" : "key");
  text.setAttribute("x", String(piece.pos.x + at.x));
  // Half a capital's height down, since browsers differ on centring text.
  text.setAttribute("y", String(piece.pos.y + at.y + size * 0.35));
  text.setAttribute("font-size", String(size));
  text.textContent = key;
  return text;
}

/** How high a raised joint is, beside it. */
function renderHeight({ at, height }: Joint, scale: number): SVGTextElement {
  const size = HEIGHT_PAPER_MM * scale;
  const text = document.createElementNS(NS, "text");
  text.setAttribute("class", "height");
  text.setAttribute("x", String(at.x));
  text.setAttribute("y", String(at.y + size * 0.35));
  text.setAttribute("font-size", String(size));
  text.textContent = String(Math.round(height));
  return text;
}

function listPage(track: Track): HTMLElement {
  const { track: pieces, borders } = pieceList(track.pieces);
  const lists = element("div", "lists");
  if (pieces.length > 0) lists.append(listOf("Track", pieces, "key"));
  if (borders.length > 0) lists.append(listOf("Borders", borders, "key border"));
  return page(track.name, "Keys match the plan", "Counts are single pieces, not packs", lists);
}

/** What to buy for the layout, if anything. */
function shoppingPage(track: Track): HTMLElement | null {
  const owned = box.owned();
  const shopping = shoppingList(track.pieces, owned);
  if (isEmpty(shopping)) return null;
  const { buy, find, note } = shoppingLines(shopping);
  const lists = element("div", "to-buy");
  if (buy.length > 0) lists.append(shoppingTable("To buy", buy));
  if (find.length > 0) lists.append(shoppingTable("To find second-hand", find));
  if (note) lists.append(element("p", "", note));
  return page(track.name, "Shopping list", owned.size > 0 ? "Allows for the track in your box" : "Assumes you own no track yet", lists);
}

function listOf(heading: string, entries: ListEntry[], keyClass: string): HTMLElement {
  const section = element("section");
  const table = element("table");
  const total = entries.reduce((n, e) => n + e.count, 0);
  table.append(
    ...entries.map(({ key, def, code, title, size, count }) => {
      const row = element("tr");
      const picture = element("td", "thumb");
      picture.append(makeThumb(def, PX_PER_MM / PICTURE_SCALE));
      const badge = element("td");
      badge.append(element("span", keyClass, key));
      row.append(
        badge,
        picture,
        element("td", "code", code),
        element("td", "name", title + availability(def)),
        element("td", "size", size),
        element("td", "count", String(count)),
      );
      return row;
    }),
  );
  section.append(element("h2", "", `${heading}, ${total} ${total === 1 ? "piece" : "pieces"}`), table);
  return section;
}

function shoppingTable(heading: string, lines: ShoppingLine[]): HTMLElement {
  const section = element("section");
  const table = element("table");
  table.append(
    ...lines.map(({ count, code, title, detail }) => {
      const row = element("tr");
      const name = element("td", "name", title);
      name.append(element("span", "detail", detail));
      row.append(element("td", "code", code), name, element("td", "count", `${count} ×`));
      return row;
    }),
  );
  section.append(element("h2", "", heading), table);
  return section;
}

function page(title: string, left: string, right: string, content: Element): HTMLElement {
  const section = element("section", "page");
  const header = element("header");
  header.append(element("h1", "", title), element("span", "", left), element("span", "", right));
  section.append(header, content);
  return section;
}

const mm = (n: number) => n.toLocaleString("en-GB");

function element(tag: string, cls = "", text = ""): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
