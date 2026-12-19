import type { Track } from "../types";

export function trackFileName(track: Track): string {
  return `${track.name || "track"}.json`;
}

export function trackToJson(track: Track): string {
  return JSON.stringify(track, null, 2) + "\n";
}

export function trackFromJson(text: string): Track {
  return JSON.parse(text) as Track;
}
