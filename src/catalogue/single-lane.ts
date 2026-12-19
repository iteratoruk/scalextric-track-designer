import { laneThrough, LEFT, MIDDLE, RIGHT } from "./lane";
import type { Connector, PieceDef, Vec } from "../types";
import { box, circle, lanes, polygon, seams } from "./draw";
import { rectangle } from "./shape";
import { edgesBetween, smooth, TRACK_WIDTH } from "./track";

// Track one lane wide, for running beside a pit lane, and the pit lanes
// themselves. Sizes are from the official Track Designer models.

/** Half the width of one lane's track. Its slot runs along the middle, so a
 *  single-lane end joins either half of a two-lane end, whichever way round. */
const HALF = TRACK_WIDTH / 4;

// C7016 Single-Lane Half Straight — 175 × 78 mm.
export const c7016: PieceDef = (() => {
  const length = 175;
  const connectors: Connector[] = [
    { pos: { x: 0, y: 0 }, angle: 180, singleLane: true },
    { pos: { x: length, y: 0 }, angle: 0, singleLane: true },
  ];
  const running = laneThrough([{ x: 0, y: 0 }, { x: length, y: 0 }], MIDDLE);
  // A border's slot is measured from the centre line of two-lane track.
  const edges = [HALF, -HALF].map((y, i) => edgesBetween({ x: 0, y }, { x: length, y })[i]!);
  return {
    id: "c7016-single-lane-half-straight",
    name: "C7016 Single Lane Half Straight",
    connectors,
    lanes: [running],
    edges,
    bbox: { x: 0, y: -HALF, w: length, h: 2 * HALF },
    outline: [rectangle(0, -HALF, length, HALF)],
    render: () => [box(0, -HALF, length, HALF, "body"), ...lanes([running.path]), ...seams(connectors)],
  };
})();

const PIT_LENGTH = 525;
/** How far along a pit entry its lanes part. */
const PIT_PARTS = 175;
const SENSORS = [44, 132];
const STEPS = 28;

/** One end of a pit lane. The main lane runs straight through it, and the pit
 *  lane parts from that towards `hand`, so it is one lane wide at one end and two
 *  at the other. An exit is an entry the other way round. Cars go towards +x. */
function makePitLane(code: string, hand: "left" | "right", way: "entry" | "exit"): PieceDef {
  const side = hand === "right" ? 1 : -1;
  // Worked out for a right-hand entry, its main lane along y = 0, then turned over.
  const put = ({ x, y }: Vec): Vec => ({
    x: way === "entry" ? x : PIT_LENGTH - x,
    y: side * (way === "entry" ? y : y - HALF),
  });
  const parting = Array.from({ length: STEPS + 1 }, (_, i) => ({
    x: PIT_PARTS + ((PIT_LENGTH - PIT_PARTS) * i) / STEPS,
    y: 2 * HALF * smooth(i / STEPS),
  }));
  const body = [
    { x: 0, y: -HALF }, { x: PIT_LENGTH, y: -HALF },
    ...parting.map(({ x, y }) => ({ x, y: y + HALF })).reverse(),
    { x: 0, y: HALF },
  ].map(put);
  const single: Connector = { pos: put({ x: 0, y: 0 }), angle: way === "entry" ? 180 : 0, singleLane: true };
  const double: Connector = { pos: put({ x: PIT_LENGTH, y: HALF }), angle: way === "entry" ? 0 : 180 };
  const connectors = way === "entry" ? [single, double] : [double, single];
  const along = (pts: Vec[]) => `M ${pts.map(put).map((p) => `${p.x} ${p.y}`).join(" L ")}`;
  // The main lane is on the far side from the pits at the two-lane end.
  const main = side === 1 ? LEFT : RIGHT;
  const [x0, x1] = [{ x: 0, y: 0 }, { x: PIT_LENGTH, y: 0 }].map(put).sort((a, b) => a.x - b.x) as [Vec, Vec];
  const running = laneThrough([x0, x1], ...(way === "entry" ? ([MIDDLE, main] as const) : ([main, MIDDLE] as const)));
  const ys = body.map((p) => p.y);

  return {
    id: `${code.toLowerCase()}-pit-${way}-${hand}`,
    name: `${code} Pit Lane ${way === "entry" ? "Entry" : "Exit"} (${hand})`,
    connectors,
    lanes: [running],
    digital: true,
    bbox: { x: 0, y: Math.min(...ys), w: PIT_LENGTH, h: 4 * HALF },
    outline: [body],
    render: () => [
      polygon(body, "body"),
      ...lanes([running.path, along(parting)]),
      ...SENSORS.map((x) => put({ x, y: 0 })).map(({ x, y }) => circle(x, y, 6, "sensor")),
      ...seams(connectors),
    ],
  };
}

// C7014 and C7015 Pit Lanes — an entry and an exit in each pack, each 525 mm. The
// pit lane is on the left or the right as cars go.
export const c7014Entry = makePitLane("C7014", "left", "entry");
export const c7014Exit = makePitLane("C7014", "left", "exit");
export const c7015Entry = makePitLane("C7015", "right", "entry");
export const c7015Exit = makePitLane("C7015", "right", "exit");
