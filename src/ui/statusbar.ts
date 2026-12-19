import { onRoomTool } from "../canvas/canvas";
import { openLoops } from "../layout/closure";
import { getState, subscribe } from "../state/store";
import type { RoomRect } from "../types";
import { hintFor } from "./hint";

export function mountStatusbar(el: HTMLElement) {
  const hint = document.createElement("span");
  hint.className = "hint";
  const loops = document.createElement("span");
  loops.className = "warning";
  const counts = document.createElement("span");
  el.replaceChildren(hint, loops, counts);

  let tool: RoomRect["op"] | null = null;
  const refresh = () => {
    const { track, selectedUid } = getState();
    hint.textContent = hintFor({ tool, selected: track.pieces.find((p) => p.uid === selectedUid) ?? null });
    const open = openLoops(track).length;
    loops.textContent = open === 0 ? "" : `${open} loop${open === 1 ? "" : "s"} nearly closed`;
    const free = track.pieces.flatMap((p) => p.mates).filter((m) => !m).length;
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
