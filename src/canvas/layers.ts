import { getDef } from "../catalogue";
import { crossings, drawingOrder, sidesOf } from "../layout/crossings";
import { heightsOf } from "../layout/heights";
import type { Placed, Track } from "../types";
import { renderPiece } from "./piece";

const NS = "http://www.w3.org/2000/svg";

/** All the track, lowest first, with a shadow beside any that passes over other
 *  track, so that it shows which is on top. */
export function renderTrack(track: Track, selectedUid: string | null = null): SVGElement[] {
  const heights = heightsOf(track);
  const crossed = crossings(track, heights);
  const over = new Set(crossed.filter((c) => c.clear > 0).map((c) => c.upper));
  return drawingOrder(track, heights, crossed, selectedUid).flatMap((piece) => {
    const drawn = renderPiece(piece, piece.uid === selectedUid);
    return over.has(piece.uid) ? [renderShadow(piece), drawn] : [drawn];
  });
}

function renderShadow({ defId, pos, rotation }: Placed): SVGElement {
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", sidesOf(getDef(defId)).map(([a, b]) => `M ${a.x} ${a.y} L ${b.x} ${b.y}`).join(" "));
  path.setAttribute("transform", `translate(${pos.x} ${pos.y}) rotate(${rotation})`);
  path.setAttribute("class", "overhead-shadow");
  return path;
}
