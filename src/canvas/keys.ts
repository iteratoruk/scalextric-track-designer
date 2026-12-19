type KeyPress = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

/** Ctrl/Cmd+Z undoes; Ctrl/Cmd+Shift+Z, or Ctrl+Y, redoes. Cmd+Y is left alone,
 *  as it opens the browser's history on a Mac. */
export function historyShortcut(ev: KeyPress): "undo" | "redo" | null {
  if (ev.altKey || !(ev.ctrlKey || ev.metaKey)) return null;
  const key = ev.key.toLowerCase(); // Shift and Caps Lock both give "Z"
  if (key === "z") return ev.shiftKey ? "redo" : "undo";
  if (key === "y" && ev.ctrlKey && !ev.shiftKey) return "redo";
  return null;
}

/** Ctrl/Cmd+D duplicates, and Ctrl/Cmd+A selects everything. */
export function editShortcut(ev: KeyPress): "duplicate" | "selectAll" | null {
  if (ev.altKey || ev.shiftKey || !(ev.ctrlKey || ev.metaKey)) return null;
  const key = ev.key.toLowerCase();
  return key === "d" ? "duplicate" : key === "a" ? "selectAll" : null;
}

/** How far an arrow key moves track, in mm: 10, or 1 with Shift. */
export function nudgeFor(ev: KeyPress): { x: number; y: number } | null {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return null;
  const step = ev.shiftKey ? 1 : 10;
  switch (ev.key) {
    case "ArrowLeft": return { x: -step, y: 0 };
    case "ArrowRight": return { x: step, y: 0 };
    case "ArrowUp": return { x: 0, y: -step };
    case "ArrowDown": return { x: 0, y: step };
    default: return null;
  }
}
