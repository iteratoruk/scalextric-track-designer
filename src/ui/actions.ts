import { rotateSelected } from "../canvas/canvas";
import { onTouchChange, usingTouch } from "../canvas/touch";
import { canBank } from "../layout/banking";
import { detach, gesture, getState, removePiece, subscribe, toggleBank } from "../state/store";
import { makeIconButton } from "./button";

/** What can be done to the selected piece, as buttons big enough for a finger. They
 *  stand in for the keyboard, and for the small handles drawn beside the piece. */
export function mountActions(host: HTMLElement) {
  const onSelected = (change: (uid: string) => void) => () => {
    const { selectedUid } = getState();
    if (selectedUid) gesture(() => change(selectedUid));
  };
  const back = makeIconButton("turnBack", "Turn back", () => rotateSelected(-1));
  const turn = makeIconButton("turn", "Turn", () => rotateSelected(1));
  const bank = makeIconButton("bank", "Bank", onSelected(toggleBank));
  const free = makeIconButton("free", "Free from its neighbours", onSelected(detach));
  const remove = makeIconButton("delete", "Delete", onSelected(removePiece));
  const bar = document.createElement("div");
  bar.className = "piece-actions";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Selected piece");
  bar.append(back, turn, bank, free, remove);
  host.append(bar);

  const refresh = () => {
    const { track, selectedUid } = getState();
    const piece = track.pieces.find((p) => p.uid === selectedUid);
    bar.hidden = !piece || !usingTouch();
    if (!piece) return;
    back.hidden = turn.hidden = piece.host !== undefined; // a clipped border can't be turned
    bank.hidden = !canBank(piece.defId);
    bank.setAttribute("aria-pressed", String(piece.banked === true));
    free.hidden = !piece.host && piece.mates.every((m) => m === null);
  };
  refresh();
  subscribe(refresh);
  onTouchChange(refresh);
}
