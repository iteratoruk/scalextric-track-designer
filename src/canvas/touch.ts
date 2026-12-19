// Whether the app is being used by touch. Some devices have a mouse as well, so it
// is whichever was used last.

let touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const listeners: (() => void)[] = [];

export const usingTouch = () => touch;

/** Call back whenever the answer changes. */
export function onTouchChange(fn: () => void) {
  listeners.push(fn);
}

export function watchForTouch() {
  document.body.classList.toggle("touch", touch);
  window.addEventListener(
    "pointerdown",
    (ev) => {
      const now = ev.pointerType !== "mouse";
      if (now === touch) return;
      touch = now;
      document.body.classList.toggle("touch", touch);
      for (const fn of listeners) fn();
    },
    { capture: true },
  );
}
