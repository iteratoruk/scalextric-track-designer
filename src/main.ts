import "@fontsource/barlow-condensed/latin-400.css";
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "./drawing.css";
import "./print.css";
import { mountCanvas } from "./canvas/canvas";
import { watchForTouch } from "./canvas/touch";
import { mountActions } from "./ui/actions";
import { mountPalette } from "./palette/palette";
import { acceptDroppedFiles, recoverUnsavedWork, warnBeforeLeaving } from "./ui/layouts";
import { mountPrinting } from "./ui/print";
import { mountStatusbar } from "./ui/statusbar";
import { mountToolbar } from "./ui/toolbar";
import { mountTools } from "./ui/tools";

const at = (id: string) => document.getElementById(id)!;

watchForTouch();
mountCanvas(at("canvas-host"));
mountActions(at("canvas-host"));
mountPalette(at("palette"));
mountToolbar(at("toolbar"));
mountTools(at("tools"));
mountStatusbar(at("statusbar"));
acceptDroppedFiles();
warnBeforeLeaving();
void recoverUnsavedWork();
mountPrinting();
