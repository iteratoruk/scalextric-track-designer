const NS = "http://www.w3.org/2000/svg";

const PATHS = {
  select: "M6 3V19L10 15L13 21L15.5 20L12.7 14H18Z",
  addRoom: "M4 4H14V10H20V20H4ZM17 2V7M14.5 4.5H19.5",
  cutRoom: "M4 4H20V20H13V14H4ZM4 18H9",
  heights: "M3 19H7L15 8H21M15 12V19M19 12V19",
  undo: "M4 9H14A5 5 0 0 1 14 19H9M8 5L4 9L8 13",
  redo: "M20 9H10A5 5 0 0 0 10 19H15M16 5L20 9L16 13",
  zoomIn: "M12 5V19M5 12H19",
  zoomOut: "M5 12H19",
  fit: "M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15",
  turn: "M19 12A7 7 0 1 1 15 5.7M15 2V6.5H10.5",
  turnBack: "M5 12A7 7 0 1 0 9 5.7M9 2V6.5H13.5",
  bank: "M3 19H21M3 19L20 8",
  free: "M3 8H9V16H3M21 8H15V16H21M12 4V7M12 17V20",
  duplicate: "M8 8H20V20H8ZM4 16V4H16",
  selectMore: "M4 4H7M10 4H14M17 4H20V7M4 4V7M4 10V14M4 17V20H7M20 10V11M10 20H11M17 13V21M13 17H21",
  delete: "M4 7H20M9 7V4H15V7M6 7L7 20H17L18 7M10 11V16M14 11V16",
  help: "M9 9A3 3 0 1 1 12 12.5V14M12 17.5V18",
  search: "M11 4A7 7 0 1 1 11 18A7 7 0 1 1 11 4M16 16L21 21",
};
export type IconName = keyof typeof PATHS;

export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", PATHS[name]);
  svg.appendChild(path);
  return svg;
}
