import "./drawing.css";
import { mountCanvas } from "./canvas/canvas";
import { mountPalette } from "./palette/palette";
import { mountStatusbar } from "./ui/statusbar";
import { mountToolbar } from "./ui/toolbar";
import { mountTools } from "./ui/tools";

const at = (id: string) => document.getElementById(id)!;

mountCanvas(at("canvas-host"));
mountPalette(at("palette"));
mountToolbar(at("toolbar"));
mountTools(at("tools"));
mountStatusbar(at("statusbar"));
