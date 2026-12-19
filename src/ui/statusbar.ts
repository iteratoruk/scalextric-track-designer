import { onTool, type Tool } from "../canvas/canvas";
import { checksOf } from "../layout/checks";
import { openEnds } from "../layout/ends";
import { gestureOpen, getState, subscribe } from "../state/store";
import { heightWarnings, hintFor } from "./hint";

export function mountStatusbar(el: HTMLElement) {
  const hint = document.createElement("span");
  hint.className = "hint";
  const loops = document.createElement("span");
  loops.className = "warning";
  const fit = document.createElement("span");
  fit.className = "warning";
  const height = document.createElement("span");
  height.className = "warning";
  const counts = document.createElement("span");
  el.replaceChildren(hint, fit, loops, height, counts);

  let tool: Tool = null;
  const refresh = () => {
    const { track, selectedUid } = getState();
    hint.textContent = hintFor({ tool, selected: track.pieces.find((p) => p.uid === selectedUid) ?? null });
    const checks = checksOf(track);
    const open = checks.openLoops.length;
    loops.textContent = open === 0 ? "" : `${open} loop${open === 1 ? "" : "s"} nearly closed`;
    const out = checks.misfits.length;
    fit.textContent = out === 0 ? "" : `${out} piece${out === 1 ? " doesn't" : "s don't"} fit in the room`;
    // Track in hand passes over everything on its way, so wait until it is down.
    if (!gestureOpen()) height.textContent = heightWarnings(track);
    const free = track.pieces.flatMap(openEnds).length;
    const pieces = track.pieces.length;
    counts.textContent = `${pieces} piece${pieces === 1 ? "" : "s"}, ${free} free end${free === 1 ? "" : "s"}`;
  };
  refresh();
  subscribe(refresh);
  onTool((t) => {
    tool = t;
    refresh();
  });
}
