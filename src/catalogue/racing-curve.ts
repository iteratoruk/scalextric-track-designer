import type { PieceDef, Connector, Vec } from "../types";
import { bendOutline } from "./curve";
import { laneThrough, LEFT, RIGHT } from "./lane";
import { circle, lanes, path, seams } from "./draw";
import { bend } from "./shape";
import { SLOT_OFFSET, smooth, TRACK_WIDTH } from "./track";

const W = TRACK_WIDTH;
const OUT = SLOT_OFFSET;
const IN = -SLOT_OFFSET;
const SAMPLES = 32;       // path sample points across the arc — smooth at any zoom

interface CrossingCurveOptions {
  id: string;
  name: string;
  /** Centre-line radius in mm. Outer = centre + W/2, inner = centre − W/2. */
  centreRadius: number;
  /** Arc angle in degrees. */
  angleDeg: number;
  /** Each lane's offset outward from the centre line, at its start and its end. */
  lanes: [number, number][];
  /** A way across from one lane to the other, likewise. */
  crossing?: [number, number];
  /** A sensor let into the track. */
  sensor?: { offset: number; atDeg: number };
}

/** A bend like any other of its radius and angle, but with lanes that move across
 *  it from one side to the other. */
export function makeCrossingCurve(opts: CrossingCurveOptions): PieceDef {
  const { id, name, centreRadius: R, angleDeg } = opts;
  const ANG = (angleDeg * Math.PI) / 180;
  const Ro = R + W / 2;
  const Ri = R - W / 2;
  const sin = Math.sin(ANG);
  const cos = Math.cos(ANG);

  const conn0: Connector = { pos: { x: 0, y: 0 }, angle: 180 };
  const conn1: Connector = { pos: { x: R * sin, y: R * (1 - cos) }, angle: angleDeg };

  /** A lane that moves from radius `r0` at the start to `r1` at the end. */
  function crossingLane(r0: number, r1: number): Vec[] {
    const points = Array.from({ length: SAMPLES + 1 }, (_, i) => {
      const t = i / SAMPLES;
      const r = r0 + (r1 - r0) * smooth(t);
      return { x: r * Math.sin(t * ANG), y: R - r * Math.cos(t * ANG) };
    });
    return points;
  }
  // Every bend turns right, so its outside is on the left.
  const laneFor = ([from, to]: [number, number]) =>
    laneThrough(crossingLane(R + from, R + to), from > 0 ? LEFT : RIGHT, to > 0 ? LEFT : RIGHT);
  const running = opts.lanes.map(laneFor);

  function sensor({ offset, atDeg }: { offset: number; atDeg: number }): SVGElement {
    const a = (atDeg * Math.PI) / 180;
    return circle((R + offset) * Math.sin(a), R - (R + offset) * Math.cos(a), 6, "sensor");
  }

  return {
    id,
    name,
    connectors: [conn0, conn1],
    lanes: running,
    arc: { centreRadius: R, angleDeg },
    bbox: { x: 0, y: -W / 2, w: Ro * sin, h: R - Ri * cos + W / 2 },
    outline: [bend(R, Ro, Ri, angleDeg)],
    render() {
      return [
        path(bendOutline(R, Ro, Ri, ANG), "body"),
        ...lanes([...running, ...(opts.crossing ? [laneFor(opts.crossing)] : [])].map((l) => l.path)),
        ...(opts.sensor ? [sensor(opts.sensor)] : []),
        ...seams([conn0, conn1]),
      ];
    },
  };
}

// C8203 Racing Curve — two standard R2 curves' worth of arc (90°) with the
// slots crossing midway, so a car going in on the inside finishes on the
// outside. Sold as C8193, a pack of two identical ones, which the id still says;
// saved layouts use it.
export const c8203: PieceDef = makeCrossingCurve({
  id: "c8193-racing-curve",
  name: "C8203 Racing Curve",
  centreRadius: 292,
  angleDeg: 90,
  lanes: [[OUT, IN], [IN, OUT]],
});

const SENSOR_DEG = 4;

/** A C7007 to C7010 lane change: an R2 bend of 90° with both lanes running through
 *  it, and a way across from one to the other. Every bend here turns right from
 *  connector 0, so cars go through a left-hand one from connector 1. The sensor is
 *  our own mark, on the lane that can be left, at the end cars enter by. */
function makeLaneChangeCurve(code: string, hand: "left" | "right", from: "in" | "out"): PieceDef {
  const [start, end] = from === "in" ? [IN, OUT] : [OUT, IN];
  const crossing: [number, number] = hand === "right" ? [start, end] : [end, start];
  return {
    ...makeCrossingCurve({
      id: `${code.toLowerCase()}-lane-change-curve`,
      name: `${code} Lane Change Curve (${hand}, ${from} to ${from === "in" ? "out" : "in"})`,
      centreRadius: 292,
      angleDeg: 90,
      lanes: [[OUT, OUT], [IN, IN]],
      crossing,
      sensor: { offset: start, atDeg: hand === "right" ? SENSOR_DEG : 90 - SENSOR_DEG },
    }),
    digital: true,
    discontinued: true,
  };
}

export const c7007 = makeLaneChangeCurve("C7007", "left", "out");
export const c7008 = makeLaneChangeCurve("C7008", "right", "out");
export const c7009 = makeLaneChangeCurve("C7009", "left", "in");
export const c7010 = makeLaneChangeCurve("C7010", "right", "in");
