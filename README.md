# Scalextric Track Designer

[![Deploy](https://github.com/iteratoruk/scalextric-track-designer/actions/workflows/pages.yml/badge.svg)](https://github.com/iteratoruk/scalextric-track-designer/actions/workflows/pages.yml)

Design Scalextric Sport circuits to scale, in a plan of your own room, before you get
the track out.

**Use it now:** <https://iteratoruk.github.io/scalextric-track-designer/>

![A circuit laid out in an irregular room, with its borders, bridge and lane lengths](docs/screenshot.png)

- Draw the room, then drag track from the list. Pieces snap together, and a circuit
  closes if the real track would.
- Sport track, crossings, single lane and pit lane pieces, Digital lane changes and
  borders, all to their real dimensions.
- See how long each lane is, what doesn't fit, and where track passes over itself with
  too little room for a car.
- Say what you own, and get a shopping list of the packs you still need.
- Print a plan and piece list, or share a layout by link.

It runs in the browser, with no account. Your layouts stay on your own device.

Layouts, track boxes and links made with 1.0 or later will open in every later version.

This is an independent project, not connected with Scalextric or Hornby.

## Pieces

| Code  | Piece                 | Notes                                            |
| ----- | --------------------- | ------------------------------------------------ |
| C8505 | Extra Long Straight   | 584 × 156 mm (= 1 × C8205 + 3 × C8236)               |
| C8205 | Standard Straight     | 350 × 156 mm                                         |
| C8207 | Half Straight         | 175 × 156 mm                                         |
| C8200 | Quarter Straight      | 87 × 156 mm                                          |
| C8236 | Short Straight        | 78 × 156 mm                                          |
| C8246 | Sideswipe (narrowing) | 350 × 156 mm; a chicane: the outer slot runs straight and the other closes up to it, leading into a right-hand C8201 |
| C8246 | Sideswipe (expanding) | Its mirror image, leading out. Turned end for end, the pair swap jobs for a left-hand bend |
| C7018 | Start Grid            | 175 × 156 mm, with a staggered grid box on each lane; for analogue and Digital; ships 2 per pack |
| C8545 | Analogue Powerbase    | 175 × 156 mm, plus its sockets: about 142 mm along one side, standing out 42 mm, so it needs room there |
| C8211 | Leap Ramp             | 350 × 156 mm in all: a 173 mm ramp up, a 53 mm gap and a 124 mm ramp down; the chevrons point the way to go; not for Digital |
| C8202 | R1 Curve (45°)        | Outer R 214 mm, inner R 58 mm, centre-line 136 mm    |
| C8278 | R1 Half Curve (22.5°) | Same radii as C8202; 8 pieces make a 180° hairpin    |
| C8201 | R1 Hairpin (90°)      | R1 radius, both slots towards the outside (39 mm out and 7.5 mm in from the centre line); 2 pieces = 180°; enter/exit via C8246 sideswipes |
| C8210 | Straight Crossover    | Two 409 mm straights at 90°, asymmetric `+`; crossing 117 mm from one end of each, 292 mm from the other; 4 connectors |
| C8295 | Elevated Crossover    | Two 233 mm straights at 90°, one elevated; 4 connectors |
| C7016 | Single Lane Half Straight | 175 × 78 mm; joins either half of a two-lane end, so one lane can go its own way, or past a pit lane; ships 4 per pack |
| C7017 | R3 Single Lane Inner (22.5°) | The inner half of an R3 bend: 370 to 448 mm, 78 mm wide, one slot; joins either half of a two-lane end; ships 4 per pack |
| C7014 | Pit Lane, left hand   | Entry and exit (two palette items), each 525 mm; Digital only. One lane wide (78 mm) where it leaves the main track, two (156 mm) where the pit lane has parted |
| C7015 | Pit Lane, right hand  | Its mirror image |
| C7036 | Straight Lane Change  | 525 × 156 mm; Digital only; cars enter at the end with the two sensor dots, and can cross either way |
| C7007 | Lane Change Curve (left, out to in) | R2 radius, 90° (= 2 × C8206); Digital only; discontinued. Cars enter at the end with the sensor dot |
| C7008 | Lane Change Curve (right, out to in) | The same for a right-hand bend; discontinued |
| C7009 | Lane Change Curve (left, in to out) | As C7007, changing the other way; discontinued |
| C7010 | Lane Change Curve (right, in to out) | As C7008, changing the other way; discontinued |
| C7000 | Sensor Half Straight  | 175 × 156 mm, with two sensors on each lane; Digital only; discontinued |
| C8206 | R2 Curve (45°)        | Outer R 370 mm, inner R 214 mm, centre-line 292 mm   |
| C8234 | R2 Half Curve (22.5°) | Same radii as C8206; 8 pieces make a 180° hairpin    |
| C8204 | R3 Curve (22.5°)      | Outer R 526 mm, inner R 370 mm, centre-line 448 mm   |
| C8235 | R4 Curve (22.5°)      | Outer R 682 mm, inner R 526 mm, centre-line 604 mm   |
| C8203 | Racing Curve          | R2 radius, 90° (= 2 × C8206); slots cross over so inside lane becomes outside; sold as C8193, a pack of 2 |
| C8240 | R1 Outer Border (45°) | Kerb & barrier on the outside of an R1 curve; from R 214 mm out to 278 mm (64 mm: rumble, sand, barrier); clips concentrically to a C8202 (one section), a C8201 hairpin (two sections) or two C8278 half-curves; ships 4 per pack |
| C8228 | R2 Outer Border (45°) | Kerb & barrier on the outside of an R2 curve; from R 370 mm, 64 mm wide; clips to a C8206, the C8203 racing curve (two sections), or two C8234 half-curves spanned as one; ships 4 per pack |
| C8239 | R2 Outer Border (22.5°) | The 22.5° half-section for R2 bends built from C8234 half-curves; same R2 outer edge (370 mm) and 64 mm cross-section as C8228; subdivides longer hosts into more slots; ships 4 per pack |
| C8224 | R3 Outer Border (22.5°) | Kerb & barrier on the outside of the R3 curve (C8204); from R 526 mm, 64 mm wide; joined C8204s merge into one host arc; ships 4 per pack |
| C8238 | R4 Outer Border (22.5°) | Kerb & barrier on the outside of the R4 curve (C8235); from R 682 mm, 64 mm wide; joined C8235s merge into one host arc; ships 4 per pack |
| C8279 | R1 Inner Border (45°) | Sand filling the hub of an R1 bend (C8202 / C8278 / C8201), from its inner edge (58 mm) to 5 mm from the centre; no kerb or barrier; the real 180° half-disc is scored at 22.5°, modelled here as the practical 45° section; ships 2 per pack |
| C8280 | R2 Inner Border (22.5°) | Kerb & barrier on the **inside** edge of an R2 bend (C8206 / C8234 / C8203): rumble against the 214 mm inner edge, sand, barrier, 64 mm in all; same R2 host set as C8228/C8239; ships 4 per pack |
| C8225 | R2 Inner Border (45°) | The 45° R2 inner section; same 64 mm kerb & barrier inside the 214 mm inner edge; same R2 host set as C8280; ships 4 per pack |
| C8281 | R3 Inner Border (22.5°) | Kerb & barrier on the **inside** edge of the R3 curve (C8204), inside its 370 mm inner edge, 64 mm wide; ships 4 per pack |
| C8282 | R4 Inner Border (22.5°) | Kerb & barrier on the **inside** edge of the R4 curve (C8235), inside its 526 mm inner edge, 64 mm wide; ships 4 per pack |
| C8223 | Half-Straight Border | 175 mm of kerb & barrier (64 mm: rumble, sand, barrier) running alongside a **straight** edge; clips to either side of any straight or mix of straights, and the arms of a crossroads; ships 4 per pack |
| C8233 | Lead-In / Lead-Out Borders | Mirrored pair (two palette items), standard-straight length (350 mm), tapering from the full 64 mm border down to rumble and barrier alone (27 mm); same straight-edge snap as C8223; ships 2 per pack |

All curves are rendered through a shared `makeCurve()` factory in
[`src/catalogue/curve.ts`](src/catalogue/curve.ts), so additional radii and
half-angle variants land as a single call site each.

Border accessories use a sibling `makeBorder()` factory in
[`src/catalogue/border.ts`](src/catalogue/border.ts). A border carries no
connectors: instead of mating end-to-end it snaps *concentrically* onto the
outer edge of any curve listed in its `borderFor` set (C8240 → R1 curves,
C8228 → R2 curves), and then rides along when that curve is dragged or rotated.
Curves joined into one smooth bend count as one host arc,
so a border can span several pieces — e.g. two C8234 half-curves — and a host
arc longer than the border offers several section-sized slots, so two borders
wrap a 90° curve end to end. Double-click a border to peel it off.

Every border shares one measured cross-section, `BORDER_PROFILE`: 64 mm from
the track edge, made of a 13 mm red/white rumble strip, sand, and a 10 mm
barrier along the far edge. Inner borders (via the `makeInnerBorder` factory)
snap with the same concentric logic but mirror that cross-section onto the
*inside* of the bend. C8279 is the exception: sand filling the hub of a tight
R1 bend almost to the centre, with 22.5° break-guide lines and no kerb.

Straight borders (C8223, via the `makeStraightBorder` factory) are the linear
counterpart: they run *alongside* either edge of a straight, or of the arms of
the C8210 crossroads. Straights joined in a line count as one run, so a border
fits any mix of lengths, and can hang past the end of a short one.

## Features

- Scaled SVG canvas (units in millimetres) with pan and zoom
- A room of any right-angled shape, built by drawing rectangles to add to it or
  cut out of it, snapped to 50 mm or 10 mm, with a 100 mm minor / 500 mm major grid
- The room's size marked as on a plan, with the length of each wall
- Metric rulers along the top and left, measured from the room's corner, with
  the pointer marked on them; the scale adapts as you zoom
- A palette grouped by kind and searchable by name or part number, with pictures
  all to one scale and a running count of how many of each piece you've used
- Drag and drop pieces from the palette onto the canvas
- Pieces drawn with their real markings, such as the crossroads' yellow hatching
- Automatic end-to-end snapping between free connectors, reaching 16 px on
  screen at any zoom (at most 60 mm); catch rings show which end a
  dragged piece will join, and a ghost shows where it will lie
- Single-lane track and pit lanes join half of a two-lane end, leaving the other
  half for another piece. A lane can part from the other and take its own route
- Connected pieces drag as a rigid chain; the chain re-snaps on drop. Hovering
  over a piece tints everything that would move with it
- Closing a circuit shares any small misfit across its joints (up to 0.5 mm /
  0.5° each), so a layout that slots together for real closes on screen,
  whichever joint is closed last; a misfit too large for the joints stays open,
  ringed on the canvas with how far it is from closing
- Pieces that don't fit in the room, whether across a wall, outside it or over a
  gap, are outlined in red with the part outside shaded, and counted in the
  status bar. Nothing stops you placing, saving or exporting them
- Works by touch, on a tablet or phone: tap pieces to join them on one after another,
  or drag them onto the plan, and pinch to zoom.
- Lane lengths: the status bar shows how long each lane of a circuit is and how much
  they differ. Click them to colour each lane on the plan.
- Heights: hold any joint at a height (H, then click it) and track slopes evenly to
  the next one held, or down to the floor. Bridges raise their own ends. Track that
  passes over other track is drawn on top, with a shadow. Slopes above 8%, crossings
  with less than the 62 mm a bridge gives, and track laid through other track are
  marked and counted in the status bar; again, nothing stops you. Printed plans show
  the height of each raised joint
- Any ordinary R2 or R3 curve can be banked at 10°, as the C8296 and C8297 packs do with
  supports. It is marked along its raised edge, which counts towards the space under
  any track above, and listed apart from flat curves on the printed plan
- Click to select; visible ↺ / ↻ rotation handles on the selected piece
  (R / Shift+R also rotate) in 22.5° steps; joined pieces turn together as one layout
- Double-click to detach a piece from its neighbours
- Delete / Backspace to remove the selected piece
- Undo and redo, one step per gesture (the last 100)
- Open-ring indicators on every unmated connector to help spot phantom gaps
- Select several pieces (Shift+click, Shift+drag a box, or Ctrl+A) to move, turn, bank or
  delete together. Ctrl+D duplicates, and the arrow keys nudge by 10 mm, or 1 mm with Shift.
- Track box: enter what you own, and see which packs a layout still needs. The shopping
  list is printed with the plan.
- Save layouts in the browser; Open lists them with a picture and when each was
  saved, and can rename or delete them. The header shows when there are unsaved
  changes, and New, Open, importing and closing the page ask before losing them
- Unsaved work comes back if the browser closes unexpectedly.
- Import a layout exported as JSON, from the Open list or by dropping the file on
  the app. A file that isn't a usable layout is refused with the reason
- Share a layout by link: the link holds the whole layout, so there is no account or
  upload. Whoever opens it gets their own copy.
- Export the current layout as PNG (white background, 2 px / mm) or as JSON
- Print a plan on A4, or save it as a PDF from the browser's print window: the
  room and circuit to a whole-number scale, then a list of the pieces it needs,
  with borders apart from track. A number or letter on each piece matches it to
  the list

## Stack

- TypeScript, no UI framework
- [Vite](https://vitejs.dev) for the dev server and production build
- Native SVG for canvas rendering and PNG export
- [Barlow Condensed](https://github.com/jpt/barlow) (SIL Open Font License),
  bundled through Fontsource, so the app loads nothing from other sites

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check then produce dist/
npm run test       # vitest in watch mode
npm run test:run   # one-shot test run
npm run preview    # serve the production build locally
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) — short version: open an issue, add a
test, make it pass, open a PR. A layout can be a test: see
[layouts/](layouts/README.md).

## Controls

| Action                 | Input                                  |
| ---------------------- | -------------------------------------- |
| Add a piece            | Drag from the palette onto the canvas, or `Enter` on it to add one in the middle of the view |
| Select                 | Click a piece                          |
| Deselect               | `Esc`, or click empty canvas           |
| Move                   | Drag a piece (whole chain moves)       |
| Rotate (whole chain)   | ↺ / ↻ handles, or `R` / `Shift+R`      |
| Detach from neighbours | Double-click                           |
| Delete                 | `Delete` or `Backspace`                |
| Undo                   | `Ctrl`/`Cmd` + `Z`                     |
| Redo                   | `Ctrl`/`Cmd` + `Shift` + `Z`, `Ctrl` + `Y` |
| Pan                    | Drag empty canvas, or hold `Space` and drag anywhere |
| Zoom                   | Mouse wheel, or the + and − buttons    |
| Shape the room         | The Add to room or Cut out of room tool, then drag out rectangles, with `Shift` for 10 mm steps; `Esc` to finish |
| Bank a curve, or lay it flat | `B`, or the handle beside the rotation ones (R2 and R3 curves) |
| Set heights            | `H` or the Set heights tool, then click a joint; `Esc` to finish |
| Zoom to fit            | `F`, or the toolbar button             |

## Project layout

```
docs/
  design.md                       # design notes
  borders/                        # product diagrams the borders were measured from
  scalextric-track-sections.pdf   # manufacturer dimensions reference
src/
  catalogue/                      # piece definitions: track, crossovers, borders
  canvas/                         # SVG canvas, pointer and keys, snap math
  layout/                         # whole layouts: what is joined, closing loops, turning, bounds
  palette/                        # piece palette / drag source
  state/                          # store with undo history, saved layouts, JSON files
  ui/                             # header, tools, status bar, shortcuts and PNG export
  drawing.css                     # how the room and pieces look, on screen and in a PNG
  style.css                       # how the app round them looks
  types.ts                        # the data model
  main.ts                         # entry point
```

See [`docs/design.md`](docs/design.md) for the data model and snapping rules.

## Licence

Free software under the [GNU General Public License, version 3](LICENSE). You can use,
change and share it. If you pass on a changed version, it must be under the same licence,
with its source.
