import type { PieceDef, Connector, Vec } from "../types";
import { laneThrough, LEFT, RIGHT } from "./lane";
import { box, circle, lanes, path, polygon, seams } from "./draw";
import { disc, rectangle } from "./shape";
import { edgesBetween, SLOT_OFFSET, TRACK_WIDTH } from "./track";

const HALF = TRACK_WIDTH / 2;

/** How high the C8295's deck is above the track below it, in mm, from the official
 *  Track Designer model. */
const DECK_HEIGHT = 70;

/** The C8295's bridge stands on a round post in each corner of the crossing. */
const POST = { at: 98, r: 19 };
const postsAt = <T>(make: (x: number, y: number) => T): T[] =>
  [-1, 1].flatMap((x) => [-1, 1].map((y) => make(x * POST.at, y * POST.at)));

/**
 * Geometry of a 90° crossover. The crossing point is the local-frame origin.
 * Segment A runs horizontally (west ↔ east); segment B runs vertically
 * (north ↔ south, where +y is south in screen coords). Each "side" length is
 * the distance from the crossing to that segment's connector — so a symmetric
 * crossover sets all four to the same value, and an asymmetric one varies them.
 */
interface CrossoverGeometry {
  /** Distance from the crossing to segment A's west (conn 0) connector. */
  aWest: number;
  /** Distance from the crossing to segment A's east (conn 1) connector. */
  aEast: number;
  /** Distance from the crossing to segment B's north (conn 2) connector. */
  bNorth: number;
  /** Distance from the crossing to segment B's south (conn 3) connector. */
  bSouth: number;
}

interface CrossoverOptions {
  id: string;
  name: string;
  /** Convenience for a symmetric crossover: sets all four sides to half this. */
  segmentLength?: number;
  /** For asymmetric crossovers, specify each side explicitly. */
  geometry?: CrossoverGeometry;
  /**
   * If true, segment B is a bridge over segment A: it hides A's lanes, casts a
   * shadow on them, and stands on a post in each corner.
   *
   * If false (default), both are on the same level, and the square where they
   * cross is hatched in yellow and black.
   */
  elevated?: boolean;
}

export function makeCrossover(opts: CrossoverOptions): PieceDef {
  const { id, name, elevated = false } = opts;
  const geom = resolveGeometry(opts);

  // Connectors numbered around the crossing: 0=west, 1=east, 2=north, 3=south.
  const connectors: Connector[] = [
    { pos: { x: -geom.aWest, y: 0 }, angle: 180 },
    { pos: { x: geom.aEast, y: 0 }, angle: 0 },
    { pos: { x: 0, y: -geom.bNorth }, angle: 270 },
    { pos: { x: 0, y: geom.bSouth }, angle: 90 },
  ].map((c, idx) => (elevated ? { ...c, height: idx < 2 ? 0 : DECK_HEIGHT } : c));

  // Bbox is the axis-aligned hull of both segment bodies in local coords.
  const minX = Math.min(-geom.aWest, -HALF);
  const maxX = Math.max(geom.aEast, HALF);
  const minY = Math.min(-geom.bNorth, -HALF);
  const maxY = Math.max(geom.bSouth, HALF);

  return {
    id,
    name,
    connectors,
    lanes: [...lanesA(geom), ...lanesB(geom)],
    // Each arm is clear from its end as far as the edge of the other track. The
    // bridge's arms aren't: its posts stand just where a border would go.
    edges: elevated
      ? []
      : connectors.flatMap(({ pos }) => {
          const reach = Math.hypot(pos.x, pos.y);
          const [out, back] = edgesBetween({ x: (pos.x * HALF) / reach, y: (pos.y * HALF) / reach }, pos);
          return [{ ...out, blocked: "start" as const }, { ...back, blocked: "end" as const }];
        }),
    bbox: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
    outline: [
      rectangle(-geom.aWest, -HALF, geom.aEast, HALF),
      rectangle(-HALF, -geom.bNorth, HALF, geom.bSouth),
      ...(elevated ? postsAt((x, y) => disc(x, y, POST.r)) : []),
    ],
    render() {
      return [...(elevated ? renderElevated(geom) : renderFlat(geom)), ...seams(connectors)];
    },
  };
}

function resolveGeometry(opts: CrossoverOptions): CrossoverGeometry {
  if (opts.geometry) return opts.geometry;
  if (opts.segmentLength === undefined) {
    throw new Error(`Crossover ${opts.id}: provide either segmentLength or geometry`);
  }
  const half = opts.segmentLength / 2;
  return { aWest: half, aEast: half, bNorth: half, bSouth: half };
}

const bodyA = (g: CrossoverGeometry) => box(-g.aWest, -HALF, g.aEast, HALF, "body");
const bodyB = (g: CrossoverGeometry) => box(-HALF, -g.bNorth, HALF, g.bSouth, "body");
const lanesA = (g: CrossoverGeometry) => [LEFT, RIGHT].map((side) => {
  const y = side * SLOT_OFFSET;
  return laneThrough([{ x: -g.aWest, y }, { x: g.aEast, y }], side);
});
const lanesB = (g: CrossoverGeometry) => [LEFT, RIGHT].map((side) => {
  const x = -side * SLOT_OFFSET; // heading south, left is east
  return laneThrough([{ x, y: -g.bNorth }, { x, y: g.bSouth }], side, side, [2, 3]);
});

function renderElevated(g: CrossoverGeometry): SVGElement[] {
  const shade = HALF + 14;
  return [
    bodyA(g),
    ...lanes(lanesA(g).map((l) => l.path)),
    box(-shade, -HALF, shade, HALF, "shadow"),
    bodyB(g),
    ...lanes(lanesB(g).map((l) => l.path)),
    ...[-HALF, HALF].map((x) => path(`M ${x} ${-g.bNorth} L ${x} ${g.bSouth}`, "parapet")),
    ...postsAt((x, y) => circle(x, y, POST.r, "post")),
  ];
}

function renderFlat(g: CrossoverGeometry): SVGElement[] {
  const node = 8; // half the dark square where two slots cross
  return [
    bodyA(g),
    bodyB(g),
    ...crossingHatch(),
    ...lanes([...lanesA(g), ...lanesB(g)].map((l) => l.path)),
    ...[-SLOT_OFFSET, SLOT_OFFSET].flatMap((x) =>
      [-SLOT_OFFSET, SLOT_OFFSET].map((y) => box(x - node, y - node, x + node, y + node, "crossing")),
    ),
  ];
}

/** The C8210's markings: a black X on yellow between the lanes, a chevron
 *  pointing in from each side, and yellow in the corners. The same quarter is
 *  repeated on all four sides. */
function crossingHatch(): SVGElement[] {
  const quarter = [
    [[-30, -39], [30, -39], [0, -9]], // one side of the X
    [[-39, -78], [-23, -78], [0, -59], [23, -78], [39, -78], [39, -72], [4, -42], [-4, -42], [-39, -72]],
    [[-78, -62], [-78, -39], [-55, -39]],
    [[-62, -78], [-39, -78], [-39, -55]],
  ].map((pts) => pts.map(([x, y]) => ({ x: x!, y: y! })));

  let shapes: Vec[][] = quarter;
  const hatch: SVGElement[] = [];
  for (let side = 0; side < 4; side++) {
    hatch.push(...shapes.map((pts) => polygon(pts, "hatch")));
    shapes = shapes.map((pts) => pts.map(({ x, y }) => ({ x: -y, y: x })));
  }
  return [box(-HALF, -HALF, HALF, HALF, "hatch-ground"), ...hatch];
}

// C8295 Elevated Crossover — symmetric, two 233 mm straights crossing at 90° at
// their midpoints, with segment B elevated over segment A. 233 mm comes from the
// official Scalextric Track Designer model and a 2010 designer export of a
// physically built circuit, whose crossings close within 1 mm at this size.
export const c8295: PieceDef = makeCrossover({
  id: "c8295-elevated-crossover",
  name: "C8295 Elevated Crossover",
  segmentLength: 233,
  elevated: true,
});

// C8210 Straight Crossover — asymmetric `+` of two 409 mm straights crossing at
// 90°, 117 mm from one end of each segment and 292 mm from the other (so each
// segment's edge crosses the other 39 mm in from its short end). Same sources
// as C8295: the official Track Designer model and the built circuit's closure.
//   A west / B north = 117 mm (short side)
//   A east / B south = 292 mm (long side)
// Visually the X has two long arms (east, south) and two short arms (west,
// north), all four ends carrying a connector lug.
export const c8210: PieceDef = makeCrossover({
  id: "c8210-straight-crossover",
  name: "C8210 Straight Crossover",
  geometry: { aWest: 117, aEast: 292, bNorth: 117, bSouth: 292 },
  elevated: false,
});