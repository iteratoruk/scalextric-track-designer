import { describe, expect, test } from "vitest";
import { checksOf } from "../layout/checks";
import { boxFromJson } from "./box";
import box from "./fixtures/v1.0/track-box.json?raw";
import layout from "./fixtures/v1.0/layout.json?raw";
import link from "./fixtures/v1.0/link.txt?raw";
import { trackFromLink } from "./link";
import { trackFromJson } from "./track-file";

// Files and links made with 1.0 must open in every later version. Never change these
// fixtures to make a test pass: people have files like them. Add a folder for a new
// version's instead.

describe("made with 1.0", () => {
  test("a layout opens, with all that was done to it", () => {
    const track = trackFromJson(layout);
    expect(track.name).toBe("Saved by 1.0");
    expect(track.pieces).toHaveLength(109);
    expect(track.pieces.filter((p) => p.host)).toHaveLength(56);
    expect(track.pieces.filter((p) => p.banked)).toHaveLength(1);
    expect(track.pieces.filter((p) => p.heldAt?.includes(40))).toHaveLength(2);
    const { circuits, misfits } = checksOf(track);
    expect(circuits.map((c) => c.lanes.map((l) => Math.round(l.length / 10)))).toEqual([[1401, 1401]]);
    expect(misfits).toEqual([]);
  });

  test("a link opens as the same layout", async () => {
    expect(await trackFromLink(new URL(link.trim()).hash)).toEqual(trackFromJson(layout));
  });

  test("a track box opens", () => {
    expect([...boxFromJson(box)]).toEqual([["c8205-straight", 14], ["c8206-r2-curve", 12], ["c8279-r1-inner-border", 8]]);
  });
});
