import { expect, test } from "vitest";
import { checksOf } from "./checks";
import { circuit01 } from "./fixtures/rebuild";
import { crossings } from "./crossings";
import { misfits } from "./fit";

test("the checks are worked out once while a layout stays the same", () => {
  const track = circuit01();
  expect(checksOf(track).crossings).toBe(checksOf(track).crossings);
  expect(checksOf(structuredClone(track)).heights).toBe(checksOf(track).heights);
});

test("a change in place is noticed, and going back on it", () => {
  const track = circuit01();
  const before = checksOf(track).misfits;
  track.pieces[0]!.pos.x -= 5000;
  expect(checksOf(track).misfits).toEqual(misfits(track));
  expect(checksOf(track).misfits).not.toEqual(before);
  track.pieces[0]!.pos.x += 5000;
  expect(checksOf(track).crossings).toEqual(crossings(track));
});
