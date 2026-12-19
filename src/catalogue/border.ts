import type { PieceDef } from "../types";
import { path, polygon } from "./draw";
import { bend } from "./shape";
import { TRACK_WIDTH } from "./track";

const W = TRACK_WIDTH;

/** Cross-section of every Sport kerb-and-barrier border, measured outward from
 *  the track edge: a red/white rumble strip, sand, then a raised barrier at the
 *  far edge. Measured from Scalextric's to-scale product diagrams and the
 *  official Track Designer models, which agree to about a millimetre. */
export const BORDER_PROFILE = { width: 64, rumble: 13, barrier: 10 };

/** Lead-in / lead-out borders taper down to rumble and barrier alone. */
export const LEAD_NARROW_WIDTH = 27;

/** C8279 fills the R1 hub with sand to within this radius of the centre. */
export const R1_HUB_RADIUS = 5;

/** How long each red or white rumble stripe is, in mm. The same on every border,
 *  straight or curved. Measured from the product diagrams. */
const STRIPE_LEN = 12.5;

/** How many stripes fit a rumble strip this long. A whole number of red and white
 *  pairs, so the colours go on alternating where two borders meet; on a curve
 *  that can stretch or squeeze each stripe by up to a millimetre or so. */
const stripeCount = (length: number) => 2 * Math.round(length / (2 * STRIPE_LEN));

interface CurveBorderOptions {
  id: string;
  name: string;
  /** Centre-line radius of the host curve in mm (e.g. 136 for R1). */
  centreRadius: number;
  /** Arc angle in degrees: one section of the host bend. */
  angleDeg: number;
  /** Def-ids of the curves this border clips onto. */
  borderFor: string[];
}

/** Paths for a border built in its host curve's own frame (centre of curvature
 *  at (0, R)), so a placed border that shares its host's pos/rotation sits
 *  perfectly concentric with it. */
function arcPainter(R: number) {
  // A point at radius r and arc parameter a (radians from the start).
  const pt = (r: number, a: number) => `${r * Math.sin(a)} ${R - r * Math.cos(a)}`;
  return {
    /** An annular sector between radii r0 < r1 over angles [a0, a1]. */
    sector(r0: number, r1: number, a0: number, a1: number, cls: string): SVGElement {
      return path(
        [
          `M ${pt(r0, a0)}`,
          `A ${r0} ${r0} 0 0 1 ${pt(r0, a1)}`,
          `L ${pt(r1, a1)}`,
          `A ${r1} ${r1} 0 0 0 ${pt(r1, a0)}`,
          `Z`,
        ].join(" "),
        cls,
      );
    },
    /** A radial line between radii r0 and r1 at angle a. */
    radial(r0: number, r1: number, a: number, cls: string): SVGElement {
      return path(`M ${pt(r0, a)} L ${pt(r1, a)}`, cls);
    },
  };
}

/** Red/white rumble stripes between radii r0 and r1, sized along its middle. */
function rumbleArc(paint: ReturnType<typeof arcPainter>, r0: number, r1: number, angleDeg: number) {
  const ANG = (angleDeg * Math.PI) / 180;
  const n = stripeCount(((r0 + r1) / 2) * ANG);
  const step = ANG / n;
  return Array.from({ length: n }, (_, i) =>
    paint.sector(r0, r1, i * step, (i + 1) * step, i % 2 === 0 ? "kerb-rumble-red" : "kerb-rumble-white"),
  );
}

/** An outer border: kerb and barrier clipped concentrically onto the outside of
 *  a curve. Rumble against the track, sand, barrier at the far edge. */
export function makeBorder(opts: CurveBorderOptions): PieceDef {
  const { id, name, centreRadius: R, angleDeg, borderFor } = opts;
  const { width, rumble, barrier } = BORDER_PROFILE;
  const ANG = (angleDeg * Math.PI) / 180;
  const rTrack = R + W / 2; // host outer edge: track side of the border
  const rOut = rTrack + width;

  return {
    id,
    name,
    // No connectors: borders don't mate end-to-end, they snap concentrically.
    connectors: [],
    arc: { centreRadius: R, angleDeg },
    borderFor,
    bbox: { x: 0, y: R - rOut, w: rOut * Math.sin(ANG), h: rOut - rTrack * Math.cos(ANG) },
    outline: [bend(R, rOut, rTrack, angleDeg)],
    render() {
      const paint = arcPainter(R);
      return [
        paint.sector(rTrack + rumble, rOut - barrier, 0, ANG, "kerb-apron"),
        paint.sector(rOut - barrier, rOut, 0, ANG, "kerb-barrier"),
        ...rumbleArc(paint, rTrack, rTrack + rumble, angleDeg),
      ];
    },
  };
}

/** An inner border: the same kerb and barrier mirrored onto the inside of a
 *  curve, hugging its inner edge. Rumble against the track, sand, barrier at
 *  the far (inner) edge. */
export function makeInnerBorder(opts: CurveBorderOptions): PieceDef {
  const { id, name, centreRadius: R, angleDeg, borderFor } = opts;
  const { width, rumble, barrier } = BORDER_PROFILE;
  const ANG = (angleDeg * Math.PI) / 180;
  const rTrack = R - W / 2; // host inner edge: track side of the border
  const rIn = rTrack - width;

  return {
    id,
    name,
    connectors: [],
    arc: { centreRadius: R, angleDeg },
    borderFor,
    bbox: { x: 0, y: R - rTrack, w: rTrack * Math.sin(ANG), h: rTrack - rIn * Math.cos(ANG) },
    outline: [bend(R, rTrack, rIn, angleDeg)],
    render() {
      const paint = arcPainter(R);
      return [
        paint.sector(rIn + barrier, rTrack - rumble, 0, ANG, "kerb-apron"),
        paint.sector(rIn, rIn + barrier, 0, ANG, "kerb-barrier"),
        ...rumbleArc(paint, rTrack - rumble, rTrack, angleDeg),
      ];
    },
  };
}

/** The R1 hub filler: sand filling the inside of a tight R1 bend almost to the
 *  centre, with no kerb or barrier. The real piece is a 180° half-disc scored at
 *  22.5° so it snaps apart; it is modelled as a placeable section, with the
 *  score lines drawn. */
function makeHubBorder(opts: CurveBorderOptions): PieceDef {
  const { id, name, centreRadius: R, angleDeg, borderFor } = opts;
  const ANG = (angleDeg * Math.PI) / 180;
  const rTrack = R - W / 2;
  const rIn = R1_HUB_RADIUS;

  return {
    id,
    name,
    connectors: [],
    arc: { centreRadius: R, angleDeg },
    borderFor,
    bbox: { x: 0, y: R - rTrack, w: rTrack * Math.sin(ANG), h: rTrack - rIn * Math.cos(ANG) },
    outline: [bend(R, rTrack, rIn, angleDeg)],
    render() {
      const paint = arcPainter(R);
      const guides = [];
      for (let a = 22.5; a < angleDeg - 1e-6; a += 22.5) {
        guides.push(paint.radial(rIn, rTrack, (a * Math.PI) / 180, "kerb-guide"));
      }
      return [paint.sector(rIn, rTrack, 0, ANG, "kerb-apron"), ...guides];
    },
  };
}

interface StraightBorderOptions {
  id: string;
  name: string;
  /** Length along the straight, in mm. */
  length: number;
  /** Def-ids of the straights this border runs alongside. */
  borderFor: string[];
  /** Taper: omit for the full cross-section all along; "in" is full at the
   *  start and narrows to rumble and barrier alone at the far end; "out" is the
   *  reverse. The two are the mirrored lead-in / lead-out pair. */
  taper?: "in" | "out";
}

/** A straight-edge border. Built on the top edge in the host straight's local
 *  frame (track edge at y = −W/2, extending outward), so `findBorderSnap`'s
 *  straight path can lay it on either edge of a collinear straight run by
 *  sharing the host's pos/rotation (top) or rotating 180° (bottom). */
export function makeStraightBorder(opts: StraightBorderOptions): PieceDef {
  const { id, name, length: LEN, borderFor, taper } = opts;
  const { width, rumble, barrier } = BORDER_PROFILE;
  const yTrack = -W / 2; // track edge
  const yRumble = yTrack - rumble; // rumble/sand boundary (outward is −y)
  const wStart = taper === "out" ? LEAD_NARROW_WIDTH : width;
  const wEnd = taper === "in" ? LEAD_NARROW_WIDTH : width;
  const yOutStart = yTrack - wStart;
  const yOutEnd = yTrack - wEnd;

  return {
    id,
    name,
    connectors: [],
    straight: { length: LEN },
    borderFor,
    bbox: { x: 0, y: yTrack - width, w: LEN, h: width },
    outline: [
      [{ x: 0, y: yTrack }, { x: LEN, y: yTrack }, { x: LEN, y: yOutEnd }, { x: 0, y: yOutStart }],
    ],
    render() {
      const poly = (pts: [number, number][], cls: string) => polygon(pts.map(([x, y]) => ({ x, y })), cls);
      // Sand from the rumble out to the barrier, which follows the outer edge
      // (slanted on a lead-in / lead-out).
      const sand = poly(
        [[0, yRumble], [LEN, yRumble], [LEN, yOutEnd + barrier], [0, yOutStart + barrier]],
        "kerb-apron",
      );
      const wall = poly(
        [[0, yOutStart + barrier], [LEN, yOutEnd + barrier], [LEN, yOutEnd], [0, yOutStart]],
        "kerb-barrier",
      );
      const n = stripeCount(LEN);
      const step = LEN / n;
      const stripes = Array.from({ length: n }, (_, i) =>
        poly(
          [[i * step, yRumble], [(i + 1) * step, yRumble], [(i + 1) * step, yTrack], [i * step, yTrack]],
          i % 2 === 0 ? "kerb-rumble-red" : "kerb-rumble-white",
        ),
      );
      return [sand, wall, ...stripes];
    },
  };
}

const R2_CURVES = [
  "c8206-r2-curve",
  "c8193-racing-curve",
  "c8234-r2-half-curve",
  "c7007-lane-change-curve",
  "c7008-lane-change-curve",
  "c7009-lane-change-curve",
  "c7010-lane-change-curve",
];

const STRAIGHTS = [
  "c8505-extra-long-straight",
  "c8205-straight",
  "c8222-half-straight",
  "c8200-quarter-straight",
  "c8236-short-straight",
  "c8246-sideswipe-narrowing",
  "c8246-sideswipe-expanding",
  "c8210-straight-crossover",
  "c7018-start-grid",
  "c8545-powerbase",
  "c8211-leap-ramp",
  "c7036-straight-lane-change",
  "c7000-sensor-straight",
  "c7016-single-lane-half-straight",
];

// C8240 R1 Outer Borders — 45° kerb on the outside of any R1 curve (outer edge
// 214 mm). Ships 4 per pack; here as one placeable 45° section. Fits the C8202
// 45° curve (one section), the C8201 90° hairpin (two sections, side by side) and
// two C8278 half-curves.
export const c8240: PieceDef = makeBorder({
  id: "c8240-r1-outer-border",
  name: "C8240 R1 Outer Border (45°)",
  centreRadius: 136,
  angleDeg: 45,
  borderFor: ["c8202-r1-curve", "c8278-r1-half-curve", "c8201-r1-hairpin"],
});

// C8228 R2 Outer Border, Kerb & Barrier — 45° kerb on the outside of any R2
// curve (outer edge 370 mm). Ships 4 per pack; here as one placeable 45°
// section. Fits the C8206 45° curve, the C8203 racing curve (R2 90°, two
// sections), and a run of two C8234 half-curves that together make a 45° bend.
export const c8228: PieceDef = makeBorder({
  id: "c8228-r2-outer-border",
  name: "C8228 R2 Outer Border (45°)",
  centreRadius: 292,
  angleDeg: 45,
  borderFor: R2_CURVES,
});

// C8239 R2 Outer Border, Kerb & Barrier — the 22.5° half-section, for dressing
// R2 bends built from C8234 half-curves. Same R2 outer edge (370 mm) and host
// set as C8228; the finer arc just subdivides longer hosts into more slots.
export const c8239: PieceDef = makeBorder({
  id: "c8239-r2-outer-border-half",
  name: "C8239 R2 Outer Border (22.5°)",
  centreRadius: 292,
  angleDeg: 22.5,
  borderFor: R2_CURVES,
});

// C8224 R3 Outer Border, Kerb & Barrier — 22.5° kerb on the outside of the R3
// curve (outer edge 526 mm). R3 only ships as a 22.5° curve (C8204), so that's
// the lone host; a run of joined C8204s merges into one arc for more slots.
export const c8224: PieceDef = makeBorder({
  id: "c8224-r3-outer-border",
  name: "C8224 R3 Outer Border (22.5°)",
  centreRadius: 448,
  angleDeg: 22.5,
  borderFor: ["c8204-r3-curve"],
});

// C8238 R4 Outer Border, Kerb & Barrier — 22.5° kerb on the outside of the R4
// curve (outer edge 682 mm). R4 only ships as a 22.5° curve (C8235), so that's
// the lone host; a run of joined C8235s merges into one arc for more slots.
export const c8238: PieceDef = makeBorder({
  id: "c8238-r4-outer-border",
  name: "C8238 R4 Outer Border (22.5°)",
  centreRadius: 604,
  angleDeg: 22.5,
  borderFor: ["c8235-r4-curve"],
});

// C8279 R1 Inner Border — sand filling the hub of an R1 bend, from the track's
// inner edge (58 mm) almost to the centre; no kerb or barrier. The real piece is
// a 180° half-disc scored at 22.5° so it snaps apart into up to 8 sections;
// modelled here as the practical 45° section, mirroring the C8240 outer section.
export const c8279: PieceDef = makeHubBorder({
  id: "c8279-r1-inner-border",
  name: "C8279 R1 Inner Border (45°)",
  centreRadius: 136,
  angleDeg: 45,
  borderFor: ["c8202-r1-curve", "c8278-r1-half-curve", "c8201-r1-hairpin"],
});

// C8280 R2 Inner Border, Kerb & Barrier — 22.5° of kerb and barrier on the
// inside of an R2 bend (inner edge 214 mm). Same R2 host set as the R2 outer
// borders (C8228 / C8239).
export const c8280: PieceDef = makeInnerBorder({
  id: "c8280-r2-inner-border",
  name: "C8280 R2 Inner Border (22.5°)",
  centreRadius: 292,
  angleDeg: 22.5,
  borderFor: R2_CURVES,
});

// C8225 R2 Inner Border, Kerb & Barrier — the 45° R2 inner section (inner edge
// 214 mm). Same R2 host set as C8280, one section per 45° bend.
export const c8225: PieceDef = makeInnerBorder({
  id: "c8225-r2-inner-border",
  name: "C8225 R2 Inner Border (45°)",
  centreRadius: 292,
  angleDeg: 45,
  borderFor: R2_CURVES,
});

// C8281 R3 Inner Border, Kerb & Barrier — 22.5° on the inside of the R3
// curve (inner edge 370 mm). R3 only ships as the 22.5° C8204.
export const c8281: PieceDef = makeInnerBorder({
  id: "c8281-r3-inner-border",
  name: "C8281 R3 Inner Border (22.5°)",
  centreRadius: 448,
  angleDeg: 22.5,
  borderFor: ["c8204-r3-curve"],
});

// C8282 R4 Inner Border, Kerb & Barrier — 22.5° on the inside of the R4
// curve (inner edge 526 mm). R4 only ships as the 22.5° C8235.
export const c8282: PieceDef = makeInnerBorder({
  id: "c8282-r4-inner-border",
  name: "C8282 R4 Inner Border (22.5°)",
  centreRadius: 604,
  angleDeg: 22.5,
  borderFor: ["c8235-r4-curve"],
});

// C8223 Half-Straight Border, Kerb & Barrier — 175 mm (half a standard
// straight), the full 64 mm cross-section. Runs alongside the edge of any straight run long
// enough to hold it, on either side, regardless of how the run is composed.
export const c8223: PieceDef = makeStraightBorder({
  id: "c8223-half-straight-border",
  name: "C8223 Half-Straight Border",
  length: 175,
  borderFor: STRAIGHTS,
});

// C8233 Lead-In / Lead-Out Sports Borders — a mirrored pair, standard-straight
// length (350 mm), tapering from the full 64 mm down to rumble and barrier alone.
// The two taper directions let you ease the border in or out, and (with the
// edge flip) dress either side of the track symmetrically.
export const c8233LeadIn: PieceDef = makeStraightBorder({
  id: "c8233-lead-in-border",
  name: "C8233 Lead-In Border",
  length: 350,
  borderFor: STRAIGHTS,
  taper: "in",
});

export const c8233LeadOut: PieceDef = makeStraightBorder({
  id: "c8233-lead-out-border",
  name: "C8233 Lead-Out Border",
  length: 350,
  borderFor: STRAIGHTS,
  taper: "out",
});