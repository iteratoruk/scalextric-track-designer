import { icon, type IconName } from "./icons";

export function makeButton(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  // Prevent the button from grabbing focus on click so Space afterwards arms
  // pan rather than re-firing the button's action.
  b.addEventListener("mousedown", (ev) => ev.preventDefault());
  b.addEventListener("click", onClick);
  return b;
}

/** A button showing only an icon. Its name, with any shortcut, is its tooltip. */
export function makeIconButton(name: IconName, label: string, onClick: () => void, shortcut?: string): HTMLButtonElement {
  const b = makeButton("", onClick);
  b.appendChild(icon(name));
  b.setAttribute("aria-label", label);
  b.title = shortcut ? `${label} (${shortcut})` : label;
  return b;
}
