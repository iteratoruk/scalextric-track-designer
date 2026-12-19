import type { Track } from "../types";
import { LayoutError, readTrack } from "./track-file";

const KEY = "scalextric:tracks";

/** A layout as stored: the track itself, and when it was saved if that is known.
 *  Layouts saved by older versions have no time. */
type Entry = Track & { savedAt?: number };

export type SavedLayout = { name: string; savedAt: number | null } & (
  | { track: Track }
  | { track: null; problem: string }
);

export type Library = ReturnType<typeof createLibrary>;

/** The layouts saved in this browser, by name. */
export function createLibrary(storage: () => Pick<Storage, "getItem" | "setItem">) {
  // A Map, so that a layout can have any name, even "__proto__".
  function read(): Map<string, Entry> {
    try {
      return new Map(Object.entries(JSON.parse(storage().getItem(KEY) ?? "{}") as Record<string, Entry>));
    } catch {
      return new Map();
    }
  }
  const write = (entries: Map<string, Entry>) =>
    storage().setItem(KEY, JSON.stringify(Object.fromEntries(entries)));

  function trackOf({ savedAt: _, ...track }: Entry): Track {
    return readTrack(track);
  }

  function load(name: string): Track {
    const entry = read().get(name);
    if (!entry) throw new LayoutError(`There is no saved layout called "${name}".`);
    return trackOf(entry);
  }

  /** Latest first, then any saved before times were kept, by name. */
  function list(): SavedLayout[] {
    return [...read()]
      .map(([name, entry]): SavedLayout => {
        const savedAt = entry.savedAt ?? null;
        try {
          return { name, savedAt, track: trackOf(entry) };
        } catch (err) {
          return { name, savedAt, track: null, problem: (err as Error).message };
        }
      })
      .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0) || a.name.localeCompare(b.name));
  }

  const has = (name: string) => read().has(name);

  /** Save a layout under its own name, replacing any already there. */
  function save(track: Track, now = Date.now()) {
    write(read().set(track.name, { ...track, savedAt: now }));
  }

  function rename(from: string, to: string) {
    const entries = read();
    const entry = entries.get(from);
    if (!entry || entries.has(to)) throw new Error(`Can't rename "${from}" to "${to}"`);
    entries.delete(from);
    write(entries.set(to, { ...entry, name: to }));
  }

  function remove(name: string) {
    const entries = read();
    entries.delete(name);
    write(entries);
  }

  return { list, load, has, save, rename, remove };
}

/** The app's one library; `createLibrary` exists so tests needn't have a browser. */
export const library = createLibrary(() => localStorage);
