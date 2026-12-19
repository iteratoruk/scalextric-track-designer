import type { PieceDef } from "../types";

const NS = "http://www.w3.org/2000/svg";

/** A picture of one piece. Pictures shown together should share a scale, so that
 *  they show the pieces' relative sizes. */
export function makeThumb(def: PieceDef, pxPerMm: number): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  const pad = 4;
  const { x, y, w, h } = def.bbox;
  svg.setAttribute("width", String((w + 2 * pad) * pxPerMm));
  svg.setAttribute("height", String((h + 2 * pad) * pxPerMm));
  svg.setAttribute("viewBox", `${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`);

  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", "piece");
  for (const el of def.render()) g.appendChild(el);
  svg.appendChild(g);
  return svg;
}
