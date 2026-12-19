import { getState, hasUnsavedChanges, subscribe } from "../state/store";
import { trackFileName, trackToJson } from "../state/track-file";
import { makeButton } from "./button";
import { exportPng } from "./export";
import { newLayout, openLayouts, save, saveAs } from "./layouts";

/** The header: which layout this is, and what can be done with it as a whole. */
export function mountToolbar(el: HTMLElement) {
  const name = document.createElement("strong");
  const app = document.createElement("h1");
  app.textContent = "Scalextric Track Designer";
  const title = document.createElement("div");
  title.className = "title";
  title.append(name, app);
  const showName = () => {
    const { track } = getState();
    const unsaved = hasUnsavedChanges();
    const title = `${unsaved ? "* " : ""}${track.name} - Scalextric Track Designer`;
    if (document.title === title) return;
    document.title = title;
    name.textContent = track.name;
    app.textContent = unsaved ? "Unsaved changes" : "Scalextric Track Designer";
    app.classList.toggle("unsaved", unsaved);
  };
  showName();
  subscribe(showName);

  el.replaceChildren(
    title,
    makeButton("New", newLayout),
    makeButton("Open", openLayouts),
    makeButton("Save", save),
    makeButton("Save as", saveAs),
    makeMenu("Export", [
      ["Plan and piece list (print or PDF)", () => window.print()],
      ["Picture (PNG)", () => exportPng(`${getState().track.name || "track"}.png`)],
      ["Layout file (JSON)", exportJson],
    ]),
  );
}

function exportJson() {
  const { track } = getState();
  const blob = new Blob([trackToJson(track)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = trackFileName(track);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** A button that opens a short list of choices under it. */
function makeMenu(label: string, choices: [label: string, choose: () => void][]): HTMLElement {
  const menu = document.createElement("details");
  menu.className = "menu";
  const summary = document.createElement("summary");
  summary.textContent = label;
  const close = () => (menu.open = false);
  const list = document.createElement("div");
  list.append(
    ...choices.map(([text, choose]) =>
      makeButton(text, () => {
        close();
        choose();
      }),
    ),
  );
  menu.append(summary, list);
  window.addEventListener("pointerdown", (ev) => {
    if (!menu.contains(ev.target as Node)) close();
  });
  menu.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || !menu.open) return;
    ev.stopPropagation(); // or it would deselect as well
    close();
    summary.focus();
  });
  return menu;
}
