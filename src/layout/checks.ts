import type { Track } from "../types";
import { openLoops, type OpenLoop } from "./closure";
import { crossings, type Crossing } from "./crossings";
import { circuitsOf, type Circuit } from "./laps";
import { misfits, type Misfit } from "./fit";
import { heightsOf, type Heights } from "./heights";

/** Everything worked out about a layout, for the canvas, the status bar and the
 *  printed plan to share. */
export type Checks = { heights: Heights; crossings: Crossing[]; misfits: Misfit[]; openLoops: OpenLoop[]; circuits: Circuit[] };

let latest: { of: string; track: Track; done: Partial<Checks> } | null = null;

/** The checks on a layout, each worked out once, when first asked for. The track
 *  is changed in place, so they are kept for what it contains, not for the object. */
export function checksOf(track: Track): Checks {
  const of = JSON.stringify([track.room, track.pieces]);
  if (latest?.of === of) latest.track = track;
  else latest = { of, track, done: {} };
  const now = latest;
  return {
    get heights() {
      return (now.done.heights ??= heightsOf(now.track));
    },
    get crossings() {
      return (now.done.crossings ??= crossings(now.track, this.heights));
    },
    get misfits() {
      return (now.done.misfits ??= misfits(now.track));
    },
    get openLoops() {
      return (now.done.openLoops ??= openLoops(now.track));
    },
    get circuits() {
      return (now.done.circuits ??= circuitsOf(now.track));
    },
  };
}
