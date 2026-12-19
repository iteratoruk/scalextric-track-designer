import { bankSelected, deleteSelected, duplicateSelected, isSelectingMore, rotateSelected, selectMore } from "../canvas/canvas";
import { onTouchChange, usingTouch } from "../canvas/touch";
import { canBank } from "../layout/banking";
import { detach, gesture, getState, subscribe } from "../state/store";
import { makeIconButton } from "./button";

/** What can be done to what is selected, as buttons big enough for a finger. They
 *  stand in for the keyboard, and for the small handles drawn beside a piece. */
export function mountActions(host: HTMLElement) {
  const back = makeIconButton("turnBack", "Turn back", () => rotateSelected(-1));
  const turn = makeIconButton("turn", "Turn", () => rotateSelected(1));
  const bank = makeIconButton("bank", "Bank", bankSelected);
  const free = makeIconButton("free", "Free from its neighbours", () => {
    const { selectedUid } = getState();
    if (selectedUid) gesture(() => detach(selectedUid));
  });
  const copy = makeIconButton("duplicate", "Duplicate", duplicateSelected);
  const more = makeIconButton("selectMore", "Select more", () => {
    selectMore(!isSelectingMore());
    refresh();
  });
  const bar = document.createElement("div");
  bar.className = "piece-actions";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "What is selected");
  bar.append(back, turn, bank, free, copy, more, makeIconButton("delete", "Delete", deleteSelected));
  host.append(bar);

  const refresh = () => {
    const { track, selected } = getState();
    const pieces = track.pieces.filter((p) => selected.includes(p.uid));
    bar.hidden = pieces.length === 0 || !usingTouch();
    if (pieces.length === 0) return;
    back.hidden = turn.hidden = pieces.every((p) => p.host !== undefined); // a clipped border can't be turned
    const curves = pieces.filter((p) => canBank(p.defId));
    bank.hidden = curves.length === 0;
    bank.setAttribute("aria-pressed", String(curves.every((p) => p.banked)));
    const [only] = pieces;
    free.hidden = pieces.length > 1 || (!only!.host && only!.mates.every((m) => m === null));
    more.setAttribute("aria-pressed", String(isSelectingMore()));
  };
  refresh();
  subscribe(refresh);
  onTouchChange(refresh);
}
