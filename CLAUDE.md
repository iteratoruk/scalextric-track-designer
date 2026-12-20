# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
npm run dev                                   # Vite dev server, http://localhost:5173
npm run build                                 # tsc --noEmit, then vite build into dist/
npm run test:run                              # one-shot Vitest run
npm run test                                  # Vitest watch mode
npx vitest run src/canvas/snap.test.ts        # a single test file
npx vitest run -t "findBorderSnap"            # tests whose name matches a pattern
```

There is no separate linter; `npm run build` is the type-check gate (strict mode, `noUnusedLocals`, `noUnusedParameters`). Keep both `build` and `test:run` green. Tests live beside the code they cover as `src/**/*.test.ts`. Every layout in `layouts/` is also a test, with a `.txt` report of what the app makes of it (`src/layouts.test.ts`; see `layouts/README.md`): read any change to a report before accepting it with `-u`. Pushing to `main` deploys to GitHub Pages via `.github/workflows/pages.yml`; pull requests are tested and built by `checks.yml`.

## What this is

A static, framework-free TypeScript SPA for laying out Scalextric Sport track on a to-scale SVG canvas. World units are millimetres, origin is the room's top-left, angles are degrees clockwise (matching SVG `rotate()`). Manufacturer dimensions are entered unchanged; `docs/scalextric-track-sections.pdf` is the dimension reference.

`docs/design.md` explains the data model, snapping, borders, loop closure and interaction, with the reasoning behind them; keep it in step when behaviour changes. `src/types.ts` is authoritative for the data model; the README catalogue table is authoritative for piece dimensions.

## Architecture

The domain splits into an intrinsic catalogue and a placed layout.

**Catalogue (`src/catalogue/`).** A `PieceDef` is a rigid ideal: exact local-frame geometry, connectors, an SVG `render()`, and `bbox`. It carries no tolerance; tolerance belongs to joints (see loop closure below). Pieces are produced by factories (`makeStraight`, `makeCurve`, `makeCrossover`, `makeCrossingCurve`, `makeBorder`, `makeInnerBorder`, `makeStraightBorder`). A new radius or length is normally one factory call; a new factory is justified only when rendering genuinely diverges. Draw with the helpers in `draw.ts`; every class a piece uses is styled in `src/drawing.css`, which the canvas and the PNG export share. Every def must be added to the `catalogue` array in `src/catalogue/index.ts`, which also drives palette order and `getDef()` lookup. Piece ids are strings like `c8205-straight`; saved tracks reference them, so renaming an id breaks persisted layouts.

Local-frame convention: connector 0 sits at the origin facing −x, so straights extend along +x and curves sweep clockwise toward +y. Curves expose `arc` (`centreRadius`, `angleDeg`) with the centre of curvature at `(0, centreRadius)`.

**Two kinds of attachment.** Track pieces mate end-to-end through connectors, recorded symmetrically in `Placed.mates` (one slot per connector, `null` when free). Single-lane track can join half of a two-lane end; go through `src/layout/ends.ts` (`freeEnds`, `openEnds`, `canJoin`, `withMate`) rather than reading `mates` for free ends or writing to it. Crossovers have four connectors. Borders (kerbs) have no connectors. They declare `borderFor` (host def ids) plus either `arc` (curve border, inner or outer) or `straight` (straight-edge border). A snapped border records `Placed.host`, and keeps its own `pos`/`rotation` in the slot it took (only the first slot coincides with the host's).

**Snap math (`src/canvas/snap.ts`).** Pure functions and the main test target. `findChainSnap` handles connector mating within a radius the caller supplies: the canvas uses `snapRadius()`, a zoom-relative reach (16 px, capped at 60 mm; borders 32 px / 100 mm), with a full 180° flip costing the whole radius. `findBorderSnap` does the same for borders. `findDropSnap` picks between the two for both the drag preview and the drop, so what is previewed is what happens. Hosts offer edges (a curve's `arc`, or the `edges` of a straight or crossroads), edges that meet within joint flex are strung into runs, and a border takes a slot lined up with any joint. It may hang past the end of its run, except over the middle of a crossroads (`blocked`). Never group hosts by exact alignment: a closed circuit leaves every piece slightly askew.

**Loop closure (`src/layout/closure.ts`).** `closeLoops` runs after every drop: free ends on the dropped pieces that would close a loop (same connected layout, a near miss under `NEAR_MISS`, independent of zoom) are joined only if the misfit can be shared out by least squares with no joint flexing beyond `JOINT_SLACK` (0.5 mm / 0.5°). The whole layout's placements are re-derived from ideal geometry plus per-joint flex, then rigidly re-aligned onto where it sat. `jointFlex` measures every joint. `openLoops` reports near misses (free ends of one layout closer than the shortest straight and turned less than the smallest curve, both derived from the catalogue as `NEAR_MISS`), which the canvas rings and the status bar counts. Tests use `src/layout/fixtures/circuit-01.json`, a circuit the owner built physically; `layOutRigidly` rebuilds it from its connections with chosen joints left open.

**Fit (`src/layout/fit.ts`).** `misfits` clips each piece's `outline` (its true shape, required on every `PieceDef`) against everything outside the room, with 3 mm of slack. It advises only: nothing is ever refused.

**Heights (`src/layout/heights.ts`, `crossings.ts`).** Only joints are given heights: by a bridge (`Connector.height`) or the builder (`Placed.heldAt`, recorded on every piece at the joint; set it through the store's `setHeight`). `heightsOf` works out all the others, with 8% ramps down to the floor; derived heights are never saved. `crossings` finds unjoined track over the same floor and how much space is between. Draw track with `renderTrack` (`src/canvas/layers.ts`), which puts what passes over on top. Banking (`banking.ts`, `Placed.banked`) is likewise something done to an ordinary R2 or R3 curve, not a piece. All this advises only, and never moves anything on the plan. Get heights, crossings, misfits and open loops from `checksOf` (`checks.ts`), which works each out once per change.

**Lane lengths (`src/layout/laps.ts`).** Every track piece lists its `lanes`, made with `catalogue/lane.ts` and used both to draw its slots and to measure them. `circuitsOf` follows them round; `checksOf(track).circuits` shares the result.

**Rotation (`src/layout/rotate.ts`).** `rotateLayout` turns the whole connected component rigidly about the selected piece's lowest-numbered mated connector (a free piece about its origin), so no joint breaks. One press turns `ROTATE_STEP_DEG` (22.5°) for every piece; `src/catalogue/lattice.test.ts` pins every connector angle to a multiple of it, but placed rotations are never rounded, because joint flex in a closed circuit tilts them slightly. It never snaps afterwards, and a hosted border doesn't turn.

**Shopping (`src/ui/shopping.ts`).** Compares a layout with the track owned (`state/box.ts`) and rounds up to whole packs (`catalogue/packs.ts`). A new piece needs its pack listed there, or a test fails.

**State (`src/state/store.ts`).** `createStore()` builds a mutable store with `subscribe()`; the module exports one default instance, and tests build their own. Undo history is recorded per user gesture: every change to the track must run inside `gesture()` (or `beginGesture()`/`commitGesture()` when it spans events, like a drag), or it can't be undone. `connectedComponent()` (the pure walk is `componentOf` in `src/layout/component.ts`) defines what drags and rotates together: the mated chain plus any borders hosted on it. Ride-along is one-directional, so dragging a border alone just repositions it. `detach()` clears mates. Several pieces can be selected: `selected` lists them, and `selectedUid` is set only when there is exactly one. `layout/duplicate.ts` copies them. The store also knows which saved layout is being edited (`savedAs()`, carried through undo) and whether it has unsaved changes. `library.ts` keeps the saved layouts under the `localStorage` key `scalextric:tracks`. Every layout from outside, file or storage, must come in through `readTrack` in `track-file.ts`, which checks and upgrades it. `link.ts` packs a layout into a shareable link, and reads one back. `recovery.ts` keeps a copy of each tab's unsaved work, to carry on with after a crash.

**Canvas (`src/canvas/canvas.ts`).** Owns pointer interaction (palette drop, drag, rotate handles, setting heights, double-click detach, delete, pan/zoom), calls into `snap.ts`, and writes results back through the store. The overlay (handles, rings, `dimensions.ts`) is drawn in screen pixels and redrawn on every zoom. `src/ui/export.ts` rasterises the serialised SVG to PNG. `src/ui/print.ts` swaps the app for an A4 plan and piece list while the browser prints (`plan.ts` is the tested part, `src/print.css` the layout).

**Touch.** `canvas/touch.ts` says whether a finger or a mouse was used last; hints, handles and `ui/actions.ts` depend on it. Pinching is in `canvas.ts`, and carrying a piece by finger in `palette.ts`. Anything that needs a key needs a button there too.

**Interface (`src/ui/`, `src/palette/`).** Each part mounts itself into `index.html` and refreshes by subscribing to the store: `toolbar.ts` (name, files; the work is in `layouts.ts`, with `dialog.ts` for every question), `tools.ts` (room tools, history, zoom), `statusbar.ts`, `help.ts`, `palette.ts`. What they say is worked out by pure, tested functions in `palette/pieces.ts` and `ui/hint.ts`. Add a new shortcut to the list in `help.ts` as well as the README.

## Conventions

- Comments explain *why* (a manufacturer dimension, a workaround, an invariant), never restate the code.
- When adding a catalogue piece, add its row to the README catalogue table. When adding a new snap mechanic, also describe it in `docs/design.md`.
- Commit messages reference the issue with `Closes #N`.
