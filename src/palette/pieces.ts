import type { PieceDef, Placed } from "../types";

// What the palette says about each piece. All of it follows from the catalogue,
// so a new piece is listed, grouped and searchable with nothing more to fill in.

const GROUPS = ["Straights", "Curves", "Crossings", "Single lane", "Digital", "Borders"] as const;

function groupOf(def: PieceDef): (typeof GROUPS)[number] {
  if (def.borderFor) return "Borders";
  if (def.connectors.some((c) => c.singleLane)) return "Single lane";
  if (def.digital) return "Digital";
  if (def.connectors.length > 2) return "Crossings";
  return def.arc ? "Curves" : "Straights";
}

export function pieceGroups(defs: PieceDef[]): { title: string; defs: PieceDef[] }[] {
  return GROUPS.map((title) => ({ title, defs: defs.filter((d) => groupOf(d) === title) }));
}

/** A piece's part number, its name without the number or angle, and its size:
 *  the angle of a bend, or the length of anything else. */
export function describePiece(def: PieceDef): { code: string; title: string; size: string } {
  const [code = "", ...words] = def.name.split(" ");
  return {
    code,
    title: words.join(" ").replace(/ \([\d.]+°\)$/, ""),
    size: def.arc ? `${def.arc.angleDeg}°` : `${def.bbox.w} mm`,
  };
}

/** What to add after a piece's number or name: whether it is for Digital alone, if
 *  its group doesn't say so, and whether it is no longer sold. */
export const availability = (def: PieceDef) =>
  (def.digital && groupOf(def) !== "Digital" ? ", Digital only" : "") + (def.discontinued ? ", discontinued" : "");

/** Whether a piece's number, name or kind contains every word of a search. */
export function matches(def: PieceDef, query: string): boolean {
  const shape = def.arc && !def.borderFor ? "curve" : "";
  // Single-lane track can go anywhere, but a pit lane is what most look for it for.
  const use = groupOf(def) === "Single lane" ? "pit lane" : "";
  const text = `${def.name} ${shape} ${use} ${groupOf(def)}${availability(def)}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

/** How many of each piece a layout uses, by def id. */
export function usedCounts(pieces: Placed[]): Map<string, number> {
  const used = new Map<string, number>();
  for (const { defId } of pieces) used.set(defId, (used.get(defId) ?? 0) + 1);
  return used;
}
