# Test layouts

Every layout in this folder is a test. The quickest way to report a problem, or to make
sure a circuit of yours keeps working, is to add it here.

## Adding one

1. In the app, choose **Export**, then **Layout file (JSON)**.
2. Put the file here, named for what it shows, such as `hairpin-borders.json`.
3. Run `npm run test:run`. It writes a `.txt` file beside the layout, saying what the app
   makes of it: pieces, joints, lane lengths, what doesn't fit, and so on.
4. **Read the `.txt` file.** It records what the app does, right or wrong. If a line is
   wrong, correct it by hand. The test then fails until the app is fixed, which is just
   what a bug report needs.
5. Commit both files. Without the `.txt` file the tests fail when the app is deployed.

If you don't write code, attach the layout to an
[issue](https://github.com/iteratoruk/scalextric-track-designer/issues) and say what is
wrong with it. Someone else can do the rest.

A layout here is public, with its name and the shape of its room, and comes under the same
[licence](../LICENSE) as everything else.

## What is tested

- The report in the `.txt` file hasn't changed.
- The layout is the same after being saved and opened, or shared by link.
- Any border picked up and put back returns to its place.

When a change to the app is meant to alter a report, run `npx vitest run -u
src/layouts.test.ts`, and check the difference before committing it.

## The layouts

- `hairpin-borders.json`: the owner's circuit in a room of an awkward shape, as exported
  when borders wouldn't bind inside its hairpins. One hairpin has two loose inner borders,
  and the other has one hidden under another. It is kept that way on purpose.
