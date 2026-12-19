import { getState } from "../state/store";
import { renderRoom } from "../canvas/room";
import { roomBounds } from "../layout/room";
import { pngScale } from "./png-scale";
import { renderPiece } from "../canvas/piece";
import drawing from "../drawing.css?raw";

const NS = "http://www.w3.org/2000/svg";

/** Space round the room for its walls, which are drawn outside it, in mm. */
const WALL_MARGIN = 30;

export function exportPng(filename = "track.png") {
  const { track } = getState();
  const room = roomBounds(track.room);
  const x = room.x - WALL_MARGIN;
  const y = room.y - WALL_MARGIN;
  const w = room.w + 2 * WALL_MARGIN;
  const h = room.h + 2 * WALL_MARGIN;
  const pxPerMm = pngScale(w, h);

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("xmlns", NS);
  svg.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
  svg.setAttribute("width", String(w * pxPerMm));
  svg.setAttribute("height", String(h * pxPerMm));

  const style = document.createElementNS(NS, "style");
  style.textContent = drawing;
  svg.appendChild(style);

  for (const el of renderRoom(track.room)) svg.appendChild(el);
  for (const piece of track.pieces) svg.appendChild(renderPiece(piece, false));

  const src = new XMLSerializer().serializeToString(svg);
  const blob = new Blob([src], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * pxPerMm);
    canvas.height = Math.round(h * pxPerMm);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, "image/png");
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    alert("Failed to render SVG for export.");
  };
  img.src = url;
}