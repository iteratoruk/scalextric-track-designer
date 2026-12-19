import type { Placed } from "../types";
import { getDef } from "../catalogue";
import { TRACK_WIDTH } from "../catalogue/track";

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
  if (piece.banked) g.append(renderBanking(getDef(piece.defId).arc!));
  return g;
}

/** How far in from the outer edge the marks for banking reach: short of the lanes. */
const BANK_MARK = 24;
const BANK_MARK_EVERY_DEG = 4.5;

/** Banking, shown as a map shows a slope: a line along the top of it, with strokes
 *  pointing down. */
function renderBanking({ centreRadius: R, angleDeg }: { centreRadius: number; angleDeg: number }): SVGPathElement {
  const outer = R + TRACK_WIDTH / 2;
  const at = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${r * Math.sin(a)} ${R - r * Math.cos(a)}`;
  };
  const strokes = Array.from({ length: Math.round(angleDeg / BANK_MARK_EVERY_DEG) }, (_, i) => {
    const deg = (i + 0.5) * BANK_MARK_EVERY_DEG;
    return `M ${at(outer, deg)} L ${at(outer - BANK_MARK, deg)}`;
  });
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", `M ${at(outer - 3, 0)} A ${outer - 3} ${outer - 3} 0 0 1 ${at(outer - 3, angleDeg)} ${strokes.join(" ")}`);
  path.setAttribute("class", "banking");
  return path;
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
