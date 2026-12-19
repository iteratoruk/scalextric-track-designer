import type { PieceDef, Connector } from "../types";
import { lane, LEFT, MIDDLE, RIGHT } from "./lane";
import { lanes, path, seams } from "./draw";
import { bend } from "./shape";
import { HAIRPIN_INNER_SLOT, SLOT_OFFSET, TRACK_WIDTH } from "./track";

const W = TRACK_WIDTH;

interface CurveOptions {
  id: string;
  name: string;
  /** Radius of a full-width bend's centre line, in mm. It reaches W/2 either side. */
  centreRadius: number;
  /** Arc angle in degrees. */
  angleDeg: number;
  /** Where each slot runs, in mm outward from that line. Defaults to the two
   *  slots of ordinary track. */
  slots?: number[];
  /** Only the inner half of the bend, with its one lane. */
  innerLaneOnly?: true;
  /** Can be put on banking supports, which are made for R2 and R3. */
  bankable?: true;
}

export function makeCurve(opts: CurveOptions): PieceDef {
  const { id, name, centreRadius: R, angleDeg } = opts;
  const single = opts.innerLaneOnly;
  const slots = single ? [-SLOT_OFFSET] : (opts.slots ?? [SLOT_OFFSET, -SLOT_OFFSET]);
  const outward = single ? 0 : W / 2;
  const join = single ? R - SLOT_OFFSET : R; // radius of the line its ends join on
  const ANG = (angleDeg * Math.PI) / 180;
  const Ro = R + outward;
  const Ri = R - W / 2;
  const sin = Math.sin(ANG);
  const cos = Math.cos(ANG);

  const width = single ? { singleLane: true as const } : {};
  const conn0: Connector = { pos: { x: 0, y: R - join }, angle: 180, ...width };
  const conn1: Connector = { pos: { x: join * sin, y: R - join * cos }, angle: angleDeg, ...width };

  const arcAt = (r: number) => `M 0 ${R - r} A ${r} ${r} 0 0 1 ${r * sin} ${R - r * cos}`;

  const running = slots.map((out) => lane(arcAt(R + out), (R + out) * ANG, single ? MIDDLE : out > 0 ? LEFT : RIGHT));

  return {
    id,
    name,
    connectors: [conn0, conn1],
    lanes: running,
    arc: { centreRadius: R, angleDeg },
    ...(opts.bankable ? { bankable: true } : {}),
    bbox: { x: 0, y: -outward, w: Ro * sin, h: outward + R - Ri * cos },
    outline: [bend(R, Ro, Ri, angleDeg)],
    render() {
      return [
        path(bendOutline(R, Ro, Ri, ANG), "body"),
        ...lanes(running.map((l) => l.path)),
        ...seams([conn0, conn1]),
      ];
    },
  };
}

/** The outline of a bend between two radii, about a centre at (0, R). */
export function bendOutline(R: number, outer: number, inner: number, sweep: number): string {
  const at = (r: number) => `${r * Math.sin(sweep)} ${R - r * Math.cos(sweep)}`;
  return [
    `M 0 ${R - outer}`,
    `L 0 ${R - inner}`,
    `A ${inner} ${inner} 0 0 1 ${at(inner)}`,
    `L ${at(outer)}`,
    `A ${outer} ${outer} 0 0 0 0 ${R - outer}`,
    `Z`,
  ].join(" ");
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
  bankable: true,
});

// R2 half-angle: 8 pieces make a 180° hairpin.
export const c8234: PieceDef = makeCurve({
  id: "c8234-r2-half-curve",
  name: "C8234 R2 Half Curve (22.5°)",
  centreRadius: 292,
  angleDeg: 22.5,
  bankable: true,
});

// R3 outer 526, inner 370, centre-line 448 mm. Only ships as a 22.5° half-curve.
export const c8204: PieceDef = makeCurve({
  id: "c8204-r3-curve",
  name: "C8204 R3 Curve (22.5°)",
  centreRadius: 448,
  angleDeg: 22.5,
  bankable: true,
});

// R4 outer 682, inner 526, centre-line 604 mm. Only ships as a 22.5° half-curve.
export const c8235: PieceDef = makeCurve({
  id: "c8235-r4-curve",
  name: "C8235 R4 Curve (22.5°)",
  centreRadius: 604,
  angleDeg: 22.5,
});

// C7017 R3 Single-Lane Inner Curve — the inner half of an R3 bend (370 to 448 mm,
// 78 mm wide), carrying its inner slot alone, which runs on from one slot of
// two-lane track. Size
// and position from the official Track Designer model and layouts; the
// track-sections sheet gives only the radius and angle.
export const c7017: PieceDef = makeCurve({
  id: "c7017-r3-single-lane",
  name: "C7017 R3 Single Lane Inner (22.5°)",
  centreRadius: 448,
  angleDeg: 22.5,
  innerLaneOnly: true,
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
