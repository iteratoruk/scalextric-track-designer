# Scalextric Track Designer — Design Notes

A browser-based track designer for Scalextric slot-car layouts. Static SPA,
deployed to GitHub Pages.

## Goals (v1)

- A scaled canvas representing a room, on which a circuit is built.
- A palette of track pieces, drag-and-drop onto the canvas.
- Snapping: pieces clip together end-to-end automatically.
- Select / rotate / delete pieces.
- New / Save / Open (browser storage) / Export (PNG, JSON, printed plan).

Out of scope for v1: digital track features (lane changers, pit lanes, power),
multi-circuit overlays, diagonal walls.

## Stack

- **Vanilla TypeScript + Vite.** No framework.
- **SVG** for canvas rendering. Crisp at any zoom, easy to serialize for export,
  hit-testing comes for free, and snap math stays simple.
- **localStorage** for persistence; **canvas → toBlob** for PNG export.

## Units & coordinate system

- World units: **millimetres**. Real piece dimensions live in the catalogue
  unchanged from manufacturer specs.
- SVG `viewBox` is in mm. CSS sizes the SVG; the viewBox handles zoom.
- Origin (0, 0) is the top-left of the default room. A room drawn by hand can
  have its corner anywhere; the rulers and grid measure from that corner.
- Angles in degrees, clockwise (matching SVG `transform="rotate(deg)"`).

## Data model

The types are in [`src/types.ts`](../src/types.ts), which is authoritative. This
section explains the ideas behind them.

A **`PieceDef`** is a piece as made: a rigid ideal with exact geometry in its own
local frame, a `render()` that draws it, and a bounding box. A **`Placed`** is
where one copy of it came to rest: a position, a rotation, and what it is
attached to. A **`Track`** is a named room and the pieces placed in it, and is
what gets saved, exported and undone. Nothing about a placement ever changes the
piece itself.

The room is an ordered list of rectangles, each added to it or cut out of it, and
its shape is what is left after applying them all
(`src/layout/room.ts`). Keeping the rectangles, rather than just the outline,
keeps saved layouts simple and leaves room for editing them. Layouts saved as
version 1, whose room was only a width and height, are upgraded as they load.

Pieces attach in two ways:

- **Track mates end to end.** Each end of a track piece is a `Connector`: a
  point, and the direction it faces outward, which is the way the next piece
  would extend. Straights and curves have two, crossovers four. `Placed.mates`
  has one entry per connector, naming the piece and connector it is joined to, or
  `null` when that end is free. A joint is recorded on both pieces.
- **Borders clip onto a host.** A border has no connectors. Its def lists the
  pieces it fits in `borderFor`, and is marked as following either a curve
  (`arc`) or a straight (`straight`). Once clipped on, its `Placed.host` names the
  piece it rides on, and it keeps its own position and rotation there, because a
  long host offers several slots.

Curves also carry an `arc`, their centre-line radius and sweep, which is how a
border finds its slots around them. How hosts are grouped into longer runs is
described under [Borders](#borders-accessories).

## Catalogue

Each piece is one call to a factory in `src/catalogue/`, registered in
`index.ts`. The README's table lists every piece with its dimensions. Two facts
shape the whole system:

- **Track is 156 mm wide, and the bends nest.** Each radius's outer edge is the
  next one's inner edge, at 214, 370, 526 and 682 mm, so the centre lines of R1
  to R4 are 136, 292, 448 and 604 mm.
- **Every curve turns through a multiple of 22.5°**, so every end of every piece
  faces a multiple of 22.5° too, and one rotation step reaches them all.

Slots run 39 mm either side of the centre line. In the C8201 hairpin both run
towards the outside of the bend, so the C8246 chicanes that lead into and out of
it are a handed pair: the outer slot runs straight, and the other sweeps across.
Slots are only drawn. Nothing stops pieces joining whose slots don't line up.

### Single-lane track

The C7016 straight, the C7017 curve and the narrow end of each pit lane are one lane
wide, 78 mm. Such an end (`singleLane` on its connector) joins either half of a
two-lane end, so a pit entry can leave from one lane while single-lane straights
carry the other past it. Its position is the middle of the lane, so it fits either
half without being turned round.

Nothing keeps the two lanes side by side. Each has its own rails, so one can leave the
other, take any route and rejoin, and `circuitsOf` measures each along its own.

A two-lane end is still one joint: whole to whole, or a single lane on either half or
both. Two two-lane ends never join one lane across. `Placed.mates` has an entry per
connector, and grows two more for each connector's halves only while one is joined.
`src/layout/ends.ts` numbers them and is the only place that knows how: use its
`freeEnds` for what could be joined, `openEnds` for what to show and count, `canJoin`
for what fits what, and `withMate` to change a join.

Until this existed, a C7017 took up the whole of a two-lane end. `readTrack` moves
those joints to the half the piece lies against, without moving the piece.

Each pit lane is an entry and an exit, drawn so that cars go towards +x. The shapes
are mirror images in pairs (a right-hand entry turned round is a left-hand exit), but
they are sold as different pieces, so each is listed.

In a straight or curve's local frame, connector 0 is at the origin, facing −x: a
straight extends along +x, and a curve sweeps clockwise from +x toward +y, about
a centre at (0, centre-line radius). A crossover's origin is its crossing point.

### How pieces are drawn

`render()` returns plain shapes, each with a class saying what it is: `body`,
`rail`, `slot`, `seam`, `hatch` and so on. The helpers that make them are in
`src/catalogue/draw.ts`. How each class looks is in **`src/drawing.css`**, which
the page loads and the PNG export embeds, so a picture always matches the screen.
It can't use the app's custom properties, as a PNG has none.

A lane is one broad rail with its slot drawn along the middle, leaving a rail
showing either side. A seam marks each end, so joints show. Markings are our own
drawings of what is on the real pieces: the C8210's yellow and black crossing, the
C8295's corner posts, and the C8246's hatching, which fills the strip between the
lane that swerves and the near edge. Its stripes lean the same way on both of the
pair, although the pieces are handed. (Plain C8246s are sold too. The hatched ones
are easier to spot.) The C8211's chevrons and the C7018's grid boxes both face the
way cars go, and the C7036 has a sensor dot on each lane at the end they enter by.
The dot on the C7007 to C7010 lane change curves is our own, to show the same thing:
turned round, an out-to-in left is drawn just like an in-to-out right.

The C8545's sockets stand out to one side. They count as part of the piece, so they
need floor to stand on, and a border can only go along its other side.

## Snapping

When a piece or chain is dropped, its free ends are compared with every free end
on the rest of the track. The best pair within the snap radius is joined: the
dropped pieces move together, as one rigid layout, so that the two ends meet and
face each other, and the joint is recorded on both. Only one pair is joined this
way. If the drop also brings other ends together, that closes a loop, which is
handled [separately](#closing-loops-within-joint-tolerance).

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
highlighted. A ghost of the piece that will join shows where it will lie; for a
border, that is the slot it will take. Both work
for pieces dragged in from the palette too: browsers hide a drag's data until it
is dropped, so the palette tells the canvas which piece it is carrying.

The preview and the drop both ask `findDropSnap`, so what is shown is what
happens. A border riding on a dragged curve stays with it, however close it
passes to another curve.

Loop closure doesn't use the snap radius: whether a loop closes is for the
joints to decide, never the zoom.

### Borders (accessories)

Borders (kerbs) don't mate end-to-end — they clip onto the outside or the inside
of a curve, or along either edge of a straight.

Real track has a gulley under each edge that borders clip into, so a border can
go on any piece it fits, and across the joints between them.
`findBorderSnap` works this out in three steps:

1. Each host offers **edges**: stretches a border can lie along. A curve offers
   its arc. A straight offers both sides, each followed in the direction that
   keeps the border on its left, so it doesn't matter which way round the piece
   was laid. Each arm of the crossroads offers both sides as far as the other
   track. The bridge (C8295) offers none, because its posts stand just there.
2. Edges that meet end to end are strung into **runs**, allowing 1 mm and 1° at
   each joint. They can't be required to line up exactly: closing a circuit
   shares its misfit round the joints, which leaves every piece slightly askew.
3. Each run offers **slots** lined up with every joint, at either end of the
   border, and whole border lengths from there. The border takes the nearest free one
   and belongs to the piece it starts on.

Nearest is by the middle of the border as it is seen, not by its `pos`, which is on the
host's centre line, far from the border, and swings round as it turns. Its turn
hardly counts: the track decides which way a border faces, and one fresh from the list
hasn't been turned. A slot is taken if a clipped border covers more than a tenth of it, so
dropping several in the same place fills the bend rather than stacking them. For the same
reason the mouse holds a border from the list by its middle, though it holds track by its
first end.

The only test is that the border fits: the right radius for a curve, or any
straight. It can be longer than its run and hang past the end, as it can on the
floor, so long as at least 30 mm (or 5°) of it is held. It can't hang over the
middle of a crossroads, where the other track is. Borders aren't checked against
the track beyond their run: they rarely clash, and where they do that is the builder's
call.

Borders are built in their host's own local frame, so overlaying the two lays the
kerb exactly on the track's edge, outside or inside a bend. `connectedComponent`
pulls hosted borders along when the host is dragged or rotated. That works one
way only: dragging a border just repositions it.

Every border shares one cross-section (`BORDER_PROFILE` in
`src/catalogue/border.ts`), measured outward from the track edge: a 13 mm
red/white rumble strip, sand, then a 10 mm barrier, 64 mm in all. Each rumble
stripe is 12.5 mm long at any radius, give or take what a whole number of pairs
needs. Inner borders
mirror it inward; lead-in / lead-out borders taper it to rumble and barrier
alone (27 mm); C8279 is sand filling the R1 hub to 5 mm from the centre. The
figures come from Scalextric's to-scale product diagrams (`docs/borders/`,
measured against the 156 mm track) and the official Track Designer models,
which agree to about a millimetre; the track-sections sheet names every border,
inner ones included, "kerb & barrier". The barrier is drawn because it is part
of the real footprint, which matters when planning against walls and furniture.

### Heights

Track is drawn flat, but it has height. Only joints are given heights, because that is
where real track is held up; the slope of each piece follows from its ends
(`src/layout/heights.ts`). A height comes from one of three places:

- **The piece.** The C8295 fixes its own ends: 0 for the road below and 70 mm for the
  one above (`Connector.height`). They can't be changed.
- **The builder**, who holds a joint at a height. `Placed.heldAt` records it on every
  piece at the joint, so it outlasts any one of them being taken away. If pieces held
  at different heights are then joined, the higher counts.
- **The track round it**, for all other joints. Track comes down from each raised joint
  at no more than a sound ramp's slope, and the first joint far enough away to have
  reached the floor lies on it. Between heights that are given or on the floor, it
  slopes evenly. A loose end lies on the floor, so half-built ramps show as too steep
  until they are long enough. A loop too short for full ramps, held at one joint,
  comes down to the floor at the joint furthest from it.

These heights are worked out afresh each time, never saved. Where track branches, as at
a crossroads, "evenly" means that no piece is steeper than it has to be. Of all the ways
from one known height to another, the steepest is sloped evenly first; its joints are
then known, and the next steepest is taken, and so on. Averaging each joint's neighbours
instead would put too much of the climb before a branch, and call a sound ramp too steep.

A sound ramp climbs 70 mm in 875 mm of track (8%), which is how the official Track
Designer's own layouts reach a C8295. On such a slope a 350 mm straight covers about
1 mm less floor; that is ignored, and so nothing moves on the plan when heights change.

`src/layout/crossings.ts` finds track that shares floor with track it isn't joined to.
The space between them should be at least the 62 mm under a C8295, the one gap cars are
known to fit through. Anything less is ringed, as too low or as an overlap. Overlaps of
less than about 10 mm are let go, since real joints flex. Like fit, all this only
advises. Track is drawn lowest first, with a shadow beside any that passes over other
track. Each arm of a crossroads slopes from its end to the height where the roads meet.

Heights are set with their own tool (H), which shows every joint: solid if held, dark
if a bridge fixes it, hollow if it finds its own level. The printed plan gives the
height of every raised joint.

### Banking

The C8296 and C8297 banked curves are ordinary curves on supports, as the owner
confirmed from the real thing, so they aren't in the catalogue. Banking is something
done to a placed R2 or R3 curve (`Placed.banked`, `src/layout/banking.ts`). It tilts
the curve by 10°, which lifts its outer edge 27 mm above its inner one. The heights of
its ends are those of the inner edge. Tilted track covers about 2 mm less floor, which
is ignored, as on a ramp.

Only the 45° and 22.5° curves can be banked: supports hold up each end of those, and a
rigid 90° piece couldn't follow the bank round. Nothing is said about the twist between
a banked curve and flat track, as we don't know how much a joint can take.

On the plan, banking has a line along the raised edge with strokes pointing down from
it, as maps show a slope. The printed list counts banked curves separately, so that it
shows how many need supports. The supports themselves (C8226, C8298) aren't listed, as
we don't know how many a given height or bank needs.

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
hosted borders keep their exact placement on their host. Each joint's effect on a loop
is worked out directly rather than by trying it, so a loop of 300 pieces closes in a few
milliseconds.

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

### One set of checks

The canvas, the status bar and the printed plan all need a layout's heights, crossings,
misfits and open loops. They get them from `checksOf` (`src/layout/checks.ts`), which
works each out once for as long as the layout stays the same. Track is edited in place,
so it compares what the layout contains, not the object.

### Reporting track that doesn't fit

`misfits` in `src/layout/fit.ts` finds the pieces that cross a wall or lie
outside the room or over a gap in it. Each def gives its true `outline`, with
arcs as many-sided shapes, so a curve can tuck round the corner of a chimney
breast that its box would hit. The outline is clipped against everything that
isn't room (`outsideRoom`). That finds a column hidden entirely under a piece,
which checking points along the outline would miss, and gives the exact part to
shade.

A piece may reach 3 mm past a wall before it counts. That is about how far one
joint's flex swings the end of the longest straight, so track laid along a wall
isn't flagged once its circuit closes. Borders are checked like any other piece.

It only advises. The canvas draws a dashed red line round the piece and the
status bar counts it, but it can be placed, moved, saved and exported as usual.
The marks aren't part of the PNG, which widens to take in track outside the room.

## The window

It is laid out as a measured plan: the drawing in the middle, tools down the left,
the list of pieces on the right, the layout's name and files along the top, and a
status bar below. Colours are custom properties at the top of `src/style.css`. Blue
is for anything the app adds to the drawing (selection, dimensions, snapping), so
it never looks like part of the track; yellow and red are left to the pieces, apart
from the red that marks an open loop or a piece that doesn't fit.

The **palette** works everything out from the catalogue (`src/palette/pieces.ts`):
which group a piece is in, its size, and what finds it. Pieces that need a Digital
powerbase (`digital`) have a group of their own, and those no longer sold
(`discontinued`) say so there and in the printed list. Everything
with a one-lane end shares a group, where the pit lanes are marked Digital only. Pictures share one scale,
set by the longest piece. Beside each is how many the layout uses.

The **status bar** suggests what can be done now, given the tool in hand and the
piece selected (`src/ui/hint.ts`). The full list of shortcuts is behind the ?
button.

**Dimensions** (`src/canvas/dimensions.ts`) give the room's overall width and
height, then the length of every other wall long enough on screen to hold its label.
They are drawn outside the room, over the canvas only, and aren't in the PNG. Walls
are drawn outside the floor too, so they take up none of it.

## Interaction

- **Drag from palette** → drop on canvas creates a new piece at cursor; runs
  snapping immediately. **Enter** on a palette item adds one in the middle of the
  view instead, so track can be laid without a mouse.
- **Click** a piece → select (highlight via stroke).
- **Double-click** a piece → detach: frees all its ends, or takes a border off
  its host. It stays where it is until dragged.
- **Hover** over or press on a piece → tints everything a drag would move: the
  whole chain it is joined into, with its borders. A border moves alone, so only
  it is tinted. The tint is separate from the blue selection outline, which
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
- **Shift+click**, or **Shift+drag** a box round pieces on empty floor → select several;
  **Ctrl/Cmd+A** → all. Dragging, R, B and Delete then work on them all, as one step to
  undo. Dragging moves everything any of them is joined to, as for one piece. Selected
  pieces that aren't all joined turn about the middle of them, keeping their places.
  `selectedUid` is the one piece selected, or null when there are several, so whatever
  only makes sense for one needn't know about the rest; `selected` has them all.
- **Ctrl/Cmd+D** → duplicate (`src/layout/duplicate.ts`). One piece is joined on to the
  original where it can be. A section is copied with the joints inside it and set down
  beside the original, not snapped, as it is most likely wanted elsewhere.
- **Arrow keys** → nudge 10 mm, or 1 mm with Shift, with everything joined on. Nothing
  snaps, or the last few millimetres couldn't be chosen. Holding one down is one step to
  undo. A clipped border stays where its host puts it.
- **Keys during a drag**: R turns and B banks what is in hand. A turn also moves where
  the drag counts as having started, or the next move would put each piece back in its
  old place, but turned. All other keys wait until the track is down.
- **Escape** → deselect.
- **Wheel** → zoom.
- **Drag empty canvas** → pan, leaving the selection alone; a plain click there
  deselects. **Space-drag** pans from anywhere, even over track.
- **F**, or the toolbar button → zoom to fit: the whole room, and any piece lying
  outside it, with a 300 mm margin. It is also the view the app opens with.

### Touch

Whether the app is being used by touch is whichever of mouse and finger was used last
(`src/canvas/touch.ts`), since some devices have both.

- **Two fingers** move and zoom the view. If the first had already begun to drag track or
  draw a rectangle, that is undone without trace (`cancelGesture`): it was only the start
  of a pinch. When one is lifted, the other goes on moving the view.
- **Palette.** Browsers only drag for a mouse, so pieces are carried by pointer events. A
  swipe along the list scrolls it, and one across it picks up a piece (`touch-action`).
  The piece is carried 50 px above the finger, full size once over the plan.
- **Tapping** a piece in the list adds it, as Enter does. It joins an open end of the
  selected piece if it can (`carryingOn`), so a run can be laid by tapping; otherwise it
  goes in the middle of the view.
- **Buttons** along the bottom of the plan turn, bank, free and delete the selected piece
  (`src/ui/actions.ts`). They replace the keys, and the handles beside the piece, which
  are small for a finger. Tapping twice doesn't free a piece, as it is too easy to do by
  accident. Duplicate is there too, and "Select more", which has taps add to what is
  selected as Shift does. There are no buttons to nudge: a finger can drag, and zoom in to
  do it finely.

Below 600 px wide, as on a phone held upright, the list is a strip under the plan.

### Controls drawn over the track

Rotation handles, free-end dots and open-loop rings are sized in **screen
pixels**, so they stay visible with the whole room in view and don't cover the
track when zoomed in. Each is drawn in a group whose `onScreen()` transform
cancels the zoom, and the overlay is redrawn when the zoom or window changes.
Snap rings are the exception: their size shows the real snap radius.

### Drawing the room

The Add to room and Cut out of room buttons each pick up a tool, which stays in
hand until Escape, the same button, or the other one. Dragging out a rectangle
adds it to the room, or cuts it out, as one undoable step. Corners snap to 50 mm,
or to 10 mm while Shift is held. Adding a rectangle that is already
inside the room does nothing, except on a new layout: there it becomes the room, which
is how to start with a smaller one. Rectangles apply in order, so adding over a gap
fills it in. One that would change nothing, or leave no room at all, is ignored.

The combined shape is drawn as one outline, with another round any gap inside it,
such as a column. Track is never moved or removed, even where the floor under it
is cut away.

### Rulers

Metric rulers run along the top and left of the canvas, in strips of their own so
they never cover the track. They don't pan; their ticks follow the view, with
zero at the top-left corner of the box round the room. Labelled ticks fall on round 1, 2 or 5 steps
at least 70 px apart, with ten ticks to each, in metres from 0.5 m apart and
centimetres below that. A line on each marks the pointer, including while a piece
is being dragged in from the palette. They are part of the window, not the
drawing, so they aren't in the PNG export.

### Undo and redo

History is kept per **gesture**, not per change: one drop can add a piece, snap
it and settle a whole circuit, and undo reverses all of that in one step. The
store wraps each gesture in `gesture()`, or `beginGesture()` / `commitGesture()`
for a drag, and records the track as it was beforehand, only if the gesture
changed it. Entries are whole tracks as JSON text: small at this scale, and safe
from later in-place edits. The last 100 are kept. New and Open can be undone.
Selection, pan and zoom are not history. Any new way of changing the track must
run inside a gesture, or it can't be undone.

## Lane lengths

Each piece lists its `lanes` (`src/catalogue/lane.ts`): where each slot runs, how long it
is, and which side of which end it meets. The drawing uses the same paths, so a lane can't
be measured in one place and drawn in another.

`circuitsOf` (`src/layout/laps.ts`) follows each lane from joint to joint until it meets
itself; one that comes to an end isn't a lap. Lanes that share a joint belong to the same
circuit, while two that only meet at a crossroads don't. With an odd number of racing
curves the two lanes are really one, which goes round twice: cars change sides each lap,
and both cover the same distance every two.

Cars are taken to stay in their lanes, so Digital lane changes and pit lanes don't count.
Lengths are along the plan, ignoring ramps and banking, which add well under 1% and nearly
the same to both lanes.

The status bar gives the lengths, longest first, for the only circuit or the one the
selected piece is in. Choosing them colours each lane on the plan to match. The printed
plan gives them for every circuit.

## Track box and shopping list

The **track box** is how many of each piece someone owns (`src/state/box.ts`). It lives
in `localStorage` under `scalextric:box`, apart from the layouts, since the same track
builds them all. It can be exported and imported to move it to another device.

The **shopping list** (`src/ui/shopping.ts`) is what a layout uses, less what is owned,
rounded up to whole packs. `src/catalogue/packs.ts` says what each pack holds, from
Scalextric's product pages. Pieces sold as a pair share a pack. The leap ramp only comes
in a pack with straights and sideswipes, so that is chosen first and the extras count
towards the rest; otherwise only packs of one part number are suggested. Finding the
cheapest mix of extension packs would need prices, which change. Pieces that no pack
holds are listed as ones to find second-hand.

Banked curves count as the ordinary curves they are, with a note that their supports come
in the C8296 and C8297 packs. The printed list includes what to buy.

## Saving and opening

Saved layouts live in `localStorage` under `scalextric:tracks`, as a record from
name to track, each with a `savedAt` time (`src/state/library.ts`). Layouts saved
before times were kept have none, and still open.

**Which saved layout is being edited** is held in the store, not guessed from the
name: an imported file can share a name with a saved layout and not be it. New and
Open can be undone, so each step of history carries the layout it belongs to.
Undoing Open therefore puts back the old layout's name and its place to save as
well as its track, and Save can't write one layout over another. Saving and
renaming aren't gestures, so undo doesn't reverse them.

**Unsaved changes** means the track differs from what was last saved, opened or
started, so undoing back to that point clears it. New, Open and Import ask first, and the browser asks before the page closes.

**Two tabs** can have the same layout open. The library remembers when each layout
opened or saved here was last saved, and Save asks before replacing a newer one.

**Damaged storage** is never written over. If the saved layouts can't be read, the next
save first copies what was there to `scalextric:tracks:damaged-<time>`.

**Unsaved work** is copied to `scalextric:unsaved:<tab>` after every gesture
(`src/state/recovery.ts`), and dropped once there is nothing to lose. When the app opens
it takes over the latest copy left by a tab that is no longer open, and shows it as
having unsaved changes. Each tab has its own copy and holds a Web Lock while it is open,
which the browser lets go however the tab closes; that is how the copies of open tabs
are told from those left behind.

**Reading a layout**, from a file or from storage, goes through `readTrack`
(`src/state/track-file.ts`), which upgrades old versions and checks that the
layout holds together: known pieces, the right number of ends, joins recorded by
both pieces. Two faults are mended rather than refused: joined ends more than 25 mm
apart are freed, and a border is unclipped from track it doesn't fit. Nothing moves. The rest of the app relies on that, so nothing should put a layout in
the store without it. Anything wrong is a `LayoutError`, worded for the person
opening it, and the layout on the canvas is left alone.

Dialogs (`src/ui/dialog.ts`) give their answer as soon as a button is pressed, not
on the `close` event: browsers delay that in a tab that isn't showing, and a save
waiting on it could be lost.

## Sharing by link

A link holds the whole layout, after `#layout=` (`src/state/link.ts`): the same JSON as a
file, deflated and in URL-safe base64. There is no server to keep it on, and browsers don't
send what follows the # to the one the app comes from. Pieces are named by number and
places rounded to 0.0001 mm, which about halves it: the 91-piece circuit takes some 2,800
characters. The dialog warns over 2,000, as some messaging apps cut links short.

A link is read through `readTrack`, as a file is, and may unpack to 5 MB at most, since it
can come from anyone. It opens as a layout that isn't saved, so it can't replace one that
is, and asks first if there are unsaved changes in the tab. The link stays in the address
until the layout is changed or saved, so that reloading works, and is then taken out so
that reloading can't bring back the older layout. Unsaved work left by a closed tab isn't
taken over when the app is opened by a link; it is kept for the next time.

## Export

- **PNG**: serialize the SVG, draw to an offscreen `<canvas>`, `toBlob` →
  download.
- **JSON**: the `Track` itself, indented, as `<name>.json`
  (`src/state/track-file.ts`). It reads back to an identical layout.
- **Plan and piece list**: a print stylesheet (`src/print.css`) and the browser's
  own Save as PDF, which keeps the drawing as vectors and needs no library.
  `src/ui/print.ts` builds the pages on `beforeprint`, so Ctrl+P gives the same
  result as the menu, and removes them afterwards. What goes on them is worked
  out in `src/ui/plan.ts`: A4, turned whichever way shows the layout larger, at
  the largest whole-number scale that fits. Each kind of piece has a key, printed
  on the piece and in the list: numbers for track and letters for borders. Part
  numbers would be too small to read on a short straight, and the two C8246
  chicanes share one.

## Deployment

Every push to `main` is built and deployed to GitHub Pages by
[`.github/workflows/pages.yml`](../.github/workflows/pages.yml).
`vite.config.ts` sets `base: './'` so that asset URLs work under
`/scalextric-track-designer/`.

The README has a map of the source folders.
