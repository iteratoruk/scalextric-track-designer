import { catalogue, getDef } from "../catalogue";
import { rectangularRoom, roomOutline } from "../layout/room";
import { worldConnector } from "../canvas/snap";
import { canJoin, freeEnds, hasEnd, withMate } from "../layout/ends";
import { canBank } from "../layout/banking";
import { MAX_HEIGHT } from "../layout/heights";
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

  if (typeof data.name !== "string" || !isRoom(data) || !arePieces(data.pieces) || !fitSingleLanes(data.pieces))
    throw new LayoutError("This layout is damaged: part of it is missing or doesn't make sense.");
  partBrokenJoints(data.pieces);
  freeLooseBorders(data.pieces);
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

const areHeights = (heldAt: unknown, ends: number) =>
  Array.isArray(heldAt) && heldAt.length === ends && heldAt.every((h) => h === null || (areNumbers(h) && h >= 0 && h <= MAX_HEIGHT));

function arePieces(pieces: unknown[]): pieces is Placed[] {
  const byUid = new Map<unknown, Placed>();
  for (const p of pieces) {
    if (!isObject(p) || typeof p.uid !== "string" || byUid.has(p.uid)) return false;
    if (!isObject(p.pos) || !areNumbers(p.pos.x, p.pos.y, p.rotation)) return false;
    const { defId, mates } = p;
    if (typeof defId !== "string" || !connectorCounts.has(defId)) return false;
    if (!Array.isArray(mates) || mates.length < connectorCounts.get(defId as string)!) return false;
    if (!mates.every((m, idx) => m === null || hasEnd(defId as string, idx))) return false;
    if (p.heldAt !== undefined && !areHeights(p.heldAt, connectorCounts.get(defId as string)!)) return false;
    if (p.banked !== undefined && !(p.banked === true && canBank(defId as string))) return false;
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

/** Layouts saved before single-lane track could join half an end have each C7017
 *  taking up the whole of one. Move those joints to the half it lies against; the
 *  pieces stay where they are. Any that don't line up were never sound, so come
 *  apart. Returns false if an end is joined both whole and by halves. */
function fitSingleLanes(pieces: Placed[]): boolean {
  const byUid = new Map(pieces.map((p) => [p.uid, p]));
  const isSingle = (p: Placed, idx: number) => getDef(p.defId).connectors[idx]?.singleLane;
  for (const p of pieces) {
    for (const [idx, mate] of [...p.mates.entries()]) {
      if (!mate || !isSingle(p, idx)) continue;
      const q = byUid.get(mate.uid)!;
      const fits = (i: number) =>
        canJoin({ defId: p.defId, idx }, { defId: q.defId, idx: i }) && apart(p, idx, q, i) < MAX_FLEX_MM;
      if (fits(mate.connectorIdx)) continue;
      q.mates = withMate(q, mate.connectorIdx, null);
      const half = freeEnds(q).find(fits);
      p.mates = withMate(p, idx, half === undefined ? null : { uid: q.uid, connectorIdx: half });
      if (half !== undefined) q.mates = withMate(q, half, { uid: p.uid, connectorIdx: idx });
    }
  }
  // What each end is joined to must be something it could join.
  return pieces.every((p) =>
    p.mates.every(
      (m, idx) =>
        !m ||
        (freeEnds({ ...p, mates: withMate(p, idx, null) }).includes(idx) &&
          canJoin({ defId: p.defId, idx }, { defId: byUid.get(m.uid)!.defId, idx: m.connectorIdx })),
    ),
  );
}

/** Turning track while dragging it used to pull joined pieces apart without freeing
 *  them. Free any such ends, so that they show, and leave the pieces where they are. */
function partBrokenJoints(pieces: Placed[]) {
  const byUid = new Map(pieces.map((p) => [p.uid, p]));
  for (const p of pieces) {
    for (const [idx, mate] of [...p.mates.entries()]) {
      const q = mate && byUid.get(mate.uid)!;
      if (!q || apart(p, idx, q, mate.connectorIdx) < BROKEN_MM) continue;
      p.mates = withMate(p, idx, null);
      q.mates = withMate(q, mate.connectorIdx, null);
    }
  }
}

/** Further apart than joined ends are in any sound layout. Some saved before the
 *  crossovers' sizes were corrected are up to 20 mm out; the shortest track turned in
 *  hand by one step is 30 mm out. */
const BROKEN_MM = 25;

/** Only a border can be clipped on, and only to track it fits. */
function freeLooseBorders(pieces: Placed[]) {
  const byUid = new Map(pieces.map((p) => [p.uid, p]));
  for (const p of pieces) {
    if (p.host !== undefined && !getDef(p.defId).borderFor?.includes(byUid.get(p.host)!.defId)) delete p.host;
  }
}

/** More than any joint flexes, and far less than the distance between lanes. */
const MAX_FLEX_MM = 5;

function apart(p: Placed, i: number, q: Placed, j: number): number {
  const a = worldConnector(p, i).pos;
  const b = worldConnector(q, j).pos;
  return Math.hypot(a.x - b.x, a.y - b.y);
}
