import { describe, expect, test } from "vitest";
import type { Track } from "../types";
import { trackFileName, trackFromJson, trackToJson } from "./track-file";

// A layout file is a record of a layout: what was placed where and what joins
// what. Reading it back must give the same layout, so it can serve as a fixture.
const layout = (): Track => ({
  version: 1,
  name: "circuit-01",
  room: { w: 4000, h: 3000 },
  pieces: [
    {
      uid: "p1",
      defId: "c8205-straight",
      pos: { x: 100, y: 200 },
      rotation: 0,
      mates: [null, { uid: "p2", connectorIdx: 0 }],
    },
    {
      uid: "p2",
      defId: "c8206-r2-curve",
      pos: { x: 450, y: 200 },
      rotation: 0,
      mates: [{ uid: "p1", connectorIdx: 1 }, null],
    },
    {
      uid: "b1",
      defId: "c8228-r2-outer-border",
      pos: { x: 450, y: 200 },
      rotation: 0,
      mates: [],
      host: "p2",
    },
  ],
});

describe("Export a layout as JSON", () => {
  test("the file is named after the layout", () => {
    expect(trackFileName(layout())).toBe("circuit-01.json");
  });

  test("an unnamed layout still gets a usable file name", () => {
    expect(trackFileName({ ...layout(), name: "" })).toBe("track.json");
  });

  test("the file holds the layout's name, room and every piece with its placement and connections", () => {
    const parsed = JSON.parse(trackToJson(layout()));
    expect(parsed.name).toBe("circuit-01");
    expect(parsed.room).toEqual({ w: 4000, h: 3000 });
    expect(parsed.pieces).toHaveLength(3);
    expect(parsed.pieces[0]).toEqual({
      uid: "p1",
      defId: "c8205-straight",
      pos: { x: 100, y: 200 },
      rotation: 0,
      mates: [null, { uid: "p2", connectorIdx: 0 }],
    });
    expect(parsed.pieces[2].host).toBe("p2");
  });

  test("reading the file back gives the same layout", () => {
    expect(trackFromJson(trackToJson(layout()))).toEqual(layout());
  });

  test("exporting an unchanged layout twice gives identical, indented files", () => {
    const first = trackToJson(layout());
    expect(trackToJson(layout())).toBe(first);
    expect(first).toContain('\n  "name": "circuit-01"');
    expect(first.endsWith("\n")).toBe(true);
  });
});
