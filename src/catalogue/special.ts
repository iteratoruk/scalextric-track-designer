import type { PieceDef, Vec } from "../types";
import { box, chevrons, circle, lanes, path, polygon, seams } from "./draw";
import { rectangle } from "./shape";
import { makeStraight, swervingLane } from "./straight";
import { SLOT_OFFSET, TRACK_WIDTH } from "./track";

// Straights that do something besides carry cars along. Sizes and markings are
// from the official Track Designer models unless noted.

const HALF = TRACK_WIDTH / 2;

/** A start grid box: a line across the lane, its ends turned back. Cars go
 *  towards +x, with the nose up to `front`. */
function gridBox(front: number, slot: number): SVGElement {
  const [back, half, line] = [12, 30, 4];
  return polygon(
    [
      [front - back, slot - half], [front, slot - half], [front, slot + half], [front - back, slot + half],
      [front - back, slot + half - line], [front - line, slot + half - line],
      [front - line, slot - half + line], [front - back, slot - half + line],
    ].map(([x, y]) => ({ x: x!, y: y! })),
    "mark",
  );
}

// C7018 Start Grid — 175 mm, with one box on each lane, staggered. For analogue
// and Digital alike.
export const c7018: PieceDef = makeStraight({
  id: "c7018-start-grid",
  name: "C7018 Start Grid",
  length: 175,
  markings: () => [gridBox(87, -SLOT_OFFSET), gridBox(160, SLOT_OFFSET)],
});

/** Where the C7036's lanes part. Before it, a car's signal is read by a sensor. */
const LANE_CHANGE_START = 175;
const LANE_CHANGE_LENGTH = 525;

// C7036 Straight Lane Change — 525 mm. Both lanes run straight through, and each
// also has a way across to the other. Cars enter at connector 0, over the sensors.
export const c7036: PieceDef = {
  ...makeStraight({
    id: "c7036-straight-lane-change",
    name: "C7036 Straight Lane Change",
    length: LANE_CHANGE_LENGTH,
    crossings: [1, -1].map((side) =>
      swervingLane(LANE_CHANGE_LENGTH - LANE_CHANGE_START, side * SLOT_OFFSET, -side * SLOT_OFFSET).map(
        ({ x, y }) => ({ x: x + LANE_CHANGE_START, y }),
      ),
    ),
    fittings: () => [-SLOT_OFFSET, SLOT_OFFSET].map((y) => circle(12, y, 6, "sensor")),
  }),
  digital: true,
};

/** The C8545's sockets, in a housing along one side. Scaled from the photograph
 *  on Scalextric's own page, so good to a few millimetres. */
const HOUSING = { width: 142, reach: 42, square: 8 };

function housing(length: number): Vec[] {
  const { width, reach, square } = HOUSING;
  const curve = Array.from({ length: 25 }, (_, i) => {
    const a = (i * Math.PI) / 24;
    return { x: length / 2 + (width / 2) * Math.cos(a), y: HALF + square + (reach - square) * Math.sin(a) };
  });
  return [{ x: (length + width) / 2, y: HALF }, ...curve, { x: (length - width) / 2, y: HALF }];
}

// C8545 Analogue Powerbase — 175 mm. Two shops give that length, the photograph
// has its proportions, and the C8217 it replaced was the same.
export const c8545: PieceDef = (() => {
  const length = 175;
  const line = 8; // half the width of the white start line
  const track = makeStraight({
    id: "c8545-powerbase",
    name: "C8545 Analogue Powerbase",
    length,
    markings: () => [box(length / 2 - line, -HALF, length / 2 + line, HALF, "mark")],
  });
  return {
    ...track,
    edges: track.edges!.slice(0, 1), // the sockets are in the way along the other
    bbox: { ...track.bbox, h: TRACK_WIDTH + HOUSING.reach },
    outline: [...track.outline, housing(length)],
    render: () => [polygon(housing(length), "housing"), ...track.render()],
  };
})();

// C8211 Leap Ramp — 350 mm in all: a ramp up, a gap to leap, and a ramp down whose
// slots open out to catch the cars. The chevrons point the way to go.
export const c8211: PieceDef = (() => {
  const length = 350;
  const takeOff = 173;
  const landing = 226;
  const slotsFrom = 290; // where the landing's slots have narrowed
  const { connectors, ...track } = makeStraight({ id: "c8211-leap-ramp", name: "C8211 Leap Ramp", length });
  const ramps = [rectangle(0, -HALF, takeOff, HALF), rectangle(landing, -HALF, length, HALF)];
  const mouth = (slot: number) =>
    polygon(
      [[landing, -19], [landing + 24, -9], [slotsFrom, -3], [slotsFrom, 3], [landing + 24, 9], [landing, 19]].map(
        ([x, y]) => ({ x: x!, y: slot + y! }),
      ),
      "crossing",
    );
  return {
    ...track,
    connectors,
    outline: ramps,
    render: () => [
      ...ramps.map((r) => polygon(r, "body")),
      ...chevrons(0, takeOff),
      ...chevrons(landing, length),
      mouth(-SLOT_OFFSET),
      mouth(SLOT_OFFSET),
      ...lanes(
        [-SLOT_OFFSET, SLOT_OFFSET].flatMap((y) => [`M 0 ${y} L ${takeOff} ${y}`, `M ${slotsFrom} ${y} L ${length} ${y}`]),
      ),
      ...[takeOff, landing].map((x) => path(`M ${x} ${-HALF} L ${x} ${HALF}`, "seam")),
      ...seams(connectors),
    ],
  };
})();

// C7000 Sensor Straight — 175 mm, with two sensors on each lane.
export const c7000: PieceDef = {
  ...makeStraight({
    id: "c7000-sensor-straight",
    name: "C7000 Sensor Half Straight",
    length: 175,
    fittings: () => [44, 131].flatMap((x) => [-SLOT_OFFSET, SLOT_OFFSET].map((y) => circle(x, y, 6, "sensor"))),
  }),
  digital: true,
  discontinued: true,
};
