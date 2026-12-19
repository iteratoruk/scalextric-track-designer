import type { Connector, Vec } from "../types";
import { cut, rectangle } from "./shape";
import { RAIL_WIDTH, TRACK_WIDTH } from "./track";

// Pieces are drawn as plain shapes, each with a class that says what it is. How
// each class looks is in src/drawing.css, for the canvas and the PNG alike.

const NS = "http://www.w3.org/2000/svg";

function shape(tag: string, attrs: Record<string, string | number>, cls: string): SVGElement {
  const el = document.createElementNS(NS, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.setAttribute("class", cls);
  return el;
}

export const path = (d: string, cls: string) => shape("path", { d }, cls);

export const polygon = (pts: Vec[], cls: string) =>
  path(`M ${pts.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`, cls);

/** The rectangle between two opposite corners. */
export const box = (x0: number, y0: number, x1: number, y1: number, cls: string) =>
  polygon(rectangle(x0, y0, x1, y1), cls);

export const circle = (cx: number, cy: number, r: number, cls: string) => shape("circle", { cx, cy, r }, cls);

/** Lanes along these paths. A lane is one broad rail with the slot cut along its
 *  middle, which leaves a rail showing either side. Where lanes cross, all the
 *  slots lie over all the rails. */
export function lanes(paths: string[]): SVGElement[] {
  return [...paths.map((d) => path(d, "rail")), ...paths.map((d) => path(d, "slot"))];
}

/** The line across each end of a piece, where it meets the next. */
export function seams(connectors: Connector[]): SVGElement[] {
  return connectors.map(({ pos, angle, singleLane }) => {
    const a = (angle * Math.PI) / 180;
    const reach = singleLane ? TRACK_WIDTH / 4 : TRACK_WIDTH / 2;
    const across = { x: -Math.sin(a) * reach, y: Math.cos(a) * reach };
    return path(`M ${pos.x - across.x} ${pos.y - across.y} L ${pos.x + across.x} ${pos.y + across.y}`, "seam");
  });
}

/** How wide each yellow stripe is, and each black gap, measured along the track. */
const STRIPE = 16;

/** Yellow and black hatching over the strip between a lane's path and the track's
 *  edge at +W/2. The stripes run at 45°, up to the right. */
export function hatchBeside(lane: Vec[]): SVGElement[] {
  const edge = TRACK_WIDTH / 2;
  const clear = RAIL_WIDTH / 2 + 1; // from the middle of the lane
  const top = lane.map((p) => ({ x: p.x, y: p.y + clear }));
  const ground = [...top, { x: top[top.length - 1]!.x, y: edge }, { x: top[0]!.x, y: edge }];

  // Along a stripe x + y is constant, so each one is the ground between two
  // values of it. The lane never slopes as steeply, so that is one piece.
  const across = (p: Vec) => p.x + p.y;
  const start = Math.min(...ground.map(across));
  const end = Math.max(...ground.map(across));
  const stripes: SVGElement[] = [];
  for (let at = start; at < end; at += 2 * STRIPE) {
    const stripe = cut(cut(ground, (p) => across(p) - at), (p) => at + STRIPE - across(p));
    if (stripe.length > 2) stripes.push(polygon(stripe, "hatch"));
  }
  return [polygon(ground, "hatch-ground"), ...stripes];
}

/** Yellow and black chevrons across the whole track between two points along it,
 *  pointing towards +x. */
export function chevrons(x0: number, x1: number): SVGElement[] {
  const half = TRACK_WIDTH / 2;
  const overlap = 0.5; // so that no line shows where a stripe's two arms meet
  const stripes: SVGElement[] = [];
  for (const side of [-1, 1]) {
    const arm = rectangle(x0, side * half, x1, -side * overlap);
    const along = (p: Vec) => p.x + side * p.y;
    for (let at = x0; at < x1 + half; at += 2 * STRIPE) {
      const stripe = cut(cut(arm, (p) => along(p) - at), (p) => at + STRIPE - along(p));
      if (stripe.length > 2) stripes.push(polygon(stripe, "hatch"));
    }
  }
  return [box(x0, -half, x1, half, "hatch-ground"), ...stripes];
}
