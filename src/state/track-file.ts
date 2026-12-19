import { catalogue } from "../catalogue";
import { rectangularRoom, roomOutline } from "../layout/room";
import type { Placed, Track } from "../types";

export function trackFileName(track: Track): string {
  return `${track.name || "track"}.json`;
}

export function trackToJson(track: Track): string {
  return JSON.stringify(track, null, 2) + "\n";
}

/** Why a layout can't be opened, in words for the person opening it. */
export class LayoutError extends Error {}

/** Reads a layout file, or throws a LayoutError. */
export function trackFromJson(text: string): Track {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new LayoutError("This isn't a layout file. Choose a JSON file exported from this app.");
  }
  return readTrack(data);
}

/** A layout as it was saved before rooms could be any shape but a rectangle. */
type TrackV1 = Omit<Track, "version" | "room"> & { version: 1; room: { w: number; h: number } };

/** Checks a saved layout and brings it up to the current format, or throws a
 *  LayoutError. Nothing past this point expects a layout that doesn't hold
 *  together: an unknown piece, for one, can't be drawn. */
export function readTrack(data: unknown): Track {
  if (!isObject(data) || typeof data.version !== "number" || !Array.isArray(data.pieces))
    throw new LayoutError("This file isn't a layout from this app.");
  if (data.version > 2)
    throw new LayoutError("This layout was made with a newer version of the app. Reload the page to get the latest, then try again.");

  const unknown = data.pieces
    .map((p) => (isObject(p) ? p.defId : undefined))
    .filter((id): id is string => typeof id === "string" && !connectorCounts.has(id));
  if (unknown.length > 0)
    throw new LayoutError(`This layout uses pieces that this version of the app doesn't have: ${[...new Set(unknown)].join(", ")}.`);

  if (typeof data.name !== "string" || !isRoom(data) || !arePieces(data.pieces))
    throw new LayoutError("This layout is damaged: part of it is missing or doesn't make sense.");
  return upgrade(data as unknown as Track | TrackV1);
}

function upgrade(saved: Track | TrackV1): Track {
  if (saved.version !== 1) return saved;
  return { ...saved, version: 2, room: rectangularRoom(saved.room.w, saved.room.h) };
}

const connectorCounts = new Map(catalogue.map((d) => [d.id, d.connectors.length]));

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const areNumbers = (...values: unknown[]) => values.every((v) => Number.isFinite(v));
const isSize = (v: unknown) => areNumbers(v) && (v as number) > 0;

function isRoom({ version, room }: Record<string, unknown>): boolean {
  if (version === 1) return isObject(room) && isSize(room.w) && isSize(room.h);
  return (
    Array.isArray(room) &&
    room.every((r) => isObject(r) && (r.op === "add" || r.op === "remove") && areNumbers(r.x, r.y) && isSize(r.w) && isSize(r.h)) &&
    roomOutline(room).length > 0
  );
}

function arePieces(pieces: unknown[]): pieces is Placed[] {
  const byUid = new Map<unknown, Placed>();
  for (const p of pieces) {
    if (!isObject(p) || typeof p.uid !== "string" || byUid.has(p.uid)) return false;
    if (!isObject(p.pos) || !areNumbers(p.pos.x, p.pos.y, p.rotation)) return false;
    if (!Array.isArray(p.mates) || p.mates.length !== connectorCounts.get(p.defId as string)) return false;
    byUid.set(p.uid, p as unknown as Placed);
  }
  // Both ends of a join record it, so each must name the other.
  return [...byUid.values()].every(
    (p) =>
      (p.host === undefined || byUid.has(p.host)) &&
      p.mates.every((m, idx) => {
        if (m === null) return true;
        const back = isObject(m) && byUid.get(m.uid)?.mates[m.connectorIdx];
        return isObject(back) && back.uid === p.uid && back.connectorIdx === idx;
      }),
  );
}
