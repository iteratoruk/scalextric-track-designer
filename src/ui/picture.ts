import { getDef } from "../catalogue";
import { pictureBounds, worldOutline } from "../layout/fit";
import { roomOutline } from "../layout/room";
import type { Track, Vec } from "../types";

const NS = "http://www.w3.org/2000/svg";

/** A small picture of a layout: the room, with the shapes of the track in it.
 *  Markings would be too small to see, so it leaves them out. */
export function layoutPicture(track: Track): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "picture");
  svg.setAttribute("aria-hidden", "true");
  const { x, y, w, h } = pictureBounds(track);
  svg.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
  const add = (shapes: Vec[][], cls: string) => {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", shapes.map((s) => `M ${s.map((p) => `${Math.round(p.x)} ${Math.round(p.y)}`).join(" L ")} Z`).join(" "));
    path.setAttribute("class", cls);
    svg.append(path);
  };
  const isBorder = (defId: string) => getDef(defId).borderFor !== undefined;
  add(roomOutline(track.room), "floor");
  add(track.pieces.filter((p) => isBorder(p.defId)).flatMap(worldOutline), "borders");
  add(track.pieces.filter((p) => !isBorder(p.defId)).flatMap(worldOutline), "track");
  return svg;
}
