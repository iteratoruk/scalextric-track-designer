import { describe, expect, test } from "vitest";
import { findBorderSnap } from "./canvas/snap";
import { getDef } from "./catalogue";
import { checksOf } from "./layout/checks";
import { jointFlex, JOINT_SLACK } from "./layout/closure";
import { shareFloor } from "./layout/crossings";
import { openEnds } from "./layout/ends";
import { describePiece, usedCounts } from "./palette/pieces";
import { linkTo, trackFromLink } from "./state/link";
import { trackFromJson, trackToJson } from "./state/track-file";
import type { Placed, Track } from "./types";
import { describeLanes, laneSentence } from "./ui/hint";

// Every layout in layouts/ is a test. See the README there for how to add one.

const files = import.meta.glob<string>("../layouts/*.json", { query: "?raw", import: "default", eager: true });

const isBorder = (p: Placed) => getDef(p.defId).borderFor !== undefined;
const titleOf = (p: Placed) => describePiece(getDef(p.defId)).title;
const others = (track: Track, piece: Placed) => track.pieces.filter((p) => p !== piece);

/** What the app makes of a layout, in words that can be checked against the plan. */
function reportOn(track: Track): string {
  const { circuits, openLoops, misfits, crossings, heights } = checksOf(track);
  const borders = track.pieces.filter(isBorder);
  const loose = borders.filter((b) => !b.host);
  const stacked = borders.filter((b) => b.host && others(track, b).some((o) => o.host && shareFloor(b, o)));
  const flex = jointFlex(track);
  const count = [...usedCounts(track.pieces)].map(([id, n]) => {
    const { code, title } = describePiece(getDef(id));
    return `  ${n} x ${code} ${title}`;
  });
  return [
    `Pieces: ${track.pieces.length}`,
    ...count.sort((a, b) => a.trim().split(" x ")[1]!.localeCompare(b.trim().split(" x ")[1]!, "en")),
    `Joints: ${flex.length}, ${flex.filter((j) => j.mm > JOINT_SLACK.mm || j.deg > JOINT_SLACK.deg).length} bent too far`,
    `Free ends: ${track.pieces.flatMap(openEnds).length}`,
    `Loops nearly closed: ${openLoops.length}`,
    `Circuits: ${circuits.length}`,
    ...circuits.filter((c) => describeLanes(c).lengths.length > 0).map((c) => `  ${laneSentence(c)}`),
    `Pieces that don't fit in the room: ${misfits.length}`,
    `Crossings: ${crossings.length}, ${crossings.filter((c) => c.clear <= 0).length} colliding`,
    `Pieces too steep: ${heights.steep.length}`,
    `Borders: ${borders.length}, ${loose.length} loose, ${stacked.length} sharing a place`,
    ...loose.map((b) => {
      const snap = findBorderSnap(b, others(track, b));
      const host = snap && track.pieces.find((p) => p.uid === snap.hostUid)!;
      return `  loose ${titleOf(b)} would clip to ${host ? `${titleOf(host)}, turned ${Math.round(snap.rotation)}°` : "nothing"}`;
    }),
    "",
  ].join("\n");
}

describe.each(Object.entries(files))("%s", (path, text) => {
  const open = () => trackFromJson(text);

  test("is what it was", async () => {
    await expect(reportOn(open())).toMatchFileSnapshot(`${path.replace(/\.json$/, ".txt")}`);
  });

  test("is the same after being saved, and after being shared by link", async () => {
    const track = open();
    expect(trackFromJson(trackToJson(track))).toEqual(track);
    const shared = (await trackFromLink(new URL(await linkTo(track, "https://example.test/")).hash))!;
    expect(reportOn(shared)).toBe(reportOn(track));
  });

  test("any border picked up and put back returns to its place", () => {
    const track = open();
    for (const border of track.pieces.filter((p) => p.host)) {
      const rest = others(track, border);
      if (rest.some((o) => o.host && shareFloor(border, o))) continue; // its place is taken
      const snap = findBorderSnap(border, rest);
      const moved = snap ? Math.hypot(snap.pos.x - border.pos.x, snap.pos.y - border.pos.y) : Infinity;
      // Either piece at a joint can hold it, and they can be a little out of line.
      expect(moved, `${titleOf(border)} (${border.uid})`).toBeLessThan(1.5);
    }
  });
});

test("there are layouts to test", () => expect(Object.keys(files)).not.toEqual([]));
