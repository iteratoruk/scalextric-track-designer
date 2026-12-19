import type { PieceDef, Connector } from "../types";
import { bendOutline } from "./curve";
import { lanes, path, seams } from "./draw";
import { bend } from "./shape";
import { SLOT_OFFSET, smooth, TRACK_WIDTH } from "./track";

const W = TRACK_WIDTH;
const SAMPLES = 32;       // path sample points across the arc — smooth at any zoom

interface RacingCurveOptions {
  id: string;
  name: string;
  /** Centre-line radius in mm. Outer = centre + W/2, inner = centre − W/2. */
  centreRadius: number;
  /** Arc angle in degrees. */
  angleDeg: number;
}

/**
 * A "racing curve" body looks identical to a regular curve of the same radius
 * and arc, but the two slots cross over the centre line midway through the
 * arc — the slot that starts on the outside finishes on the inside (and vice
 * versa). The visual is the user-facing signal that this piece swaps lanes.
 */
export function makeRacingCurve(opts: RacingCurveOptions): PieceDef {
  const { id, name, centreRadius: R, angleDeg } = opts;
  const ANG = (angleDeg * Math.PI) / 180;
  const Ro = R + W / 2;
  const Ri = R - W / 2;
  const sin = Math.sin(ANG);
  const cos = Math.cos(ANG);

  const conn0: Connector = { pos: { x: 0, y: 0 }, angle: 180 };
  const conn1: Connector = { pos: { x: R * sin, y: R * (1 - cos) }, angle: angleDeg };

  /** A lane that moves from radius `r0` at the start to `r1` at the end. */
  function crossingLane(r0: number, r1: number): string {
    const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const t = i / SAMPLES;
      const r = r0 + (r1 - r0) * smooth(t);
      return `${(r * Math.sin(t * ANG)).toFixed(3)} ${(R - r * Math.cos(t * ANG)).toFixed(3)}`;
    });
    return `M ${points.join(" L ")}`;
  }

  return {
    id,
    name,
    connectors: [conn0, conn1],
    arc: { centreRadius: R, angleDeg },
    bbox: { x: 0, y: -W / 2, w: Ro * sin, h: R - Ri * cos + W / 2 },
    outline: [bend(R, Ro, Ri, angleDeg)],
    render() {
      return [
        path(bendOutline(R, Ro, Ri, ANG), "body"),
        ...lanes([
          crossingLane(R + SLOT_OFFSET, R - SLOT_OFFSET),
          crossingLane(R - SLOT_OFFSET, R + SLOT_OFFSET),
        ]),
        ...seams([conn0, conn1]),
      ];
    },
  };
}

// C8203 Racing Curve — two standard R2 curves' worth of arc (90°) with the
// slots crossing midway, so a car going in on the inside finishes on the
// outside. Sold as C8193, a pack of two identical ones, which the id still says;
// saved layouts use it.
export const c8203: PieceDef = makeRacingCurve({
  id: "c8193-racing-curve",
  name: "C8203 Racing Curve",
  centreRadius: 292,
  angleDeg: 90,
});