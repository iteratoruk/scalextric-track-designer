import { onTool, type Tool, toggleTool, zoomBy, zoomToFit } from "../canvas/canvas";
import { canRedo, canUndo, redo, subscribe, undo } from "../state/store";
import { makeIconButton } from "./button";
import { mountHelp } from "./help";

/** The strip of tools down the left: what the pointer does, history, and view. */
export function mountTools(el: HTMLElement) {
  let inHand: Tool = null;
  const select = makeIconButton("select", "Select and move", () => inHand && toggleTool(inHand), "Esc");
  const add = makeIconButton("addRoom", "Add to room", () => toggleTool("add"));
  const cut = makeIconButton("cutRoom", "Cut out of room", () => toggleTool("remove"));
  const heights = makeIconButton("heights", "Set heights", () => toggleTool("heights"), "H");
  const showTool = (tool: typeof inHand) => {
    inHand = tool;
    select.setAttribute("aria-pressed", String(tool === null));
    add.setAttribute("aria-pressed", String(tool === "add"));
    cut.setAttribute("aria-pressed", String(tool === "remove"));
    heights.setAttribute("aria-pressed", String(tool === "heights"));
  };
  showTool(null);
  onTool(showTool);

  const undoButton = makeIconButton("undo", "Undo", undo, "Ctrl+Z");
  const redoButton = makeIconButton("redo", "Redo", redo, "Ctrl+Shift+Z");
  const showHistory = () => {
    undoButton.disabled = !canUndo();
    redoButton.disabled = !canRedo();
  };
  showHistory();
  subscribe(showHistory);

  const openHelp = mountHelp();
  el.replaceChildren(
    group(select, add, cut, heights),
    group(undoButton, redoButton),
    group(
      makeIconButton("zoomIn", "Zoom in", () => zoomBy(1.25)),
      makeIconButton("zoomOut", "Zoom out", () => zoomBy(1 / 1.25)),
      makeIconButton("fit", "Zoom to fit", zoomToFit, "F"),
      makeIconButton("help", "Shortcuts", openHelp),
    ),
  );
}

function group(...buttons: HTMLButtonElement[]): HTMLDivElement {
  const div = document.createElement("div");
  div.append(...buttons);
  return div;
}
