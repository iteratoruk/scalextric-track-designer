import "./drawing.css";
import { mountCanvas, onRoomTool } from "./canvas/canvas";
import { FINE_ROOM_GRID_MM, ROOM_GRID_MM } from "./layout/room";
import { mountPalette } from "./palette/palette";
import { mountToolbar } from "./ui/toolbar";
import { getState, subscribe } from "./state/store";
import { openLoops } from "./layout/closure";

const canvasHost = document.getElementById("canvas-host")!;
const palette = document.getElementById("palette")!;
const toolbar = document.getElementById("toolbar")!;
const statusbar = document.getElementById("statusbar")!;

mountCanvas(canvasHost);
mountPalette(palette);
mountToolbar(toolbar);

const hint = document.createElement("span");
const usualHint =
  "Drag pieces from palette · Click select · Drag chain to move · ↺/↻ or R / Shift+R to rotate · Delete · Double-click detach · Ctrl+Z undo · Esc deselect · Drag empty canvas to pan · Wheel zoom · F fit";
hint.textContent = usualHint;
onRoomTool((tool) => {
  const what = tool === "add" ? "to add to the room" : "to cut out of the room";
  hint.textContent = tool
    ? `Drag out a rectangle ${what} · Corners snap to ${ROOM_GRID_MM} mm, or ${FINE_ROOM_GRID_MM} mm with Shift · Space-drag pan · Esc to finish`
    : usualHint;
});

const stats = document.createElement("span");
stats.style.marginLeft = "auto";

statusbar.replaceChildren(hint, stats);

function refreshStats() {
  const { track } = getState();
  let free = 0;
  for (const p of track.pieces) {
    for (const m of p.mates) if (!m) free++;
  }
  const open = openLoops(track).length;
  const loops = open === 0 ? "" : ` · ${open} open loop${open === 1 ? "" : "s"}`;
  stats.textContent = `${track.pieces.length} pieces · ${free} free ends${loops}`;
}
refreshStats();
subscribe(refreshStats);