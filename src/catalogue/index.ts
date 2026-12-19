import type { PieceDef } from "../types";
import { c8200, c8205, c8207, c8236, c8246Expand, c8246Narrow, c8505 } from "./straight";
import { c7017, c8201, c8202, c8204, c8206, c8234, c8235, c8278 } from "./curve";
import { c8210, c8295 } from "./crossover";
import { c7014Entry, c7014Exit, c7015Entry, c7015Exit, c7016 } from "./single-lane";
import { c7000, c7018, c7036, c8211, c8545 } from "./special";
import { c7007, c7008, c7009, c7010, c8203 } from "./racing-curve";
import {
  c8223, c8224, c8225, c8228, c8233LeadIn, c8233LeadOut, c8238, c8239, c8240,
  c8279, c8280, c8281, c8282,
} from "./border";

export const catalogue: PieceDef[] = [
  c8505, c8205, c8207, c8200, c8236,
  c8246Narrow, c8246Expand,
  c7018, c8545, c8211,
  c7016,
  c8202, c8278, c8201,
  c8206, c8234, c8204, c8235, c7017,
  c8203,
  c8210, c8295,
  c7036,
  c7014Entry, c7014Exit, c7015Entry, c7015Exit,
  c7007, c7008, c7009, c7010, c7000,
  c8240, c8228, c8239, c8224, c8238,
  c8279, c8280, c8225, c8281, c8282,
  c8223, c8233LeadIn, c8233LeadOut,
];

const byId = new Map(catalogue.map((p) => [p.id, p]));

export function getDef(id: string): PieceDef {
  const d = byId.get(id);
  if (!d) throw new Error(`Unknown piece def: ${id}`);
  return d;
}