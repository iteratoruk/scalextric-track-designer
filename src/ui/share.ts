import { getState } from "../state/store";
import { linkTo } from "../state/link";
import { makeButton } from "./button";
import { makeDialog } from "./dialog";

/** Some messaging apps cut links off at about this many characters. */
const LONG_LINK = 2000;

/** Show a link that holds the layout, to copy or send. */
export async function shareLink() {
  const { track } = getState();
  const { name } = track;
  const link = await linkTo(track, location.origin + location.pathname);
  const dialog = makeDialog("question", "Share a link");
  dialog.addEventListener("close", () => dialog.remove());

  const about = document.createElement("p");
  about.textContent = `Anyone with this link can open their own copy of "${name}" as it is now. Changes you make later won't be in it.`;
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "text";
  input.readOnly = true;
  input.value = link;
  input.addEventListener("focus", () => input.select());
  label.append("Link", input);

  const copy = makeButton("Copy link", async () => {
    try {
      await navigator.clipboard.writeText(link);
      said.textContent = "Copied.";
    } catch {
      input.focus();
      said.textContent = "The browser wouldn't copy it. The link is selected, so you can copy it yourself.";
    }
  });
  copy.className = "main";
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(copy);
  if ("share" in navigator)
    actions.append(
      makeButton("Send", () => navigator.share({ title: name, url: link }).catch(() => {})), // it fails if they change their mind
    );
  actions.append(makeButton("Close", () => dialog.close()));
  const said = document.createElement("p");
  said.setAttribute("role", "status");

  dialog.append(about, label);
  if (link.length > LONG_LINK) {
    const long = document.createElement("p");
    long.textContent = `It is ${link.length.toLocaleString("en-GB")} characters long, and some messaging apps cut long links short. If it won't open, send the layout file instead.`;
    dialog.append(long);
  }
  dialog.append(said, actions);
  dialog.showModal();
  copy.focus();
}
