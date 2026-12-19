import { getDef } from "../catalogue";
import { TRACK_WIDTH } from "../catalogue/track";
import type { Placed } from "../types";

// A banked curve is an ordinary R2 or R3 curve on supports that lift its outer
// edge. The C8296 and C8297 packs are just that, so banking is something done to a
// curve, not a piece of its own.

export const BANK_DEG = 10;

/** How far banking lifts the outer edge of a curve above its inner one, in mm. */
export const BANK_RISE = TRACK_WIDTH * Math.sin((BANK_DEG * Math.PI) / 180);

export const canBank = (defId: string): boolean => getDef(defId).bankable === true;

/** How far banking lifts a piece at a given distance from the centre of its bend. */
export function bankLift({ defId, banked }: Placed, radius: number): number {
  const { arc } = getDef(defId);
  if (!banked || !arc) return 0;
  const across = (radius - (arc.centreRadius - TRACK_WIDTH / 2)) / TRACK_WIDTH;
  return BANK_RISE * Math.max(0, Math.min(1, across));
}
