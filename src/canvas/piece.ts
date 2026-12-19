import type { Placed } from "../types";
import { getDef } from "../catalogue";

const NS = "http://www.w3.org/2000/svg";

export function renderPiece(piece: Placed, selected: boolean): SVGGElement {
  const parts = getDef(piece.defId).render();
  const g = document.createElementNS(NS, "g");
  g.setAttribute("class", selected ? "piece selected" : "piece");
  g.setAttribute(
    "transform",
    `translate(${piece.pos.x} ${piece.pos.y}) rotate(${piece.rotation})`,
  );
  g.setAttribute("data-uid", piece.uid);
  if (selected) g.append(...halo(parts, "halo-edge"), ...halo(parts, "halo"));
  g.append(...parts);
  return g;
}

/** Copies of a piece's solid parts, to stroke from behind it. Only the outside of
 *  the stroke shows, so together they outline the piece, whatever its shape, and
 *  hide none of its markings. */
function halo(parts: SVGElement[], cls: string): SVGElement[] {
  return parts
    .filter((el) => /^(body|housing|kerb-(?!guide))/.test(el.getAttribute("class")!))
    .map((el) => {
      const copy = el.cloneNode() as SVGElement;
      copy.setAttribute("class", cls);
      return copy;
    });
}
