import type { PieceDef, Connector } from "../types";
import { HAIRPIN_INNER_SLOT, SLOT_OFFSET, TRACK_WIDTH } from "./track";

const NS = "http://www.w3.org/2000/svg";

const W = TRACK_WIDTH;
const BORDER = 0;         // border strip width (mm); kerbs ship as separate accessories
const RAIL_OFFSET = 2;    // rail offset from each slot (mm)

interface CurveOptions {
  id: string;
  name: string;
  /** Radius of the line its ends join on, in mm: the centre line of a full-width
   *  bend, which reaches W/2 either side of it. */
  centreRadius: number;
  /** Arc angle in degrees. */
  angleDeg: number;
  /** Where each slot runs, in mm outward from that line. Defaults to the two
   *  slots of ordinary track. */
  slots?: number[];
  /** How far the body reaches outward from that line. Defaults to W/2; 0 leaves
   *  only the inner half of the bend. */
  outward?: number;
}

export function makeCurve(opts: CurveOptions): PieceDef {
  const { id, name, centreRadius: R, angleDeg } = opts;
  const slots = opts.slots ?? [SLOT_OFFSET, -SLOT_OFFSET];
  const outward = opts.outward ?? W / 2;
  const ANG = (angleDeg * Math.PI) / 180;
  const Ro = R + outward;
  const Ri = R - W / 2;
  const Rbo = Ro - BORDER / 2;
  const Rbi = R - W / 2 + BORDER / 2;
  const sin = Math.sin(ANG);
  const cos = Math.cos(ANG);

  const conn0: Connector = { pos: { x: 0, y: 0 }, angle: 180 };
  const conn1: Connector = { pos: { x: R * sin, y: R * (1 - cos) }, angle: angleDeg };

  function arcStroke(r: number, cls: string, width?: number): SVGPathElement {
    const path = document.createElementNS(NS, "path");
    path.setAttribute(
      "d",
      `M 0 ${R - r} A ${r} ${r} 0 0 1 ${r * sin} ${R - r * cos}`,
    );
    path.setAttribute("class", cls);
    if (width !== undefined) path.setAttribute("stroke-width", String(width));
    return path;
  }

  return {
    id,
    name,
    connectors: [conn0, conn1],
    arc: { centreRadius: R, angleDeg },
    bbox: { x: 0, y: -outward, w: Ro * sin, h: outward + R - Ri * cos },
    render() {
      const oStart = { x: 0, y: -outward };
      const iStart = { x: 0, y: +W / 2 };
      const oEnd = { x: Ro * sin, y: R - Ro * cos };
      const iEnd = { x: Ri * sin, y: R - Ri * cos };

      const body = document.createElementNS(NS, "path");
      body.setAttribute(
        "d",
        [
          `M ${oStart.x} ${oStart.y}`,
          `L ${iStart.x} ${iStart.y}`,
          `A ${Ri} ${Ri} 0 0 1 ${iEnd.x} ${iEnd.y}`,
          `L ${oEnd.x} ${oEnd.y}`,
          `A ${Ro} ${Ro} 0 0 0 ${oStart.x} ${oStart.y}`,
          `Z`,
        ].join(" "),
      );
      body.setAttribute("class", "body");

      const borderOuter = arcStroke(Rbo, "border", BORDER);
      const borderInner = arcStroke(Rbi, "border", BORDER);

      const lanes = slots.flatMap((out) => [
        arcStroke(R + out + RAIL_OFFSET, "rail"),
        arcStroke(R + out - RAIL_OFFSET, "rail"),
        arcStroke(R + out, "slot"),
      ]);

      return [body, borderOuter, borderInner, ...lanes];
    },
  };
}

// R1 outer 214, inner 58, centre-line 136 mm.
export const c8202: PieceDef = makeCurve({
  id: "c8202-r1-curve",
  name: "C8202 R1 Curve (45°)",
  centreRadius: 136,
  angleDeg: 45,
});

// R1 half-angle: 8 pieces make a 180° hairpin (same as 4 × C8202).
export const c8278: PieceDef = makeCurve({
  id: "c8278-r1-half-curve",
  name: "C8278 R1 Half Curve (22.5°)",
  centreRadius: 136,
  angleDeg: 22.5,
});

// R2 outer 370, inner 214, centre-line 292 mm.
export const c8206: PieceDef = makeCurve({
  id: "c8206-r2-curve",
  name: "C8206 R2 Curve (45°)",
  centreRadius: 292,
  angleDeg: 45,
});

// R2 half-angle: 8 pieces make a 180° hairpin.
export const c8234: PieceDef = makeCurve({
  id: "c8234-r2-half-curve",
  name: "C8234 R2 Half Curve (22.5°)",
  centreRadius: 292,
  angleDeg: 22.5,
});

// R3 outer 526, inner 370, centre-line 448 mm. Only ships as a 22.5° half-curve.
export const c8204: PieceDef = makeCurve({
  id: "c8204-r3-curve",
  name: "C8204 R3 Curve (22.5°)",
  centreRadius: 448,
  angleDeg: 22.5,
});

// R4 outer 682, inner 526, centre-line 604 mm. Only ships as a 22.5° half-curve.
export const c8235: PieceDef = makeCurve({
  id: "c8235-r4-curve",
  name: "C8235 R4 Curve (22.5°)",
  centreRadius: 604,
  angleDeg: 22.5,
});

// C7017 R3 Single-Lane Inner Curve — the inner half of an R3 bend (370 to 448 mm,
// 78 mm wide), carrying its inner slot alone. It joins on the R3 centre line, its
// outer edge, so that slot runs on from the inner slot of two-lane track. Size
// and position from the official Track Designer model and layouts; the
// track-sections sheet gives only the radius and angle.
export const c7017: PieceDef = makeCurve({
  id: "c7017-r3-single-lane",
  name: "C7017 R3 Single Lane Inner (22.5°)",
  centreRadius: 448,
  angleDeg: 22.5,
  slots: [-SLOT_OFFSET],
  outward: 0,
});

// C8201 R1 Hairpin — R1 radius, 90° per piece (2 pieces = 180° hairpin). Both
// slots run towards the outside of the bend, so it is entered and left through
// the C8246 chicanes.
export const c8201: PieceDef = makeCurve({
  id: "c8201-r1-hairpin",
  name: "C8201 R1 Hairpin (90°)",
  centreRadius: 136,
  angleDeg: 90,
  slots: [SLOT_OFFSET, -HAIRPIN_INNER_SLOT],
});
