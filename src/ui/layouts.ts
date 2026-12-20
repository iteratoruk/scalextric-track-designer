import { zoomToFit } from "../canvas/canvas";
import { library, type SavedLayout } from "../state/library";
import {
  clearTrack,
  gesture,
  gestureOpen,
  getState,
  hasUnsavedChanges,
  markSaved,
  recoverTrack,
  savedAs,
  savedLayoutGone,
  savedLayoutRenamed,
  setTrack,
  subscribe,
} from "../state/store";
import { createRecovery } from "../state/recovery";
import { trackFromLink } from "../state/link";
import { trackFromJson } from "../state/track-file";
import type { Track } from "../types";
import { makeButton } from "./button";
import { ask, askName, makeDialog, tell } from "./dialog";
import { chooseFile } from "./files";
import { layoutPicture } from "./picture";

// What can be done with a layout as a whole: start, open, import and save one,
// and look after the saved ones.

export async function newLayout() {
  if (!(await readyToLeave())) return;
  gesture(clearTrack);
  zoomToFit();
}

/** Save to where the layout was saved before, or ask for a name if it hasn't
 *  been. Resolves to whether it was saved. */
export async function save(): Promise<boolean> {
  const name = savedAs();
  return name === null ? saveAs() : store(name);
}

export async function saveAs(): Promise<boolean> {
  const { name } = getState().track;
  const chosen = await askName("Save layout as", name === "untitled" ? "" : name);
  if (chosen === null) return false;
  if (chosen !== savedAs() && library.has(chosen)) {
    const replace = await ask("Replace it?", `There is already a saved layout called "${chosen}". Saving this one under that name will replace it.`, [
      { label: "Replace", value: true, kind: "danger" },
      { label: "Cancel", value: false },
    ]);
    if (!replace) return false;
  }
  return store(chosen);
}

async function store(name: string): Promise<boolean> {
  if (name === savedAs() && library.changedElsewhere(name)) {
    const replace = await ask("Replace the newer one?", `"${name}" has been saved again since you opened it here, perhaps in another tab. Saving now will replace that. To keep both, cancel and use Save as.`, [
      { label: "Replace", value: true, kind: "danger" },
      { label: "Cancel", value: false },
    ]);
    if (!replace) return false;
  }
  try {
    library.save({ ...getState().track, name });
  } catch {
    await cantStore();
    return false;
  }
  markSaved(name);
  return true;
}

const cantStore = () =>
  tell("Not saved", "The browser wouldn't store it. Its storage may be full or turned off. Export the layout as a file to keep it safe.");

/** Give the chance to save changes that are about to be lost. Resolves to whether
 *  to carry on. */
async function readyToLeave(): Promise<boolean> {
  if (!hasUnsavedChanges()) return true;
  const answer = await ask("Save your changes?", `"${getState().track.name}" has changes that haven't been saved.`, [
    { label: "Save", value: "save", kind: "main" },
    { label: "Don't save", value: "leave" },
    { label: "Cancel", value: "stay" },
  ]);
  if (answer === "save") return save();
  return answer === "leave";
}

/** Put a layout on the canvas, unless the one there should be kept. */
async function open(track: Track, name: string | null): Promise<boolean> {
  if (!(await readyToLeave())) return false;
  gesture(() => setTrack(track, name));
  zoomToFit();
  return true;
}

/** Open a layout from a file. Resolves to whether it was opened. */
export async function importFile(file: File): Promise<boolean> {
  let track: Track;
  try {
    track = trackFromJson(await file.text());
  } catch (err) {
    await tell(`Can't open ${file.name}`, (err as Error).message);
    return false;
  }
  return open(track, null);
}

/** Open the layout held in the page's address, if there is one. Resolves to whether
 *  it was opened. */
async function openLink(): Promise<boolean> {
  const { hash } = location;
  let track: Track | null;
  try {
    track = await trackFromLink(hash);
  } catch (err) {
    forgetLink();
    await tell("Can't open this link", (err as Error).message);
    return false;
  }
  if (!track) return false;
  if (!(await open(track, null))) {
    forgetLink();
    return false;
  }
  // Until something changes, leave it in the address, so that reloading the page or
  // bookmarking it still works. After that it would bring back the wrong layout.
  const opened = getState().track;
  const stop = subscribe(() => {
    const changed = getState().track !== opened || hasUnsavedChanges() || savedAs() !== null;
    if (!changed && location.hash === hash) return;
    stop();
    if (location.hash === hash) forgetLink();
  });
  return true;
}

const forgetLink = () => history.replaceState(null, "", location.pathname + location.search);

/** Start with the layout in the link that was followed here, or else with any unsaved
 *  work. Work left behind isn't touched by following a link: it is there next time. */
export async function startWithWork() {
  const linked = await openLink();
  await recoverUnsavedWork(!linked);
  window.addEventListener("hashchange", () => void openLink()); // a link put into this tab
}

/** Let a layout file be dropped anywhere on the app. Without this the browser
 *  would leave the page to show the file. */
export function acceptDroppedFiles() {
  const hasFile = (ev: DragEvent) => ev.dataTransfer?.types.includes("Files") ?? false;
  window.addEventListener("dragover", (ev) => {
    if (!hasFile(ev)) return;
    ev.preventDefault();
    document.body.classList.add("file-over");
  });
  window.addEventListener("dragleave", (ev) => {
    if (!ev.relatedTarget) document.body.classList.remove("file-over");
  });
  window.addEventListener("drop", (ev) => {
    document.body.classList.remove("file-over");
    if (!hasFile(ev)) return;
    ev.preventDefault();
    const file = ev.dataTransfer?.files[0];
    if (file && !document.querySelector("dialog[open]")) void importFile(file);
  });
}

const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** The saved layouts, to open, rename or delete, and a way to import a file. */
export function openLayouts() {
  const dialog = makeDialog("layouts", "Open a layout");
  const close = () => {
    dialog.close();
    dialog.remove();
  };
  const list = document.createElement("ul");
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(
    makeButton("Import a file", async () => {
      const file = await chooseFile();
      if (file && (await importFile(file))) close();
    }),
    makeButton("Close", close),
  );
  dialog.append(list, actions);
  dialog.addEventListener("close", () => dialog.remove());

  const refresh = () => {
    const layouts = library.list();
    list.replaceChildren(...layouts.map(row));
    if (layouts.length === 0) {
      const none = document.createElement("li");
      none.className = "none";
      none.textContent = library.isDamaged()
        ? "The layouts saved in this browser are damaged and can't be read. If you save another, a copy of them is kept in the browser's storage."
        : "Nothing saved in this browser yet. Save a layout to see it here, or import a file.";
      list.append(none);
    }
  };

  function row(layout: SavedLayout): HTMLLIElement {
    const { name, savedAt, track } = layout;
    const li = document.createElement("li");
    const title = document.createElement("span");
    title.className = "name";
    title.textContent = name;
    const detail = document.createElement("span");
    detail.className = "detail";
    detail.textContent = !track
      ? layout.problem
      : [savedAt === null ? "Saved some time ago" : `Saved ${when.format(savedAt)}`, ...(name === savedAs() ? ["open now"] : [])].join(", ");

    const choose = makeButton("", async () => {
      if (!track || !(await open(track, name))) return;
      library.opened(name, savedAt);
      close();
    });
    choose.className = "choose";
    choose.disabled = !track;
    choose.setAttribute("aria-label", `Open ${name}`);
    const words = document.createElement("span");
    words.append(title, detail);
    choose.append(track ? layoutPicture(track) : document.createElement("span"), words);

    const rename = makeButton("Rename", () => li.replaceChildren(renaming()));
    rename.setAttribute("aria-label", `Rename ${name}`);
    const remove = makeButton("Delete", async () => {
      const sure = await ask("Delete this layout?", `"${name}" will be deleted from this browser. This can't be undone.`, [
        { label: "Delete", value: true, kind: "danger" },
        { label: "Cancel", value: false },
      ]);
      if (!sure) return;
      library.remove(name);
      savedLayoutGone(name);
      refresh();
    });
    remove.setAttribute("aria-label", `Delete ${name}`);
    li.append(choose, rename, remove);

    function renaming(): HTMLFormElement {
      const form = document.createElement("form");
      const input = document.createElement("input");
      input.type = "text";
      input.value = name;
      input.setAttribute("aria-label", `New name for ${name}`);
      const problem = document.createElement("p");
      problem.setAttribute("role", "alert");
      input.addEventListener("input", () => (problem.textContent = ""));
      input.addEventListener("keydown", (ev) => {
        if (ev.key !== "Escape") return;
        ev.preventDefault(); // or it would close the dialog
        refresh();
      });
      const done = makeButton("Rename", () => form.requestSubmit());
      done.className = "main";
      form.append(input, done, makeButton("Cancel", refresh), problem);
      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const to = input.value.trim();
        if (to !== name && to !== "") {
          if (library.has(to)) {
            problem.textContent = `There is already a layout called "${to}".`;
            return;
          }
          library.rename(name, to);
          savedLayoutRenamed(name, to);
        }
        refresh();
      });
      queueMicrotask(() => input.select());
      return form;
    }
    return li;
  }

  refresh();
  dialog.showModal();
}

/** Have the browser ask before the page is closed or reloaded, if that would lose
 *  changes. It words the question itself. */
export function warnBeforeLeaving() {
  window.addEventListener("beforeunload", (ev) => {
    if (hasUnsavedChanges()) ev.preventDefault();
  });
}

/** Keep a copy of unsaved work as it is done, and carry on with any that a closed
 *  tab left behind, as after a crash, if asked to. */
async function recoverUnsavedWork(carryOn: boolean) {
  const id = crypto.randomUUID();
  const recovery = createRecovery(() => localStorage, id);
  const lockOf = "scalextric:tab:";
  // A tab holds a lock for as long as it is open, however it comes to close.
  void navigator.locks?.request(lockOf + id, () => new Promise(() => {}));
  const { held = [] } = (await navigator.locks?.query()) ?? {};
  const openTabs = new Set(held.flatMap(({ name }) => (name?.startsWith(lockOf) ? [name.slice(lockOf.length)] : [])));

  const work = !carryOn || hasUnsavedChanges() ? null : recovery.takeOver(openTabs);
  if (work) {
    const { track, savedAs: name, savedAt } = work;
    const stillSaved = name !== null && library.has(name);
    if (stillSaved) library.opened(name, savedAt);
    recoverTrack(track, stillSaved ? name : null);
    zoomToFit();
  }

  let kept = "";
  const keep = () => {
    if (gestureOpen()) return;
    const { track } = getState();
    const name = savedAs();
    const unsaved = hasUnsavedChanges();
    const now = unsaved ? JSON.stringify([track, name]) : "";
    if (now === kept) return; // only something like the selection changed
    kept = now;
    recovery.keep(unsaved ? { track, savedAs: name, savedAt: name === null ? null : library.lastSeen(name) } : null);
  };
  keep();
  subscribe(keep);
}
