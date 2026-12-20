import { getDef } from "../catalogue";
import { canBank } from "../layout/banking";
import { checksOf } from "../layout/checks";
import { CAR_CLEARANCE } from "../layout/crossings";
import { freeEnds } from "../layout/ends";
import type { Circuit } from "../layout/laps";
import { FINE_ROOM_GRID_MM, ROOM_GRID_MM } from "../layout/room";
import { describePiece } from "../palette/pieces";
import type { Placed, RoomRect, Track } from "../types";

/** What the status bar suggests, given the tool in hand and the piece selected. */
export function hintFor({ tool, selected, touch = false, several = 0, newRoom = false }: {
  tool: RoomRect["op"] | "heights" | null;
  selected: Placed | null;
  touch?: boolean;
  /** How many pieces are selected, if more than one. */
  several?: number;
  /** Whether the room is still the one a new layout starts with. */
  newRoom?: boolean;
}): string {
  if (several > 1)
    return touch
      ? `${several} pieces selected. Drag one to move them all.`
      : `${several} pieces selected. Drag, R, Ctrl+D and Delete work on them all. Shift+click adds or removes one.`;
  if (touch) return touchHint(tool, selected, newRoom);
  if (tool === "heights")
    return "Click a joint to set its height. Track slopes evenly to the next one set, or down to the floor. Esc when you're done.";
  if (tool) {
    return `${roomHint(tool, newRoom)} Corners snap to ${ROOM_GRID_MM} mm, or ${FINE_ROOM_GRID_MM} mm with Shift. Esc when you're done.`;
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

function roomHint(op: RoomRect["op"], newRoom: boolean): string {
  if (op === "remove") return "Drag out a rectangle to cut out of the room.";
  return newRoom
    ? "Drag out a rectangle past the walls to add to the room, or inside them for a smaller room."
    : "Drag out a rectangle past the walls to add to the room.";
}

/** The same for someone with no keyboard, who has buttons for what can be done. */
function touchHint(tool: RoomRect["op"] | "heights" | null, selected: Placed | null, newRoom: boolean): string {
  if (tool === "heights") return "Tap a joint to set its height. Tap the arrow when you're done.";
  if (tool) return `${roomHint(tool, newRoom)} Tap the arrow when you're done.`;
  if (!selected) return "Tap a piece in the list to add it, or drag it onto the plan. Pinch to zoom.";
  const { title } = describePiece(getDef(selected.defId));
  const open = freeEnds(selected).length > 0;
  return `${title} selected.${open ? " Tap another in the list to join it on." : ""}`;
}

/** What is wrong with the heights, if anything, for the status bar. */
export function heightWarnings(track: Track): string {
  const { heights, crossings } = checksOf(track);
  const low = crossings.filter((c) => c.clear < CAR_CLEARANCE - 0.5);
  const overlaps = low.filter((c) => c.clear <= 0).length;
  const tight = low.length - overlaps;
  const steep = heights.steep.length;
  return [
    ...(steep ? [`${steep} piece${steep === 1 ? "" : "s"} too steep`] : []),
    ...(tight ? [`${tight} crossing${tight === 1 ? "" : "s"} too low for a car`] : []),
    ...(overlaps ? [`${overlaps} overlap${overlaps === 1 ? "" : "s"}`] : []),
  ].join(", ");
}

const metres = (mm: number) => `${(mm / 1000).toFixed(2)} m`;

/** A circuit's lane lengths, longest first, and what to say before and after them. */
export function describeLanes({ lanes, swaps }: Circuit): { before: string; lengths: string[]; after: string } {
  const lengths = lanes.map((l) => metres(l.length));
  if (swaps) return { before: "Lanes swap:", lengths, after: "every two laps" };
  if (lanes.length === 1) return { before: "One lane", lengths, after: "" };
  const difference = Math.round(lanes[0]!.length - lanes.at(-1)!.length);
  return { before: "Lanes", lengths, after: difference === 0 ? "(equal)" : `(${difference} mm difference)` };
}

export function laneSentence(circuit: Circuit): string {
  const { before, lengths, after } = describeLanes(circuit);
  return [before, lengths.join(" and "), after].filter(Boolean).join(" ");
}
