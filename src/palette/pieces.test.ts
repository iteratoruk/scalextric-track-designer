import { describe, expect, test } from "vitest";
import { catalogue, getDef } from "../catalogue";
import { circuit01 } from "../layout/fixtures/rebuild";
import { availability, describePiece, matches, pieceGroups, usedCounts } from "./pieces";

const idsIn = (title: string) => pieceGroups(catalogue).find((g) => g.title === title)!.defs.map((d) => d.id);

describe("palette groups", () => {
  test("straights, curves, crossings, single lanes, Digital, then borders, with every piece in one of them", () => {
    const groups = pieceGroups(catalogue);
    expect(groups.map((g) => g.title)).toEqual(["Straights", "Curves", "Crossings", "Single lane", "Digital", "Borders"]);
    expect(groups.flatMap((g) => g.defs).sort()).toEqual([...catalogue].sort());
  });

  test("by what a piece is, not its number", () => {
    expect(idsIn("Straights")).toContain("c8246-sideswipe-narrowing");
    expect(idsIn("Curves")).toContain("c8193-racing-curve");
    expect(idsIn("Crossings")).toEqual(["c8210-straight-crossover", "c8295-elevated-crossover"]);
    expect(idsIn("Digital")).toEqual([
      "c7036-straight-lane-change",
      "c7007-lane-change-curve", "c7008-lane-change-curve", "c7009-lane-change-curve", "c7010-lane-change-curve",
      "c7000-sensor-straight",
    ]);
    expect(idsIn("Single lane")).toEqual([
      "c7016-single-lane-half-straight", "c7017-r3-single-lane",
      "c7014-pit-entry-left", "c7014-pit-exit-left", "c7015-pit-entry-right", "c7015-pit-exit-right",
    ]);
    expect(idsIn("Straights")).toContain("c7018-start-grid"); // works with either
    expect(idsIn("Borders")).toContain("c8223-half-straight-border");
  });
});

test.each([
  ["c8205-straight", "C8205", "Standard Straight", "350 mm"],
  ["c8206-r2-curve", "C8206", "R2 Curve", "45°"],
  ["c8204-r3-curve", "C8204", "R3 Curve", "22.5°"],
  ["c8210-straight-crossover", "C8210", "Straight Crossover", "409 mm"],
  ["c8246-sideswipe-narrowing", "C8246", "Sideswipe (narrowing)", "350 mm"],
  ["c8193-racing-curve", "C8203", "Racing Curve", "90°"],
  ["c8228-r2-outer-border", "C8228", "R2 Outer Border", "45°"],
  ["c8223-half-straight-border", "C8223", "Half-Straight Border", "175 mm"],
])("%s is listed as %s, %s, %s", (id, code, title, size) => {
  expect(describePiece(getDef(id))).toEqual({ code, title, size });
});

describe("finding a piece", () => {
  const found = (query: string) => catalogue.filter((d) => matches(d, query)).map((d) => d.id);

  test("an empty search finds everything", () => {
    expect(found("  ")).toHaveLength(catalogue.length);
  });
  test("by part number, with or without its C", () => {
    expect(found("c8205")).toEqual(["c8205-straight"]);
    expect(found("8205")).toEqual(["c8205-straight"]);
  });
  test("by words, in any order and any case", () => {
    expect(found("Border r4 INNER")).toEqual(["c8282-r4-inner-border"]);
  });
  test("by kind", () => {
    expect(found("crossings")).toEqual(idsIn("Crossings"));
  });
  test("everything a pit lane needs", () => {
    for (const query of ["pit", "pit lane", "single lane"]) expect(found(query)).toEqual(idsIn("Single lane"));
    expect(found("single curve")).toEqual(["c7017-r3-single-lane"]);
  });
  test("what is for Digital alone, in whichever group", () => {
    expect(found("digital")).toEqual(catalogue.filter((d) => d.digital).map((d) => d.id));
    expect(availability(getDef("c7015-pit-entry-right"))).toBe(", Digital only");
    expect(availability(getDef("c7036-straight-lane-change"))).toBe(""); // its group says so
    expect(availability(getDef("c7016-single-lane-half-straight"))).toBe("");
  });
  test("those no longer sold", () => {
    expect(found("discontinued curve")).toHaveLength(4);
    expect(found("discontinued")).toHaveLength(5);
  });
  test("nothing", () => {
    expect(found("monorail")).toEqual([]);
  });
});

test("counts the pieces a layout uses", () => {
  const used = usedCounts(circuit01().pieces);
  expect(used.get("c8205-straight")).toBe(14);
  expect(used.get("c8210-straight-crossover")).toBe(2);
  expect(used.get("c8204-r3-curve")).toBeUndefined();
});
