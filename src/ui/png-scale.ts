/** Pixels per mm for a PNG of a drawing `w` × `h` mm: 2, unless that would be
 *  more than a browser can draw. Chrome and Firefox fail silently somewhere
 *  past 16,384 px on a side, or a few hundred megapixels in all. */
export function pngScale(w: number, h: number): number {
  return Math.min(2, 16000 / Math.max(w, h), Math.sqrt(160e6 / (w * h)));
}
