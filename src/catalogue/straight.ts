import type { PieceDef, Connector } from "../types";
import { HAIRPIN_INNER_SLOT, SLOT_OFFSET, TRACK_WIDTH } from "./track";

const NS = "http://www.w3.org/2000/svg";

const W = TRACK_WIDTH;
const BORDER = 0;
const RAIL_OFFSET = 2;

const BORDER_CENTRE = W / 2 - BORDER / 2;

interface StraightOptions {
  id: string;
  name: string;
  /** Length along the long axis, in mm. */
  length: number;
  /** For a C8246 chicane: the end at which its lanes are closed up. */
  narrowEnd?: 0 | 1;
}

export function makeStraight(opts: StraightOptions): PieceDef {
  const { id, name, length: LEN } = opts;
  // On a chicane the outer slot runs straight, and the other closes up to it.
  const inner0 = opts.narrowEnd === 0 ? HAIRPIN_INNER_SLOT : SLOT_OFFSET;
  const inner1 = opts.narrowEnd === 1 ? HAIRPIN_INNER_SLOT : SLOT_OFFSET;

  const conn0: Connector = { pos: { x: 0, y: 0 }, angle: 180 };
  const conn1: Connector = { pos: { x: LEN, y: 0 }, angle: 0 };

  return {
    id,
    name,
    connectors: [conn0, conn1],
    bbox: { x: 0, y: -W / 2, w: LEN, h: W },
    render() {
      const body = document.createElementNS(NS, "rect");
      body.setAttribute("x", "0");
      body.setAttribute("y", String(-W / 2));
      body.setAttribute("width", String(LEN));
      body.setAttribute("height", String(W));
      body.setAttribute("class", "body");

      const borderTop = strokeLine(0, -BORDER_CENTRE, LEN, -BORDER_CENTRE, "border", BORDER);
      const borderBot = strokeLine(0, BORDER_CENTRE, LEN, BORDER_CENTRE, "border", BORDER);

      const lane = (y0: number, y1: number) => [
        lanePath(LEN, y0 - RAIL_OFFSET, y1 - RAIL_OFFSET, "rail"),
        lanePath(LEN, y0 + RAIL_OFFSET, y1 + RAIL_OFFSET, "rail"),
        lanePath(LEN, y0, y1, "slot"),
      ];

      return [
        body,
        borderTop, borderBot,
        ...lane(-SLOT_OFFSET, -SLOT_OFFSET),
        ...lane(inner0, inner1),
      ];
    },
  };
}

/** A slot or rail from one end to the other, sweeping across in an S if its
 *  offset changes, as on the real chicane. */
function lanePath(len: number, y0: number, y1: number, cls: string): SVGPathElement {
  const path = document.createElementNS(NS, "path");
  const mid = len / 2;
  path.setAttribute(
    "d",
    y0 === y1 ? `M 0 ${y0} L ${len} ${y1}` : `M 0 ${y0} C ${mid} ${y0} ${mid} ${y1} ${len} ${y1}`,
  );
  path.setAttribute("class", cls);
  return path;
}

function strokeLine(
  x1: number, y1: number, x2: number, y2: number,
  cls: string, width?: number,
): SVGLineElement {
  const l = document.createElementNS(NS, "line");
  l.setAttribute("x1", String(x1));
  l.setAttribute("x2", String(x2));
  l.setAttribute("y1", String(y1));
  l.setAttribute("y2", String(y2));
  l.setAttribute("class", cls);
  if (width !== undefined) l.setAttribute("stroke-width", String(width));
  return l;
}

// C8205 Standard Straight — 350 mm.
export const c8205: PieceDef = makeStraight({
  id: "c8205-straight",
  name: "C8205 Standard Straight",
  length: 350,
});

// C8505 Extra Long Straight — 584 mm (= 1 × C8205 + 3 × C8236).
export const c8505: PieceDef = makeStraight({
  id: "c8505-extra-long-straight",
  name: "C8505 Extra Long Straight",
  length: 584,
});

// C8222 Half Straight — 175 mm (= 1/2 of C8205).
export const c8222: PieceDef = makeStraight({
  id: "c8222-half-straight",
  name: "C8222 Half Straight",
  length: 175,
});

// C8200 Quarter Straight — 87 mm.
export const c8200: PieceDef = makeStraight({
  id: "c8200-quarter-straight",
  name: "C8200 Quarter Straight",
  length: 87,
});

// C8236 Short Straight — 78 mm.
export const c8236: PieceDef = makeStraight({
  id: "c8236-short-straight",
  name: "C8236 Short Straight",
  length: 78,
});

// C8246 Sideswipes — the handed pair of chicanes that lead into and out of the
// C8201 hairpin, whose slots both run towards the outside of the bend. The slot
// on that side runs straight through; the other sweeps across to join it. For a
// bend turning right, narrowing leads in and expanding leads out; turned end for
// end, they swap jobs and serve a bend turning left.
export const c8246Narrow: PieceDef = makeStraight({
  id: "c8246-sideswipe-narrowing",
  name: "C8246 Sideswipe (narrowing)",
  length: 350,
  narrowEnd: 1,
});

export const c8246Expand: PieceDef = makeStraight({
  id: "c8246-sideswipe-expanding",
  name: "C8246 Sideswipe (expanding)",
  length: 350,
  narrowEnd: 0,
});
