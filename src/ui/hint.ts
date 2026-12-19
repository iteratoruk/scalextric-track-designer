import { getDef } from "../catalogue";
import { canBank } from "../layout/banking";
import { CAR_CLEARANCE, crossings } from "../layout/crossings";
import { heightsOf } from "../layout/heights";
import { FINE_ROOM_GRID_MM, ROOM_GRID_MM } from "../layout/room";
import { describePiece } from "../palette/pieces";
import type { Placed, RoomRect, Track } from "../types";

/** What the status bar suggests, given the tool in hand and the piece selected. */
export function hintFor({ tool, selected }: { tool: RoomRect["op"] | "heights" | null; selected: Placed | null }): string {
  if (tool === "heights")
    return "Click a joint to set its height. Track slopes evenly to the next one set, or down to the floor. Esc when you're done.";
  if (tool) {
    const what = tool === "add" ? "add to the room" : "cut out of the room";
    return `Drag out a rectangle to ${what}. Corners snap to ${ROOM_GRID_MM} mm, or ${FINE_ROOM_GRID_MM} mm with Shift. Esc when you're done.`;
  }
  if (!selected) return "Drag a piece from the list to lay it. Drag empty floor to move the view, and scroll to zoom.";

  const { title } = describePiece(getDef(selected.defId));
  if (selected.host) return `${title} selected. Delete removes it. Drag it to put it somewhere else.`;
  const joined = selected.mates.some((m) => m !== null);
  return [
    `${title}${selected.banked ? ", banked," : ""} selected.`,
    joined ? "R turns it and everything joined to it." : "R turns it.",
    ...(canBank(selected.defId) ? [selected.banked ? "B lays it flat." : "B banks it."] : []),
    "Delete removes it.",
    ...(joined ? ["Double-click frees it."] : []),
  ].join(" ");
}

/** What is wrong with the heights, if anything, for the status bar. */
export function heightWarnings(track: Track): string {
  const heights = heightsOf(track);
  const low = crossings(track, heights).filter((c) => c.clear < CAR_CLEARANCE - 0.5);
  const overlaps = low.filter((c) => c.clear <= 0).length;
  const tight = low.length - overlaps;
  const steep = heights.steep.length;
  return [
    ...(steep ? [`${steep} piece${steep === 1 ? "" : "s"} too steep`] : []),
    ...(tight ? [`${tight} crossing${tight === 1 ? "" : "s"} too low for a car`] : []),
    ...(overlaps ? [`${overlaps} overlap${overlaps === 1 ? "" : "s"}`] : []),
  ].join(", ");
}
