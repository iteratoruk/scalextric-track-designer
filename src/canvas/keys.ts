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
