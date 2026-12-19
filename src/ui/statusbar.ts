import { onRoomTool } from "../canvas/canvas";
import { openLoops } from "../layout/closure";
import { openEnds } from "../layout/ends";
import { misfits } from "../layout/fit";
import { getState, subscribe } from "../state/store";
import type { RoomRect } from "../types";
import { hintFor } from "./hint";

export function mountStatusbar(el: HTMLElement) {
  const hint = document.createElement("span");
  hint.className = "hint";
  const loops = document.createElement("span");
  loops.className = "warning";
  const fit = document.createElement("span");
  fit.className = "warning";
  const counts = document.createElement("span");
  el.replaceChildren(hint, fit, loops, counts);

  let tool: RoomRect["op"] | null = null;
  const refresh = () => {
    const { track, selectedUid } = getState();
    hint.textContent = hintFor({ tool, selected: track.pieces.find((p) => p.uid === selectedUid) ?? null });
    const open = openLoops(track).length;
    loops.textContent = open === 0 ? "" : `${open} loop${open === 1 ? "" : "s"} nearly closed`;
    const out = misfits(track).length;
    fit.textContent = out === 0 ? "" : `${out} piece${out === 1 ? " doesn't" : "s don't"} fit in the room`;
    const free = track.pieces.flatMap(openEnds).length;
    const pieces = track.pieces.length;
    counts.textContent = `${pieces} piece${pieces === 1 ? "" : "s"}, ${free} free end${free === 1 ? "" : "s"}`;
  };
  refresh();
  subscribe(refresh);
  onRoomTool((t) => {
    tool = t;
    refresh();
  });
}
