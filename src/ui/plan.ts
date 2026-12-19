import { catalogue } from "../catalogue";
import { centroid } from "../catalogue/shape";
import type { Rect } from "../layout/bounds";
import { pictureBounds } from "../layout/fit";
import { wallLengths } from "../layout/room";
import { describePiece } from "../palette/pieces";
import type { PieceDef, Placed, Track, Vec } from "../types";

// What goes on a printed plan, and how it fits the paper.

/** One kind of piece in the list. Its key is also printed on each such piece on
 *  the plan: part numbers would be too small to read there, and two pieces that
 *  come as a pair can share one. */
export type ListEntry = { key: string; kind: string; def: PieceDef; code: string; title: string; size: string; count: number };

/** What a piece is listed as. Banked curves are apart from flat ones, as they need
 *  supports. */
export const kindOf = ({ defId, banked }: Placed): string => (banked ? `${defId} banked` : defId);

/** The pieces a layout uses, in palette order: track numbered, borders lettered. */
export function pieceList(pieces: Placed[]): { track: ListEntry[]; borders: ListEntry[] } {
  const used = new Map<string, number>();
  for (const p of pieces) used.set(kindOf(p), (used.get(kindOf(p)) ?? 0) + 1);
  const entries = (defs: PieceDef[], key: (i: number) => string) =>
    defs
      .flatMap((def) => [{ def, kind: def.id, how: "" }, { def, kind: `${def.id} banked`, how: ", banked" }])
      .filter(({ kind }) => used.has(kind))
      .map(({ def, kind, how }, i) => {
        const { code, title, size } = describePiece(def);
        return { key: key(i), kind, def, code, title: title + how, size, count: used.get(kind)! };
      });
  return {
    track: entries(catalogue.filter((d) => !d.borderFor), (i) => String(i + 1)),
    borders: entries(catalogue.filter((d) => d.borderFor), (i) => String.fromCharCode(65 + i)),
  };
}

/** The middle of a piece, in its local frame, on the piece itself even where it
 *  bends. */
export function keyPoint(def: PieceDef): Vec {
  if (!def.arc) {
    if (def.connectors.length > 2) return { x: 0, y: 0 }; // where its two roads cross
    return centroid(def.outline[0]!);
  }
  const { centreRadius, angleDeg } = def.arc;
  const radii = def.outline.flat().map((p) => Math.hypot(p.x, p.y - centreRadius));
  const r = (Math.min(...radii) + Math.max(...radii)) / 2;
  const a = (angleDeg * Math.PI) / 360;
  return { x: r * Math.sin(a), y: centreRadius - r * Math.cos(a) };
}

/** The space for the drawing on an A4 page, in mm of paper: the page less its
 *  10 mm margins and the heading. print.css lays the page out to match. */
const AREAS = {
  landscape: { w: 277, h: 170 },
  portrait: { w: 190, h: 257 },
} as const;

/** Paper kept clear above and to the left for the room's size, in mm. */
const DIMENSIONS = 14;

/** The same below and to the right, if the room has walls labelled there. */
const WALL_LABELS = 8;

/** Space round the room for its walls, which are drawn outside it, in mm. */
const WALL_MARGIN = 30;

export type PlanSheet = {
  orientation: keyof typeof AREAS;
  /** Real mm to each mm of paper. Whole, so that it can be used with a ruler. */
  scale: number;
  area: { w: number; h: number };
  /** What the drawing shows, in room coordinates. */
  view: Rect;
};

/** An A4 page showing the whole layout, turned whichever way shows it larger. */
export function planSheet(track: Track): PlanSheet {
  const all = pictureBounds(track);
  const w = all.w + 2 * WALL_MARGIN;
  const h = all.h + 2 * WALL_MARGIN;
  const margins = DIMENSIONS + (wallLengths(track.room).length > 0 ? WALL_LABELS : 0);
  const scaleOn = (area: { w: number; h: number }) =>
    Math.ceil(Math.max(w / (area.w - margins), h / (area.h - margins)));
  const orientation = scaleOn(AREAS.portrait) < scaleOn(AREAS.landscape) ? "portrait" : "landscape";
  const area = AREAS[orientation];
  const scale = scaleOn(area);
  const view = { w: area.w * scale, h: area.h * scale };
  const spare = { x: view.w - margins * scale - w, y: view.h - margins * scale - h };
  return {
    orientation,
    scale,
    area,
    view: {
      x: all.x - WALL_MARGIN - DIMENSIONS * scale - spare.x / 2,
      y: all.y - WALL_MARGIN - DIMENSIONS * scale - spare.y / 2,
      ...view,
    },
  };
}
