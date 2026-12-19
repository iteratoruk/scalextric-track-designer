import { describe, expect, test } from "vitest";
import type { Track } from "../types";
import { rectangularRoom } from "../layout/room";
import { circuit01 } from "../layout/fixtures/rebuild";
import { readTrack, trackFileName, trackFromJson, trackToJson } from "./track-file";

// A layout file is a record of a layout: what was placed where and what joins
// what. Reading it back must give the same layout, so it can serve as a fixture.
const layout = (): Track => ({
  version: 2,
  name: "circuit-01",
  room: rectangularRoom(4000, 3000),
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
    expect(parsed.room).toEqual([{ op: "add", x: 0, y: 0, w: 4000, h: 3000 }]);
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

describe("layouts saved before rooms could be other shapes", () => {
  const old = { version: 1 as const, name: "old", room: { w: 5000, h: 2500 }, pieces: layout().pieces };

  test("load with their room as one rectangle, and everything else unchanged", () => {
    expect(readTrack(structuredClone(old))).toEqual({
      ...old,
      version: 2,
      room: [{ op: "add", x: 0, y: 0, w: 5000, h: 2500 }],
    });
  });

  test("a JSON file is upgraded as it is read", () => {
    expect(trackFromJson(JSON.stringify(old)).room).toEqual(rectangularRoom(5000, 2500));
  });

  test("a current layout is left as it is", () => {
    expect(readTrack(layout())).toEqual(layout());
  });
});

describe("a file that isn't a layout this app can open", () => {
  const changed = (change: (t: any) => void) => {
    const t = layout();
    change(t);
    return JSON.stringify(t);
  };

  test.each<[string, string, RegExp]>([
    ["a file that isn't JSON", "\x89PNG", /isn't a layout file/],
    ["an empty file", "", /isn't a layout file/],
    ["JSON that isn't a layout", '{"name":"package","version":"1.0.0"}', /isn't a layout/],
    ["JSON that isn't even an object", "null", /isn't a layout/],
    ["a list", "[]", /isn't a layout/],
    ["a layout from a later version", changed((t) => (t.version = 3)), /newer version/],
    ["a piece this version lacks", changed((t) => (t.pieces[1].defId = "c9999-loop")), /c9999-loop/],
    ["a piece named after part of the language", changed((t) => (t.pieces[1].defId = "constructor")), /constructor/],
    ["no name", changed((t) => delete t.name), /damaged/],
    ["no room", changed((t) => (t.room = [])), /damaged/],
    ["a room with no floor left", changed((t) => t.room.push({ ...t.room[0], op: "remove" })), /damaged/],
    ["a room without a size", changed((t) => (t.room[0].w = "wide")), /damaged/],
    ["a piece that is nowhere", changed((t) => delete t.pieces[0].pos), /damaged/],
    ["a piece with no rotation", changed((t) => (t.pieces[0].rotation = null)), /damaged/],
    ["two pieces with one identity", changed((t) => (t.pieces[1].uid = "p1")), /damaged/],
    ["a piece with too few ends", changed((t) => t.pieces[0].mates.pop()), /damaged/],
    ["a join to a missing piece", changed((t) => (t.pieces[0].mates[1].uid = "gone")), /damaged/],
    ["a join to an end that doesn't exist", changed((t) => (t.pieces[0].mates[1].connectorIdx = 7)), /damaged/],
    ["a join one piece knows nothing of", changed((t) => (t.pieces[0].mates[1] = null)), /damaged/],
    ["a border on a missing piece", changed((t) => (t.pieces[2].host = "gone")), /damaged/],
  ])("%s is refused, saying why", (_, text, why) => {
    expect(() => trackFromJson(text)).toThrow(why);
  });

  test("several unknown pieces are each named once", () => {
    const text = changed((t) => {
      t.pieces[0].defId = t.pieces[1].defId = "c9999-loop";
      t.pieces[2].defId = "c9998-jump";
    });
    expect(() => trackFromJson(text)).toThrow(/c9999-loop, c9998-jump/);
  });

  test("a real circuit is accepted", () => {
    expect(trackFromJson(trackToJson(circuit01()))).toEqual(circuit01());
  });
});

describe("Open a damaged layout", () => {
  test("a piece that doesn't say what it is, is refused", () => {
    const track = layout();
    delete (track.pieces[0] as Partial<Track["pieces"][number]>).defId;
    expect(() => readTrack(track)).toThrow(/damaged/);
    expect(() => readTrack({ ...layout(), pieces: [{ uid: "a", pos: { x: 0, y: 0 }, rotation: 0, mates: [] }] })).toThrow(/damaged/);
  });

  test.each(["b1", "p1"])("a border clipped to something it doesn't fit (%s) is left where it is, unclipped", (host) => {
    const track = layout();
    track.pieces[2]!.host = host;
    const { host: _, ...border } = track.pieces[2]!;
    expect(readTrack(structuredClone(track)).pieces[2]).toEqual(border);
  });

  test("joined ends that are far apart are freed, and nothing moves", () => {
    const track = layout();
    for (const p of track.pieces.slice(0, 2)) p.rotation = 22.5; // each on its own spot
    const read = readTrack(structuredClone(track));
    expect(read.pieces.map((p) => p.mates)).toEqual([[null, null], [null, null], []]);
    expect(read.pieces.map((p) => [p.pos, p.rotation])).toEqual(track.pieces.map((p) => [p.pos, p.rotation]));
  });
});
