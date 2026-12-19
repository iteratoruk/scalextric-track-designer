export type Vec = { x: number; y: number };

/** An end of a piece. `singleLane` marks one that is one lane wide; its position
 *  is then the middle of that lane. `height` is how high a bridge holds it above the
 *  floor, in mm. */
export type Connector = { pos: Vec; angle: number; singleLane?: true; height?: number };

/** A stretch of centre line whose left-hand track edge is clear, so that a
 *  straight border can run alongside it. Heads off from `from` at `angle`. At a
 *  `blocked` end other track crosses it, so a border can't hang over that end. */
export type StraightEdge = { from: Vec; angle: number; length: number; blocked?: "start" | "end" };

/** A lane a car can follow from one end of a piece to another. Each end is a
 *  connector, and the side of it the lane is on, looking out: -1 for left, 1 for
 *  right, or 0 in the middle of a single-lane end. */
export type Lane = {
  /** Where its slot runs, as an SVG path in the piece's local frame. */
  path: string;
  length: number;
  ends: [LaneEnd, LaneEnd];
};
export type LaneEnd = { idx: number; side: -1 | 0 | 1 };

export type PieceDef = {
  id: string;
  name: string;
  /** Connectors in the piece's local frame. Length is fixed per piece type (2 for
   *  straights and curves, 4 for crossovers, etc.). Borders carry none — they
   *  attach concentrically to a host piece rather than mating end-to-end. */
  connectors: Connector[];
  render(): SVGElement[];
  bbox: { x: number; y: number; w: number; h: number };
  /** The floor it covers: one shape, or several that overlap. */
  outline: Vec[][];
  /** Arc geometry for curved pieces (and the borders that wrap them), in the
   *  piece's local frame: centre of curvature at (0, centreRadius). Lets a
   *  border find each section-sized slot around a longer host arc. */
  arc?: { centreRadius: number; angleDeg: number };
  /** Straight-border marker: this border snaps along the edge of a straight run
   *  (rather than concentrically onto a curve). `length` is its run length. */
  straight?: { length: number };
  /** Where a straight border can lie along this piece, in its local frame. */
  edges?: StraightEdge[];
  /** The lanes cars keep to. Ways across on a Digital lane change, and into the pits,
   *  are only drawn. Borders have none. */
  lanes?: Lane[];
  /** If present, this piece is a border accessory that snaps onto any placed
   *  piece whose defId is listed here — concentrically if it has `arc`, or along
   *  the edge if it has `straight`. */
  borderFor?: string[];
  /** Works only with a Digital powerbase, so the palette lists it apart. */
  digital?: true;
  /** Can be put on banking supports. */
  bankable?: true;
  /** No longer sold new. */
  discontinued?: true;
};

export type Mate = { uid: string; connectorIdx: number };

export type Placed = {
  uid: string;
  defId: string;
  pos: Vec;
  rotation: number;
  /** One entry per connector on the def; `null` means free, otherwise mated.
   *  Single-lane track joined to half a two-lane end is recorded after those: see
   *  layout/ends.ts, which is how to read and change them. */
  mates: (Mate | null)[];
  /** For border pieces: the uid of the host piece this border is clipped onto.
   *  The border keeps its own pos/rotation, in the slot it took, and rides along
   *  when the host moves. */
  host?: string;
  /** How high the builder holds each end above the floor, in mm, with `null` for
   *  one they leave to find its own level. Left out if they hold none. Both sides
   *  of a joint record it; layout/heights.ts works out the rest. */
  heldAt?: (number | null)[];
  /** On supports that lift the outer edge: see layout/banking.ts. Its ends' heights
   *  are then those of its inner edge. */
  banked?: true;
};

/** A rectangle added to the room, or cut out of it. The room is the shape left by
 *  applying them in order. */
export type RoomRect = { op: "add" | "remove"; x: number; y: number; w: number; h: number };

export type Track = {
  version: 2;
  name: string;
  room: RoomRect[];
  pieces: Placed[];
};