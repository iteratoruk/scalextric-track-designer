import type { Track } from "../types";
import { readTrack } from "./track-file";

const PREFIX = "scalextric:unsaved:";

/** A layout with changes that haven't been saved. */
export type Work = {
  track: Track;
  /** Its name among the saved layouts, if it is one, and when that was saved as far
   *  as this tab knows. */
  savedAs: string | null;
  savedAt: number | null;
};

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** Copies of unsaved work, in case the browser closes before it is saved. Each tab
 *  keeps its own, under its `id`, so that tabs can't overwrite each other's. */
export function createRecovery(storage: () => Store, id: string) {
  /** Keep a copy of this tab's work, or drop it if there is nothing to lose. */
  function keep(work: Work | null, now = Date.now()) {
    try {
      if (work) storage().setItem(PREFIX + id, JSON.stringify({ ...work, at: now }));
      else storage().removeItem(PREFIX + id);
    } catch {
      // Storage is full or turned off. Saving says so; this is only a safety net.
    }
  }

  /** Take over the latest work left by a tab that is no longer open, if any. */
  function takeOver(openTabs: Set<string>): Work | null {
    try {
      const keys = Array.from({ length: storage().length }, (_, i) => storage().key(i)!);
      const left = keys
        .filter((k) => k.startsWith(PREFIX) && !openTabs.has(k.slice(PREFIX.length)))
        .flatMap((key) => {
          try {
            const { track, savedAs, savedAt, at } = JSON.parse(storage().getItem(key)!) as Work & { at: number };
            return [{ key, at, work: { track: readTrack(track), savedAs, savedAt } }];
          } catch {
            return []; // damaged, so leave it be
          }
        })
        .sort((a, b) => b.at - a.at)[0];
      if (!left) return null;
      storage().setItem(PREFIX + id, storage().getItem(left.key)!);
      if (left.key !== PREFIX + id) storage().removeItem(left.key);
      return left.work;
    } catch {
      return null;
    }
  }

  return { keep, takeOver };
}
