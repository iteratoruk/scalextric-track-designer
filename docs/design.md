# Scalextric Track Designer — Design Notes

A browser-based track designer for Scalextric slot-car layouts. Static SPA,
deployable to GitHub Pages.

## Goals (v1)

- A scaled canvas representing a room, on which a circuit is built.
- A palette of track pieces, drag-and-drop onto the canvas.
- Snapping: pieces clip together end-to-end automatically.
- Select / rotate / delete pieces.
- New / Save / Load (browser storage) / Export (PNG; PDF later).

Out of scope for v1: digital track features (lane changers, pit lanes, power),
elevation, multi-circuit overlays, freeform room polygons
(v1 ships with a rectangular room; rectilinear polygon editor is v2).

## Stack

- **Vanilla TypeScript + Vite.** No framework.
- **SVG** for canvas rendering. Crisp at any zoom, easy to serialize for export,
  hit-testing comes for free, and snap math stays simple.
- **localStorage** for persistence; **canvas → toBlob** for PNG export.
- **jsPDF** (added later) for PDF export.

## Units & coordinate system

- World units: **millimetres**. Real piece dimensions live in the catalogue
  unchanged from manufacturer specs.
- SVG `viewBox` is in mm. CSS sizes the SVG; the viewBox handles zoom.
- Origin (0, 0) is the top-left of the room.
- Angles in degrees, clockwise (matching SVG `transform="rotate(deg)"`).

## Data model

```ts
type Vec = { x: number; y: number };

// A connector is one end of a track piece. Direction is the OUTWARD-facing
// angle of the connector — i.e. the way the next piece would extend.
type Connector = { pos: Vec; angle: number };

// Catalogue piece (intrinsic geometry, no world placement).
type PieceDef = {
  id: string;                 // e.g. "straight-standard"
  name: string;
  // Connectors in the piece's local frame (origin at piece's anchor).
  connectors: [Connector, Connector];
  // SVG fragment (returns <g> children) drawn in the piece's local frame.
  render(): SVGElement[];
  // Bounding box in local frame, for thumbnails and hit assist.
  bbox: { w: number; h: number };
};

// Placed piece on the canvas.
type Placed = {
  uid: string;                // instance id
  defId: string;              // -> PieceDef
  pos: Vec;                   // world position of the local origin
  rotation: number;           // degrees, clockwise
  // Which of this piece's connectors are mated to which neighbour.
  // Index = connector index on this piece; value = { uid, connectorIdx } or null.
  mates: [Mate | null, Mate | null];
};

type Mate = { uid: string; connectorIdx: 0 | 1 };

type Track = {
  version: 1;
  name: string;
  room: { w: number; h: number };   // mm
  pieces: Placed[];
};
```

## Catalogue (v1)

Two pieces to validate the design loop end-to-end. Dimensions are approximate
Sport-track values; refine when the user supplies authoritative data.

- **Standard straight** — 350 mm × 152 mm. Connectors at the two short ends,
  facing outward along the long axis.
- **Standard curve (R2)** — 22.5° arc, 350 mm radius to slot centre, 152 mm
  track width. Eight pieces complete a 180° turn.

A piece's local frame puts connector 0 at the origin, pointing in the −x
direction (so a straight extends along +x, and a curve sweeps clockwise from
+x toward +y by default).

## Snapping

When a piece is placed or moved:

1. Compute world-space position+angle of each of its free connectors.
2. For every other piece, compute world-space position+angle of free connectors.
3. If any pair is within the snap radius (see below), snap:
   - Translate the moving piece so its connector position equals the target's.
   - Rotate so the moving connector faces *opposite* the target connector
     (mating direction = target.angle + 180°).
   - Record a `Mate` on both sides.
4. If both ends of the moving piece can snap, prefer the closer one; the other
   only snaps if its geometry already lines up (don't tear the piece).

### Snap radius

Snapping belongs to the drop gesture, not to the track, so its reach is a
distance on screen: **16 px at any zoom** (`SNAP_REACH`). A fixed world distance
was tiny when zoomed out (the old 15 mm was about 3.5 px with the whole room in
view) and grabby when zoomed in. The reach is capped at **60 mm** of real track,
so a zoomed-out drop can never stretch to the wrong end: parallel tracks are at
least 156 mm apart. Borders, which snap to one exact slot per host, reach twice
as far (`BORDER_SNAP_REACH`: 32 px, at most 100 mm). `snapRadius()` turns a reach
into millimetres at the current zoom; the pure snap functions take the radius as
a parameter.

Among pairs in range, each degree of rotation a snap needs costs radius/180 mm
of score, so a full 180° flip costs the whole radius: an end that would have to
be turned round always loses to an in-range end that needn't be.

While a piece or chain is dragged, every free end it could attach to is ringed
at the current radius, and the one it will attach to if dropped now is
highlighted. A border shows a ghost of itself in the slot it will take. Both work
for pieces dragged in from the palette too: browsers hide a drag's data until it
is dropped, so the palette tells the canvas which piece it is carrying.

The preview and the drop both ask `findDropSnap`, so what is shown is what
happens. A border riding on a dragged curve stays with it, however close it
passes to another curve.

Loop closure doesn't use the snap radius: whether a loop closes is for the
joints to decide, never the zoom.

### Borders (accessories)

Borders (kerbs) don't mate end-to-end — they clip onto the *outside* of a
curve. A border `PieceDef` carries **no connectors** and a `borderFor` list of
the curve def-ids it fits; it's built in the host curve's own local frame, so
overlaying the two origins lays the kerb exactly on the outer edge. `Placed`
gains an optional `host` (the curve's uid). On drop/move, `findBorderSnap`
overlays a nearby border onto a matching host. Hosts expose their `arc`
(centre-of-curvature radius + sweep). `findBorderSnap` groups candidate hosts by
shared centre of curvature, so curves joined into a smooth bend (e.g. two R2
half-curves) merge into one continuous host arc. Each contiguous run offers
section-sized slots stepped from every section boundary (so a long single piece
and a run of short ones both expose every valid placement); the border snaps to
whichever it was dropped nearest, attaching to the section that holds the slot's
start. `connectedComponent` then pulls hosted borders along when the host is
dragged or rotated (one-directional — grabbing the border alone just repositions
it). C8240 (R1, 45°) and C8228 (R2, 45°) are the first such pieces: one section
borders a 45° curve, two wrap a 90° curve, and one spans two joined half-curves.
Inner borders reuse all of this but render on the inside edge.

Every border shares one cross-section (`BORDER_PROFILE` in
`src/catalogue/border.ts`), measured outward from the track edge: a 13 mm
red/white rumble strip, sand, then a 10 mm barrier, 64 mm in all. Inner borders
mirror it inward; lead-in / lead-out borders taper it to rumble and barrier
alone (27 mm); C8279 is sand filling the R1 hub to 5 mm from the centre. The
figures come from Scalextric's to-scale product diagrams (`docs/borders/`,
measured against the 156 mm track) and the official Track Designer models,
which agree to about a millimetre; the track-sections sheet names every border,
inner ones included, "kerb & barrier". The barrier is drawn because it is part
of the real footprint, which matters when planning against walls and furniture.

**Straight borders** (C8223) are the linear analogue: `findBorderSnap` dispatches
on the border kind (`arc` → concentric curve snap; `straight` → edge snap). The
edge snap groups collinear straights pointing the same way into one run (distance
along the line replaces angle around the centre of curvature), then offers
length-sized slots along it on either track edge — the far edge via a 180° flip.
Hosts (straights) expose their length through `bbox.w`, so no extra metadata is
needed; the `host` ride-along is shared with the curve borders.

### Closing loops within joint tolerance

Pieces are rigid ideals, but real joints flex a little, so a circuit that slots
together on the floor can miss by several millimetres in ideal geometry
(circuit-01, built physically, misses by about 13 mm around a 25-joint loop).
Where that gap shows up is only an artefact of which joint was closed last, so
closure must not depend on placement order.

`closeLoops` in `src/layout/closure.ts` handles it. After a drop has snapped, it
looks for pairs of free ends on the dropped pieces that would close a loop in
the same connected layout and make a near miss (see below), closest first. For
each, it re-derives every placement in that layout from the ideal geometry and
finds the least total flex (sum of squares, each joint's flex measured in units
of its slack) that closes every loop exactly. The joint is accepted only if no
joint then flexes beyond `JOINT_SLACK`; otherwise the layout is left exactly as
it was. The settled layout is rigidly re-aligned onto where it already sat, and
hosted borders keep their exact placement on their host.

Least squares, rather than minimising the worst joint, mirrors how strained
plastic actually settles: a slightly strained joint behaves like a stiff spring,
and the layout comes to rest at the least stored strain. The per-joint check
then makes sure the designer never claims a closure that would force real track.
The cost is that a loop right at the limit may be refused even though some other
distribution of flex would just fit; at that point real track would feel forced
too.

`JOINT_SLACK` starts at **0.5 mm and 0.5° per joint**, from a spike against
circuit-01 (#42): its four loops close with the worst joint at 0.06 mm and
0.38°, 75 % of budget, identically whichever joint is closed last. The
correction comes out almost entirely as rotation, since a fraction of a degree
at one joint swings everything downstream. Tighter loops forgive less: a 9 mm
misfit settles at 55 % of budget around eight R2 curves and 98 % around eight R1
curves, and is refused across four R1 hairpins. The values (and the equal
weighting of millimetres against degrees) are working assumptions to refine.

### Reporting open loops

A loop that can't close within joint tolerance stays open, and the designer
says so. `openLoops` reports every **near miss**: two free ends of the same
connected layout closer than the shortest straight (78 mm, C8236) and turned
less than the smallest curve angle (22.5°). Those limits come from the
catalogue: a smaller gap is one no piece could fill, so only the joints could
close it; anything bigger is track not yet laid, and isn't flagged. Each free
end belongs to at most one report, its closest, so loops sharing a piece (a
C8210) are reported separately. The canvas rings each gap in a dashed warning
colour labelled with its size ("touching" when the ends meet but aren't joined,
and the angle from 0.5°), and the status bar
counts open loops.

## Interaction

- **Drag from palette** → drop on canvas creates a new piece at cursor; runs
  snapping immediately.
- **Click** a piece → select (highlight via stroke).
- **Double-click** a piece → detach: clears its `mates` and marks it free to
  drag without re-snapping until released.
- **Hover** over or press on a piece → tints everything a drag would move: the
  whole chain it is joined into, with its borders. A border moves alone, so only
  it is tinted. The tint is separate from the orange selection outline, which
  marks the one piece Delete acts on. Hovering over a rotation handle shows what
  it will turn.
- **Drag** a piece → moves it; snapping runs on drop. A press becomes a drag only
  after 4 px of travel on screen; until then nothing moves and a hosted border
  stays clipped on, so a slightly unsteady click is still just a click.
- **Delete / Backspace** → remove selected piece; clear neighbours' mates.
- **R / Shift+R**, or the handles → turn the selected piece by 22.5°
  (`ROTATE_STEP_DEG`, the smallest curve angle, which every curve is a multiple
  of), along with everything joined to it: a joined chain turns as one
  layout, just as it drags as one, so rotating never breaks a joint. It turns
  about the selected piece's lowest-numbered joined end, so turning back
  retraces it exactly; a free piece turns about its origin. To re-orient one
  piece of a chain, detach it first. Nothing snaps after a turn, because a
  detached piece still sits against its old neighbours and would be turned
  straight back; the next drag snaps it. A border on a host doesn't turn.
- **Ctrl/Cmd+Z** → undo; **Ctrl/Cmd+Shift+Z** or **Ctrl+Y** → redo.
- **Escape** → deselect.
- **Wheel** → zoom; **space-drag** → pan.
- **F**, or the toolbar button → zoom to fit: the whole room, and any piece lying
  outside it, with a 300 mm margin. It is also the view the app opens with.

### Controls drawn over the track

Rotation handles, free-end dots and open-loop rings are sized in **screen
pixels**, so they stay visible with the whole room in view and don't cover the
track when zoomed in. Each is drawn in a group whose `onScreen()` transform
cancels the zoom, and the overlay is redrawn when the zoom or window changes.
Snap rings are the exception: their size shows the real snap radius.

### Undo and redo

History is kept per **gesture**, not per change: one drop can add a piece, snap
it and settle a whole circuit, and undo reverses all of that in one step. The
store wraps each gesture in `gesture()`, or `beginGesture()` / `commitGesture()`
for a drag, and records the track as it was beforehand, only if the gesture
changed it. Entries are whole tracks as JSON text: small at this scale, and safe
from later in-place edits. The last 100 are kept. New and Load can be undone.
Selection, pan and zoom are not history. Any new way of changing the track must
run inside a gesture, or it can't be undone.

## Persistence

- `localStorage` key: `scalextric:tracks` → `Record<string, Track>` (name → track).
- Save prompts for a name; load shows a picker of saved names.
- "New" clears the canvas after confirming if dirty.

## Export

- **PNG**: serialize the SVG, draw to an offscreen `<canvas>`, `toBlob` →
  download.
- **PDF**: deferred (jsPDF + svg2pdf, or canvas-to-image embed).

## Project layout

```
index.html
package.json
tsconfig.json
vite.config.ts
docs/design.md
src/
  main.ts
  style.css
  types.ts
  catalogue/
    index.ts          # registry
    straight.ts
    curve.ts
  state/
    store.ts          # in-memory state + subscribe()
    persistence.ts    # localStorage save/load
  canvas/
    canvas.ts         # SVG controller, pan/zoom, hit testing
    room.ts           # room boundary
    piece.ts          # render placed piece, selection highlight
    snap.ts           # snapping math
  layout/
    closure.ts        # closing loops within joint tolerance
  palette/
    palette.ts        # sidebar + drag source
  ui/
    toolbar.ts        # New / Save / Load / Export
    export.ts         # PNG export
```

## GitHub Pages

`vite.config.ts` uses `base: './'` so relative asset URLs work under
`/scalextric-track-designer/`. A GitHub Action (later) builds `dist/` and
publishes to the `gh-pages` branch.