import { lanesShown, onTool, showLanes, type Tool } from "../canvas/canvas";
import { onTouchChange, usingTouch } from "../canvas/touch";
import { checksOf } from "../layout/checks";
import { openEnds } from "../layout/ends";
import { isUntouched } from "../layout/room";
import { gestureOpen, getState, subscribe } from "../state/store";
import { circuitToShow } from "../layout/laps";
import { describeLanes, heightWarnings, hintFor } from "./hint";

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
  const lanes = document.createElement("button");
  lanes.type = "button";
  lanes.className = "lanes";
  lanes.title = "Show which lane is which on the plan";
  lanes.addEventListener("click", () => {
    showLanes(!lanesShown());
    refresh();
  });
  const circuits = document.createElement("span");
  el.replaceChildren(hint, fit, loops, height, circuits, lanes, counts);

  let tool: Tool = null;
  const refresh = () => {
    const { track, selected, selectedUid } = getState();
    hint.textContent = hintFor({ tool, newRoom: isUntouched(track.room, track.pieces.length > 0), touch: usingTouch(), several: selected.length, selected: track.pieces.find((p) => p.uid === selectedUid) ?? null });
    const checks = checksOf(track);
    const open = checks.openLoops.length;
    loops.textContent = open === 0 ? "" : `${open} loop${open === 1 ? "" : "s"} nearly closed`;
    const out = checks.misfits.length;
    fit.textContent = out === 0 ? "" : `${out} piece${out === 1 ? " doesn't" : "s don't"} fit in the room`;
    // Track in hand passes over everything on its way, so wait until it is down.
    if (!gestureOpen()) height.textContent = heightWarnings(track);
    const circuit = circuitToShow(checks.circuits, selectedUid);
    const several = checks.circuits.length > 1;
    circuits.textContent = several && !circuit ? `${checks.circuits.length} circuits: select track for its lanes` : "";
    lanes.hidden = !circuit;
    lanes.setAttribute("aria-pressed", String(lanesShown()));
    if (circuit) {
      const { before, lengths, after } = describeLanes(circuit);
      lanes.replaceChildren(
        `${before} `,
        ...lengths.flatMap((text, i) => {
          const length = document.createElement("span");
          length.className = `lane-${Math.min(i, 1)}`;
          length.textContent = text;
          return i === 0 ? [length] : [" and ", length];
        }),
        ` ${after}`,
      );
    }
    const free = track.pieces.flatMap(openEnds).length;
    const pieces = track.pieces.length;
    counts.textContent = `${pieces} piece${pieces === 1 ? "" : "s"}, ${free} free end${free === 1 ? "" : "s"}`;
  };
  refresh();
  subscribe(refresh);
  onTouchChange(refresh);
  onTool((t) => {
    tool = t;
    refresh();
  });
}
