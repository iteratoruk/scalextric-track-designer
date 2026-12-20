import type { Track } from "../types";
import { LayoutError, readTrack } from "./track-file";

const KEY = "#layout=";

/** Far more than any layout needs. A link can come from anyone, and a short one can
 *  unpack to something huge. */
const MAX_BYTES = 5_000_000;

/** A link to the app at `page` that holds a whole layout. It goes after the #, which
 *  browsers don't send to the server. */
export async function linkTo(track: Track, page: string): Promise<string> {
  const packed = new Blob([JSON.stringify(shortened(track))]).stream().pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(packed).arrayBuffer());
  const base64 = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  return page + KEY + base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The layout held in the part of a link from the # on, or null if there is none.
 *  Throws a LayoutError if it can't be read. */
export async function trackFromLink(hash: string): Promise<Track | null> {
  if (!hash.startsWith(KEY)) return null;
  // A message can run its own punctuation on to the end of a link.
  const packed = /^[\w-]*/.exec(hash.slice(KEY.length))![0];
  let data: unknown;
  try {
    // Unpacking checks a sum at the end, which catches a link that was altered.
    const bytes = Uint8Array.from(atob(packed.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    data = JSON.parse(await unpack(bytes));
  } catch {
    throw new LayoutError("Part of the link is missing or has been changed. Ask for it again, or for the layout as a file.");
  }
  return readTrack(data);
}

async function unpack(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (let size = 0; ; ) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_BYTES) {
      void reader.cancel();
      throw new Error("too big");
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** The same layout in fewer characters: pieces named by number, and places to a
 *  ten-thousandth of a millimetre or degree, far finer than any joint. */
function shortened(track: Track): Track {
  const names = new Map(track.pieces.map(({ uid }, i) => [uid, i.toString(36)]));
  const round = (n: number) => Math.round(n * 1e4) / 1e4;
  return {
    ...track,
    pieces: track.pieces.map((p) => ({
      ...p,
      uid: names.get(p.uid)!,
      pos: { x: round(p.pos.x), y: round(p.pos.y) },
      rotation: round(p.rotation),
      mates: p.mates.map((m) => m && { ...m, uid: names.get(m.uid)! }),
      ...(p.host && { host: names.get(p.host)! }),
    })),
  };
}
