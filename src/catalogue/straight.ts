import type { PieceDef, Connector, Vec } from "../types";
import { laneThrough, LEFT, RIGHT } from "./lane";
import { box, hatchBeside, lanes, seams } from "./draw";
import { rectangle } from "./shape";
import { edgesBetween, HAIRPIN_INNER_SLOT, SLOT_OFFSET, smooth, TRACK_WIDTH } from "./track";

const W = TRACK_WIDTH;
const SWERVE_POINTS = 24; // enough for a smooth curve at any zoom

interface StraightOptions {
  id: string;
  name: string;
  /** Length along the long axis, in mm. */
  length: number;
  /** For a C8246 chicane: the end at which its lanes are closed up. */
  narrowEnd?: 0 | 1;
  /** Ways across from one lane to the other, besides the two end to end. */
  crossings?: Vec[][];
  /** Anything painted on the track, under its lanes. */
  markings?: () => SVGElement[];
  /** Anything let into it, over its lanes. */
  fittings?: () => SVGElement[];
}

export function makeStraight(opts: StraightOptions): PieceDef {
  const { id, name, length: LEN } = opts;
  // On a chicane the outer slot runs straight, and the other closes up to it.
  const inner0 = opts.narrowEnd === 0 ? HAIRPIN_INNER_SLOT : SLOT_OFFSET;
  const inner1 = opts.narrowEnd === 1 ? HAIRPIN_INNER_SLOT : SLOT_OFFSET;

  const conn0: Connector = { pos: { x: 0, y: 0 }, angle: 180 };
  const conn1: Connector = { pos: { x: LEN, y: 0 }, angle: 0 };

  const swerve = inner0 === inner1 ? null : swervingLane(LEN, inner0, inner1);
  const running = [
    laneThrough([{ x: 0, y: -SLOT_OFFSET }, { x: LEN, y: -SLOT_OFFSET }], LEFT),
    laneThrough(swerve ?? [{ x: 0, y: inner0 }, { x: LEN, y: inner1 }], RIGHT),
  ];

  return {
    id,
    name,
    connectors: [conn0, conn1],
    lanes: running,
    edges: edgesBetween(conn0.pos, conn1.pos),
    bbox: { x: 0, y: -W / 2, w: LEN, h: W },
    outline: [rectangle(0, -W / 2, LEN, W / 2)],
    render() {
      return [
        box(0, -W / 2, LEN, W / 2, "body"),
        // The real chicanes are sold hatched and plain; hatched is easier to spot.
        ...(swerve ? hatchBeside(swerve) : []),
        ...(opts.markings?.() ?? []),
        ...lanes([
          ...running.map((l) => l.path),
          ...(opts.crossings ?? []).map((l) => `M ${l.map((p) => `${p.x} ${p.y}`).join(" L ")}`),
        ]),
        ...(opts.fittings?.() ?? []),
        ...seams([conn0, conn1]),
      ];
    },
  };
}

/** A lane that sweeps across from one offset to another in an S, as on the real
 *  chicane, leaving each end square. */
export function swervingLane(len: number, y0: number, y1: number): Vec[] {
  return Array.from({ length: SWERVE_POINTS + 1 }, (_, i) => {
    const t = i / SWERVE_POINTS;
    return { x: len * t, y: y0 + (y1 - y0) * smooth(t) };
  });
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

// C8207 Half Straight — 175 mm (= 1/2 of C8205). Its id says C8222, the same-sized
// converter to Classic track, which it was once mistaken for; saved layouts use it.
export const c8207: PieceDef = makeStraight({
  id: "c8222-half-straight",
  name: "C8207 Half Straight",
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
