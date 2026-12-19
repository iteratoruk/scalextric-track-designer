import { roomBounds, wallLengths } from "../layout/room";
import type { RoomRect, Vec } from "../types";
import { onScreen } from "./overlay";

const NS = "http://www.w3.org/2000/svg";

/** How far outside the room each is drawn, in px. The overall size goes further
 *  out, clear of any walls labelled along the same side. */
const OVERALL_PX = 34;
const WALL_PX = 17;

const PX_PER_CHARACTER = 8;

const describe = (mm: number) => `${mm.toLocaleString("en-GB")} mm`;

/** The room's size, as on a measured plan: its width along the top and height
 *  down the left, and the length of any other wall with space for its label. */
export function renderDimensions(room: RoomRect[], pxPerMm: number): SVGElement[] {
  const { x, y, w, h } = roomBounds(room);
  const overall = [
    { length: w, middle: { x: x + w / 2, y }, outward: { x: 0, y: -1 } },
    { length: h, middle: { x, y: y + h / 2 }, outward: { x: -1, y: 0 } },
  ].map(({ length, middle, outward }) => {
    const g = beside(middle, outward, OVERALL_PX, pxPerMm);
    const half = (length * pxPerMm) / 2;
    const line = document.createElementNS(NS, "path");
    line.setAttribute("d", `M ${-half} 0 H ${half} M ${-half} -6 V 6 M ${half} -6 V 6`);
    g.append(line, label(length, -7));
    return g;
  });
  const walls = wallLengths(room)
    .filter(({ length }) => length * pxPerMm > (describe(length).length + 1) * PX_PER_CHARACTER)
    .map(({ length, middle, outward }) => {
      const g = beside(middle, outward, WALL_PX, pxPerMm);
      g.append(label(length, 5));
      return g;
    });
  return [...overall, ...walls];
}

/** A group in screen px, centred this far out from a point on a wall. It runs
 *  along the wall, turned to read upwards beside an upright one. */
function beside(at: Vec, outward: Vec, px: number, pxPerMm: number): SVGGElement {
  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", "dimension");
  const turn = outward.x === 0 ? "" : " rotate(-90)";
  g.setAttribute("transform", `${onScreen(at, pxPerMm)} translate(${outward.x * px} ${outward.y * px})${turn}`);
  return g;
}

function label(mm: number, y: number): SVGTextElement {
  const text = document.createElementNS(NS, "text");
  text.setAttribute("y", String(y));
  text.textContent = describe(mm);
  return text;
}
