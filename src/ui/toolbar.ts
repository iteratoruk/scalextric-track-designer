import { clearTrack, gesture, getState, setTrack, subscribe } from "../state/store";
import { saveTrack, loadTrack, listTracks } from "../state/persistence";
import { trackFileName, trackToJson } from "../state/track-file";
import { makeButton } from "./button";
import { exportPng } from "./export";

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
    if (name.textContent === track.name) return;
    name.textContent = track.name;
    document.title = `${track.name} - Scalextric Track Designer`;
  };
  showName();
  subscribe(showName);

  el.replaceChildren(
    title,
    makeButton("New", newTrack),
    makeButton("Open", openTrack),
    makeButton("Save", save),
    makeMenu("Export", [
      ["Picture (PNG)", () => exportPng(`${getState().track.name || "track"}.png`)],
      ["Layout file (JSON)", exportJson],
    ]),
  );
}

function newTrack() {
  if (getState().track.pieces.length > 0 && !confirm("Discard current track?")) return;
  gesture(clearTrack);
}

function save() {
  const { track } = getState();
  const name = prompt("Save as:", track.name || "untitled");
  if (!name) return;
  saveTrack({ ...track, name });
}

function openTrack() {
  const names = listTracks();
  if (names.length === 0) {
    alert("No saved tracks.");
    return;
  }
  const name = prompt(`Open which?\n\n${names.join("\n")}`, names[0]);
  if (!name) return;
  const track = loadTrack(name);
  if (!track) {
    alert(`Not found: ${name}`);
    return;
  }
  gesture(() => setTrack(track));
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
