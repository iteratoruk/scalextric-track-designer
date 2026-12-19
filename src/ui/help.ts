import { makeButton } from "./button";

const SHORTCUTS: [does: string, how: string][] = [
  ["Add a piece", "Drag it from the list, or press Enter on it"],
  ["Select a piece", "Click it"],
  ["Deselect", "Esc, or click empty floor"],
  ["Move a piece and all it is joined to", "Drag it"],
  ["Turn them", "R, or Shift+R to turn back"],
  ["Free a piece from its neighbours", "Double-click it"],
  ["Delete a piece", "Delete or Backspace"],
  ["Undo", "Ctrl+Z"],
  ["Redo", "Ctrl+Shift+Z or Ctrl+Y"],
  ["Move the view", "Drag empty floor, or hold Space and drag anywhere"],
  ["Zoom", "Scroll"],
  ["Zoom to fit", "F"],
  ["Draw the room in 10 mm steps", "Hold Shift"],
];

/** The list of shortcuts, as a dialog. Returns what opens it. */
export function mountHelp(): () => void {
  const dialog = document.createElement("dialog");
  dialog.className = "help";
  dialog.setAttribute("aria-labelledby", "help-title");
  const title = document.createElement("h2");
  title.id = "help-title";
  title.textContent = "Shortcuts";
  const list = document.createElement("dl");
  for (const [does, how] of SHORTCUTS) {
    const dt = document.createElement("dt");
    dt.textContent = does;
    const dd = document.createElement("dd");
    dd.textContent = how;
    list.append(dt, dd);
  }
  dialog.append(title, list, makeButton("Close", () => dialog.close()));
  // A click on the backdrop counts as one on the dialog.
  dialog.addEventListener("click", (ev) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (ev.clientX < left || ev.clientX > right || ev.clientY < top || ev.clientY > bottom) dialog.close();
  });
  document.body.appendChild(dialog);
  return () => dialog.showModal();
}
