import { catalogue } from "../catalogue";

const KEY = "scalextric:box";

/** The track someone owns: how many of each piece, by def id. */
export type Owned = Map<string, number>;

/** More than anyone would own, so that a slip of the keys can't do much. */
export const MAX_OWNED = 999;

/** Raised when a file isn't a track box. The message is for whoever opened it. */
export class BoxError extends Error {}

export function boxToJson(owned: Owned): string {
  return JSON.stringify({ kind: "scalextric-track-box", version: 1, owned: Object.fromEntries(owned) }, null, 2);
}

/** Read a track box. Pieces the app doesn't know are left out. */
export function boxFromJson(text: string): Owned {
  let data: { kind?: unknown; owned?: unknown } | null;
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    data = null;
  }
  const owned = data?.kind === "scalextric-track-box" ? data.owned : null;
  if (typeof owned !== "object" || owned === null || Array.isArray(owned))
    throw new BoxError("This isn't a track box file. Export one from the app to see what it looks like.");
  const counts = owned as Record<string, unknown>;
  return new Map(catalogue.flatMap(({ id }) => (Object.hasOwn(counts, id) && isCount(counts[id]) ? [[id, counts[id]] as const] : [])));
}

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) <= MAX_OWNED;

/** The track box kept in this browser. It is the same whichever layout is open. */
export function createBox(storage: () => Pick<Storage, "getItem" | "setItem">) {
  // Read afresh each time, as another tab may have changed it.
  function owned(): Owned {
    try {
      return boxFromJson(storage().getItem(KEY) ?? "");
    } catch {
      return new Map();
    }
  }

  function replace(all: Owned) {
    const before = storage().getItem(KEY);
    // As with saved layouts, never write over something that can't be read.
    if (before !== null && !readable(before)) storage().setItem(`${KEY}:damaged-${Date.now()}`, before);
    storage().setItem(KEY, boxToJson(all));
  }

  function set(id: string, count: number) {
    const all = owned();
    if (isCount(count)) all.set(id, count);
    else all.delete(id);
    replace(all);
  }

  return { owned, set, replace };
}

function readable(text: string): boolean {
  try {
    boxFromJson(text);
    return true;
  } catch {
    return false;
  }
}

/** The app's one track box; `createBox` exists so tests needn't have a browser. */
export const box = createBox(() => localStorage);
