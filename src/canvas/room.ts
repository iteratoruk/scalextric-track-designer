import { roomBounds, roomOutline } from "../layout/room";
import type { RoomRect } from "../types";

const NS = "http://www.w3.org/2000/svg";
const MINOR = 100;
const MAJOR = 500;

/** The room as one shape, with a grid measured from its corner and clipped to
 *  it. Each drawing on a page needs its own `clipId`. */
export function renderRoom(room: RoomRect[], clipId = "room-shape"): SVGElement[] {
  const d = roomOutline(room)
    .map((loop) => `M ${loop.map((p) => `${p.x} ${p.y}`).join(" L ")} Z`)
    .join(" ");
  const shape = () => {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    return path;
  };
  const body = shape();
  body.setAttribute("class", "room");
  body.setAttribute("fill-rule", "evenodd");

  const clip = document.createElementNS(NS, "clipPath");
  clip.setAttribute("id", clipId);
  const clipShape = shape();
  clipShape.setAttribute("clip-rule", "evenodd");
  clip.appendChild(clipShape);

  const grid = document.createElementNS(NS, "g");
  grid.setAttribute("class", "grid");
  grid.setAttribute("clip-path", `url(#${clipId})`);
  const { x, y, w, h } = roomBounds(room);
  const line = (x1: number, y1: number, x2: number, y2: number, major: boolean) => {
    const l = document.createElementNS(NS, "line");
    for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) l.setAttribute(k, String(v));
    if (major) l.setAttribute("class", "major");
    grid.appendChild(l);
  };
  for (let at = 0; at <= w; at += MINOR) line(x + at, y, x + at, y + h, at % MAJOR === 0);
  for (let at = 0; at <= h; at += MINOR) line(x, y + at, x + w, y + at, at % MAJOR === 0);

  return [body, clip, grid];
}
