import { version } from "../../package.json";
import { makeButton } from "./button";
import { makeDialog } from "./dialog";

const SHORTCUTS: [does: string, how: string][] = [
  ["Add a piece", "Drag it from the list, or press Enter on it to join it to the one selected"],
  ["Select a piece", "Click it"],
  ["Select several", "Shift+click each, or Shift+drag a box round them"],
  ["Select everything", "Ctrl+A"],
  ["Duplicate what is selected", "Ctrl+D"],
  ["Deselect", "Esc, or click empty floor"],
  ["Move a piece and all it is joined to", "Drag it"],
  ["Nudge it", "Arrow keys for 10 mm, with Shift for 1 mm"],
  ["Turn them", "R, or Shift+R to turn back"],
  ["Free a piece from its neighbours", "Double-click it"],
  ["Bank an R2 or R3 curve, or lay it flat", "B"],
  ["Set how high joints are", "H, then click a joint"],
  ["Delete a piece", "Delete or Backspace"],
  ["Undo", "Ctrl+Z"],
  ["Redo", "Ctrl+Shift+Z or Ctrl+Y"],
  ["Move the view", "Drag empty floor, or hold Space and drag anywhere"],
  ["Zoom", "Scroll"],
  ["Zoom to fit", "F"],
  ["By touch, add a piece", "Tap it in the list, or drag it onto the plan"],
  ["By touch, move the view and zoom", "Pinch, or drag with two fingers"],
  ["Draw the room in 10 mm steps", "Hold Shift"],
];

/** The list of shortcuts, as a dialog. Returns what opens it. */
export function mountHelp(): () => void {
  const dialog = makeDialog("help", "Shortcuts");
  const list = document.createElement("dl");
  for (const [does, how] of SHORTCUTS) {
    const dt = document.createElement("dt");
    dt.textContent = does;
    const dd = document.createElement("dd");
    dd.textContent = how;
    list.append(dt, dd);
  }
  const closeButton = makeButton("Close", () => dialog.close());
  closeButton.className = "main";
  const about = document.createElement("p");
  about.className = "about";
  about.textContent = `Version ${version}`;
  dialog.append(list, about, closeButton);
  return () => dialog.showModal();
}
