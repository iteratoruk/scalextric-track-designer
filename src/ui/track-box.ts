import { catalogue } from "../catalogue";
import { availability, describePiece, pieceGroups, usedCounts } from "../palette/pieces";
import { makeThumb } from "../palette/thumb";
import { box, boxFromJson, boxToJson, MAX_OWNED } from "../state/box";
import { getState } from "../state/store";
import type { PieceDef } from "../types";
import { makeButton } from "./button";
import { ask, makeDialog, tell } from "./dialog";
import { chooseFile, downloadJson } from "./files";
import { isEmpty, shoppingLines, shoppingList, type ShoppingLine } from "./shopping";

const THUMB_PX_PER_MM = 0.12;

/** What is still to buy for the layout on the canvas, and the track already owned. */
export function openTrackBox() {
  const { track } = getState();
  const used = usedCounts(track.pieces);
  const dialog = makeDialog("track-box", "Track box");
  dialog.addEventListener("close", () => dialog.remove());

  const shopping = element("section", "shopping");
  shopping.setAttribute("aria-live", "polite");
  const showShopping = () => {
    const list = shoppingList(track.pieces, box.owned());
    const { buy, find, note } = shoppingLines(list);
    const parts: HTMLElement[] = [];
    if (track.pieces.length === 0) parts.push(element("p", "", "Lay some track to see what it needs."));
    else if (isEmpty(list)) parts.push(element("p", "", "You have every piece this layout needs."));
    if (buy.length > 0) parts.push(element("h3", "", "To buy"), linesOf(buy));
    if (find.length > 0) parts.push(element("h3", "", "To find second-hand"), linesOf(find));
    if (note) parts.push(element("p", "", note));
    shopping.replaceChildren(element("h3", "title", `Shopping list for "${track.name}"`), ...parts);
  };

  const owned = element("section", "owned");
  const showOwned = () => {
    const counts = box.owned();
    owned.replaceChildren(
      element("h3", "title", "What you own"),
      ...pieceGroups(catalogue).flatMap(({ title, defs }) => [
        element("h4", "", title),
        ...defs.map((def) => pieceRow(def, counts.get(def.id) ?? 0, used.get(def.id) ?? 0, showShopping)),
      ]),
    );
  };
  const refresh = () => {
    showShopping();
    showOwned();
  };
  refresh();

  const body = element("div", "body");
  body.append(shopping, owned);
  const actions = element("div", "actions");
  const done = makeButton("Done", () => dialog.close());
  done.className = "main";
  actions.append(
    done,
    makeButton("Export box", () => downloadJson(boxToJson(box.owned()), "track-box.json")),
    makeButton("Import box", async () => {
      if (await importBox()) refresh();
    }),
  );
  dialog.append(body, actions);
  dialog.showModal();
  done.focus(); // or the first number would be, and a phone would open its keyboard
}

async function importBox(): Promise<boolean> {
  const file = await chooseFile();
  if (!file) return false;
  try {
    const owned = boxFromJson(await file.text());
    if (box.owned().size > 0) {
      const replace = await ask("Replace your track box?", `What you have entered here will be replaced by what is in ${file.name}.`, [
        { label: "Replace", value: true, kind: "danger" },
        { label: "Cancel", value: false },
      ]);
      if (!replace) return false;
    }
    box.replace(owned);
    return true;
  } catch (err) {
    await tell(`Can't open ${file.name}`, (err as Error).message);
    return false;
  }
}

function linesOf(lines: ShoppingLine[]): HTMLElement {
  const list = element("ul");
  for (const { count, code, title, detail } of lines) {
    const row = element("li");
    const words = element("span", "words");
    words.append(element("strong", "", `${code} ${title}`), element("span", "detail", detail));
    row.append(element("span", "count", `${count} ×`), words);
    list.append(row);
  }
  return list;
}

function pieceRow(def: PieceDef, count: number, used: number, changed: () => void): HTMLElement {
  const { code, title } = describePiece(def);
  const row = element("label", "row");
  const thumb = element("span", "thumb");
  thumb.append(makeThumb(def, THUMB_PX_PER_MM));
  const words = element("span", "words");
  words.append(element("strong", "", title), element("span", "detail", `${code}${availability(def)}${used ? `, layout uses ${used}` : ""}`));
  const input = document.createElement("input");
  input.type = "number";
  input.min = "0";
  input.max = String(MAX_OWNED);
  input.value = count ? String(count) : "";
  input.placeholder = "0";
  input.inputMode = "numeric";
  input.addEventListener("input", () => {
    if (!input.checkValidity()) return;
    try {
      box.set(def.id, input.value === "" ? 0 : input.valueAsNumber);
    } catch {
      void tell("Not saved", "The browser wouldn't store it. Its storage may be full or turned off.");
    }
    changed();
  });
  row.append(thumb, words, input);
  return row;
}

function element(tag: string, cls = "", text = ""): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
