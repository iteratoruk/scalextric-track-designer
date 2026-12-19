import type { Vec } from "../types";

const NS = "http://www.w3.org/2000/svg";

/** Labelled ticks need at least this much room on screen, so labels never run
 *  into each other; with ten ticks to each, the small ones get a tenth of it. */
const MIN_LABEL_GAP_PX = 70;

export type Tick = { at: number; label: string | null };

/** Ticks for a ruler showing `from` to `to` (mm of track), spaced to suit the
 *  zoom: labelled ones fall on round 1, 2 or 5 steps, ten ticks to each, and
 *  are in metres or centimetres, whichever is shorter to read. */
export function rulerScale(from: number, to: number, pxPerMm: number): { unit: "m" | "cm"; ticks: Tick[] } {
  const wanted = MIN_LABEL_GAP_PX / pxPerMm;
  const decade = 10 ** Math.floor(Math.log10(wanted));
  const major = [1, 2, 5, 10].map((n) => n * decade).find((step) => step >= wanted * (1 - 1e-9))!;
  const unit = major >= 500 ? "m" : "cm";
  const perUnit = unit === "m" ? 1000 : 10;

  const ticks: Tick[] = [];
  const last = Math.floor((to / major) * 10 + 1e-9);
  for (let n = Math.ceil((from / major) * 10 - 1e-9); n <= last; n++) {
    const at = (n * major) / 10 || 0; // `|| 0` turns −0 into 0
    ticks.push({ at, label: n % 10 === 0 ? String(Number((at / perUnit).toFixed(2))) : null });
  }
  return { unit, ticks };
}

export type Rulers = {
  /** Redraw for a canvas `size` px across, where the room's corner is at
   *  `origin` px from its top left. */
  draw(size: Vec, origin: Vec, pxPerMm: number): void;
  /** Mark the pointer's position, in px from the canvas's top left, or hide it. */
  point(at: Vec | null): void;
};

/** Rulers along the top and left of the canvas, in strips of their own so they
 *  never cover the track. */
export function mountRulers(host: HTMLElement): Rulers {
  const top = strip("ruler ruler-top");
  const left = strip("ruler ruler-left");
  const corner = document.createElement("div");
  corner.className = "ruler-corner";
  host.append(corner, top.svg, left.svg);

  return {
    draw(size, origin, pxPerMm) {
      const x = rulerScale(-origin.x / pxPerMm, (size.x - origin.x) / pxPerMm, pxPerMm);
      const y = rulerScale(-origin.y / pxPerMm, (size.y - origin.y) / pxPerMm, pxPerMm);
      corner.textContent = x.unit;
      top.ticks.replaceChildren(
        ...x.ticks.flatMap((t) => {
          const px = origin.x + t.at * pxPerMm;
          return [line(px, t.label === null ? 16 : 6, px, 22), ...(t.label === null ? [] : [text(px + 4, 13, t.label)])];
        }),
      );
      left.ticks.replaceChildren(
        ...y.ticks.flatMap((t) => {
          const px = origin.y + t.at * pxPerMm;
          return [line(t.label === null ? 30 : 20, px, 36, px), ...(t.label === null ? [] : [text(4, px + 13, t.label)])];
        }),
      );
    },
    point(at) {
      for (const { marker } of [top, left]) marker.style.display = at ? "" : "none";
      if (!at) return;
      top.marker.setAttribute("transform", `translate(${at.x} 0)`);
      left.marker.setAttribute("transform", `translate(0 ${at.y})`);
    },
  };

  function strip(cls: string) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", cls);
    const ticks = document.createElementNS(NS, "g");
    const marker = cls.endsWith("top") ? line(0, 0, 0, 22) : line(0, 0, 36, 0);
    marker.setAttribute("class", "pointer-mark");
    marker.style.display = "none";
    svg.append(ticks, marker);
    return { svg, ticks, marker };
  }
}

function line(x1: number, y1: number, x2: number, y2: number): SVGLineElement {
  const l = document.createElementNS(NS, "line");
  for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) l.setAttribute(k, String(v));
  return l;
}

function text(x: number, y: number, content: string): SVGTextElement {
  const t = document.createElementNS(NS, "text");
  t.setAttribute("x", String(x));
  t.setAttribute("y", String(y));
  t.textContent = content;
  return t;
}
