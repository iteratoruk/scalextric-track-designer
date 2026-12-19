import { rectangularRoom } from "../layout/room";
import type { Track } from "../types";

export function trackFileName(track: Track): string {
  return `${track.name || "track"}.json`;
}

export function trackToJson(track: Track): string {
  return JSON.stringify(track, null, 2) + "\n";
}

export function trackFromJson(text: string): Track {
  return upgradeTrack(JSON.parse(text));
}

/** A layout as it was saved before rooms could be any shape but a rectangle. */
type TrackV1 = Omit<Track, "version" | "room"> & { version: 1; room: { w: number; h: number } };

/** Brings a saved layout up to the current format. */
export function upgradeTrack(saved: Track | TrackV1): Track {
  if (saved.version !== 1) return saved;
  return { ...saved, version: 2, room: rectangularRoom(saved.room.w, saved.room.h) };
}
