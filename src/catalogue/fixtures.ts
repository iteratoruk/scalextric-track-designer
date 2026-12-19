import { afterAll, beforeAll } from "vitest";
import type { PieceDef, Vec } from "../types";

export type Drawn = { tag: string; attrs: Record<string, string> };

/** `render()` needs just enough of a DOM to collect tags and attributes. Call at
 *  the top of a test file that reads a piece's drawing. */
export function collectDrawings() {
  const original = globalThis.document;
  beforeAll(() => {
    globalThis.document = {
      createElementNS: (_: string, tag: string) => {
        const attrs: Record<string, string> = {};
        return { tag, attrs, setAttribute: (k: string, v: string) => void (attrs[k] = v) };
      },
    } as unknown as Document;
  });
  afterAll(() => {
    globalThis.document = original;
  });
}

export function drawn(def: PieceDef, cls?: string): Drawn[] {
  const all = def.render() as unknown as Drawn[];
  return cls === undefined ? all : all.filter((el) => el.attrs.class === cls);
}

/** The corners of a shape made only of straight lines. */
export function corners({ attrs }: Drawn): Vec[] {
  const n = attrs.d!.match(/-?\d+(\.\d+)?(e-?\d+)?/g)!.map(Number);
  return Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[2 * i]!, y: n[2 * i + 1]! }));
}

/** The area those corners enclose. */
export function area(pts: Vec[]): number {
  return Math.abs(pts.reduce((sum, p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    return sum + p.x * q.y - q.x * p.y;
  }, 0)) / 2;
}
