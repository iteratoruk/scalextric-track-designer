import { getDef } from "../catalogue";
import { FINE_ROOM_GRID_MM, ROOM_GRID_MM } from "../layout/room";
import { describePiece } from "../palette/pieces";
import type { Placed, RoomRect } from "../types";

/** What the status bar suggests, given the tool in hand and the piece selected. */
export function hintFor({ tool, selected }: { tool: RoomRect["op"] | null; selected: Placed | null }): string {
  if (tool) {
    const what = tool === "add" ? "add to the room" : "cut out of the room";
    return `Drag out a rectangle to ${what}. Corners snap to ${ROOM_GRID_MM} mm, or ${FINE_ROOM_GRID_MM} mm with Shift. Esc when you're done.`;
  }
  if (!selected) return "Drag a piece from the list to lay it. Drag empty floor to move the view, and scroll to zoom.";

  const { title } = describePiece(getDef(selected.defId));
  if (selected.host) return `${title} selected. Delete removes it. Drag it to put it somewhere else.`;
  const joined = selected.mates.some((m) => m !== null);
  return [
    `${title} selected.`,
    joined ? "R turns it and everything joined to it." : "R turns it.",
    "Delete removes it.",
    ...(joined ? ["Double-click frees it."] : []),
  ].join(" ");
}
