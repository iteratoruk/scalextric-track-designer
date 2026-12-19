import { MAX_HEIGHT } from "../layout/heights";
import { makeButton } from "./button";

/** A dialog with a heading. Esc, or a click outside it, closes it. */
export function makeDialog(cls: string, heading: string): HTMLDialogElement {
  const dialog = document.createElement("dialog");
  dialog.className = cls;
  const title = document.createElement("h2");
  title.id = `${cls}-title`;
  title.textContent = heading;
  dialog.setAttribute("aria-labelledby", title.id);
  dialog.append(title);
  // A click on the backdrop counts as one on the dialog. Go by where the press
  // began, so that dragging over a name in a box and letting go outside is safe.
  dialog.addEventListener("pointerdown", (ev) => {
    if (ev.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (ev.clientX < left || ev.clientX > right || ev.clientY < top || ev.clientY > bottom) dialog.close();
  });
  document.body.appendChild(dialog);
  return dialog;
}

/** Give a dialog's answer once, at once. Waiting for its `close` event, which can
 *  come late in a tab that isn't showing, would let a save lag behind. That event
 *  is only for when the browser closes it. */
function answering<T>(dialog: HTMLDialogElement, resolve: (answer: T | null) => void) {
  const finish = (answer: T | null) => {
    resolve(answer); // has no effect after the first
    dialog.close();
    dialog.remove();
  };
  dialog.addEventListener("close", () => finish(null));
  return finish;
}

type Choice<T> = { label: string; value: T; kind?: "main" | "danger" };

/** Ask a question. Resolves to the answer chosen, or null if it was closed. */
export function ask<T>(heading: string, message: string, choices: Choice<T>[]): Promise<T | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog("question", heading);
    const text = document.createElement("p");
    text.textContent = message;
    const finish = answering(dialog, resolve);
    const actions = document.createElement("div");
    actions.className = "actions";
    for (const { label, value, kind } of choices) {
      const button = makeButton(label, () => finish(value));
      if (kind) button.classList.add(kind);
      actions.append(button);
    }
    dialog.append(text, actions);
    dialog.showModal();
  });
}

export const tell = (heading: string, message: string) =>
  ask(heading, message, [{ label: "OK", value: null, kind: "main" }]);

/** Ask for a name. Resolves to it, trimmed, or null if it was closed. */
export function askName(heading: string, suggested: string): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog("question", heading);
    const finish = answering(dialog, resolve);
    const form = document.createElement("form");
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "text";
    input.value = suggested;
    input.autocomplete = "off";
    label.append("Name", input);
    const actions = document.createElement("div");
    actions.className = "actions";
    const save = makeButton("Save", () => form.requestSubmit());
    save.className = "main";
    const ready = () => (save.disabled = input.value.trim() === "");
    input.addEventListener("input", ready);
    ready();
    actions.append(save, makeButton("Cancel", () => finish(null)));
    form.append(label, actions);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const name = input.value.trim();
      if (name !== "") finish(name);
    });
    dialog.append(form);
    dialog.showModal();
    input.select();
  });
}

/** Ask how high to hold a joint. Resolves to that height, to a null one if it is to
 *  find its own level, or to null if the dialog was closed. */
export function askHeight(now: number, held: boolean): Promise<{ height: number | null } | null> {
  return new Promise((resolve) => {
    const dialog = makeDialog("question", "Height of this joint");
    const finish = answering(dialog, resolve);
    const form = document.createElement("form");
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = String(MAX_HEIGHT);
    input.required = true;
    input.value = String(now);
    label.append("Millimetres above the floor", input);
    const actions = document.createElement("div");
    actions.className = "actions";
    const hold = makeButton("Hold here", () => form.requestSubmit());
    hold.className = "main";
    actions.append(hold);
    if (held) actions.append(makeButton("Stop holding", () => finish({ height: null })));
    actions.append(makeButton("Cancel", () => finish(null)));
    form.append(label, actions);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      finish({ height: input.valueAsNumber });
    });
    dialog.append(form);
    dialog.showModal();
    input.select();
  });
}
