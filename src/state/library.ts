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
  // A Map, so that a layout can have any name, even "__proto__". Null if what is
  // stored can't be read.
  function readStored(): Map<string, Entry> | null {
    const text = storage().getItem(KEY);
    if (text === null) return new Map();
    try {
      const stored: unknown = JSON.parse(text);
      if (typeof stored !== "object" || stored === null || Array.isArray(stored)) return null;
      return new Map(Object.entries(stored as Record<string, Entry>));
    } catch {
      return null;
    }
  }
  const read = () => {
    try {
      return readStored() ?? new Map<string, Entry>();
    } catch {
      return new Map<string, Entry>(); // storage is turned off
    }
  };

  function write(entries: Map<string, Entry>) {
    // Writing over layouts that can't be read would lose any hope of saving them.
    if (readStored() === null) storage().setItem(`${KEY}:damaged-${Date.now()}`, storage().getItem(KEY)!);
    storage().setItem(KEY, JSON.stringify(Object.fromEntries(entries)));
  }

  /** Whether there are saved layouts, but too damaged to read. */
  function isDamaged(): boolean {
    try {
      return readStored() === null;
    } catch {
      return false;
    }
  }

  /** When each layout opened or saved here was last saved, as far as we know. */
  const seen = new Map<string, number | null>();
  const savedAtOf = (name: string) => read().get(name)?.savedAt ?? null;
  const lastSeen = (name: string) => seen.get(name) ?? null;
  const opened = (name: string, savedAt: number | null) => void seen.set(name, savedAt);

  /** Whether a layout has been saved since it was last opened or saved here, as it
   *  can be from another tab. */
  const changedElsewhere = (name: string) => read().has(name) && seen.has(name) && savedAtOf(name) !== seen.get(name);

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
        const savedAt = entry?.savedAt ?? null;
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
    seen.set(track.name, now);
  }

  function rename(from: string, to: string) {
    const entries = read();
    const entry = entries.get(from);
    if (!entry || entries.has(to)) throw new Error(`Can't rename "${from}" to "${to}"`);
    entries.delete(from);
    write(entries.set(to, { ...entry, name: to }));
    if (seen.has(from)) seen.set(to, seen.get(from)!);
    seen.delete(from);
  }

  function remove(name: string) {
    const entries = read();
    entries.delete(name);
    write(entries);
  }

  return { list, load, has, save, rename, remove, opened, lastSeen, changedElsewhere, isDamaged };
}

/** The app's one library; `createLibrary` exists so tests needn't have a browser. */
export const library = createLibrary(() => localStorage);
