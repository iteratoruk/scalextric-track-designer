import { catalogue, getDef } from "../catalogue";
import { packs, type Pack } from "../catalogue/packs";
import { describePiece, usedCounts } from "../palette/pieces";
import type { Owned } from "../state/box";
import type { Placed } from "../types";

// What has to be bought to build a layout, beyond the track already owned.

type Amount = { id: string; count: number };
export type ShoppingList = {
  packs: { pack: Pack; count: number; needed: Amount[]; spare: Amount[] }[];
  /** Pieces that no pack we know of holds, so have to be found second-hand. */
  secondHand: Amount[];
  /** How many curves are banked. Their supports aren't counted as pieces. */
  banked: number;
};

export function shoppingList(pieces: Placed[], owned: Owned): ShoppingList {
  const short = new Map([...usedCounts(pieces)].map(([id, used]) => [id, Math.max(0, used - (owned.get(id) ?? 0))]));
  const list: ShoppingList = { packs: [], secondHand: [], banked: pieces.filter((p) => p.banked).length };
  for (const pack of packs) {
    const holds = Object.entries(pack.holds);
    const count = Math.max(
      ...holds.map(([id, n]) => (pack.boughtFor && !pack.boughtFor.includes(id) ? 0 : Math.ceil((short.get(id) ?? 0) / n))),
    );
    if (count === 0) continue;
    const needed: Amount[] = [];
    const spare: Amount[] = [];
    for (const [id, n] of holds) {
      const use = Math.min(count * n, short.get(id) ?? 0);
      if (use > 0) needed.push({ id, count: use });
      if (use < count * n) spare.push({ id, count: count * n - use });
      short.set(id, (short.get(id) ?? 0) - use);
    }
    list.packs.push({ pack, count, needed, spare });
  }
  list.secondHand = catalogue.flatMap(({ id }) => (short.get(id) ? [{ id, count: short.get(id)! }] : []));
  return list;
}

export const isEmpty = (list: ShoppingList) => list.packs.length === 0 && list.secondHand.length === 0;

/** One thing to buy, in words, for the screen and for paper. */
export type ShoppingLine = { count: number; code: string; title: string; detail: string };

export function shoppingLines({ packs, secondHand, banked }: ShoppingList): { buy: ShoppingLine[]; find: ShoppingLine[]; note: string } {
  const named = ({ id, count }: Amount) => `${count} ${describePiece(getDef(id)).title}`;
  return {
    buy: packs.map(({ pack, count, needed, spare }) => {
      const ids = Object.keys(pack.holds);
      const one = ids.length === 1;
      const size = one ? pack.holds[ids[0]!]! : 0;
      const words = one
        ? [pack.size ?? (size === 1 ? "single" : `pack of ${size}`), `${needed[0]!.count} needed`, ...(spare[0] ? [`${spare[0].count} spare`] : [])]
        : [`for ${needed.map(named).join(", ")}`, ...(spare.length ? [`leaves ${spare.map(named).join(", ")} spare`] : [])];
      return { count, code: pack.code, title: pack.title ?? describePiece(getDef(ids[0]!)).title, detail: words.join(", ") };
    }),
    find: secondHand.map(({ id, count }) => {
      const def = getDef(id);
      const { code, title } = describePiece(def);
      return { count, code, title, detail: def.discontinued ? "no longer sold" : "not in any pack we know of" };
    }),
    note: banked
      ? `${banked} curve${banked === 1 ? " is" : "s are"} banked. The supports for ${banked === 1 ? "it" : "them"} come with the C8296 (R2) and C8297 (R3) packs.`
      : "",
  };
}
