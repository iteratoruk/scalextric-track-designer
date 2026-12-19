/** A pack as sold new, and how many of each piece it holds, by def id. */
export type Pack = {
  code: string;
  /** What it is called, if it isn't just the one kind of piece. */
  title?: string;
  holds: Record<string, number>;
  /** How to describe how much is in it, if a count of our pieces would mislead. */
  size?: string;
  /** The pieces to buy it for, if not all it holds: some have others thrown in. */
  boughtFor?: string[];
};

const of = (code: string, id: string, count: number): Pack => ({ code, holds: { [id]: count } });

// Contents are from the product pages at uk.scalextric.com, read in December 2026. A
// pack with extras comes first, so that they count towards the rest of a layout.
export const packs: Pack[] = [
  {
    code: "C8194",
    title: "Jump and Side Swipe Pack",
    holds: { "c8211-leap-ramp": 1, "c8205-straight": 2, "c8246-sideswipe-narrowing": 1, "c8246-sideswipe-expanding": 1 },
    boughtFor: ["c8211-leap-ramp"], // not sold by itself
  },
  of("C8205", "c8205-straight", 2),
  of("C8207", "c8222-half-straight", 2),
  of("C8200", "c8200-quarter-straight", 2),
  of("C8236", "c8236-short-straight", 2),
  { code: "C8246", title: "Side Swipe Straights", holds: { "c8246-sideswipe-narrowing": 1, "c8246-sideswipe-expanding": 1 } }, // one of each hand, the owner confirms
  of("C7018", "c7018-start-grid", 2),
  of("C8545", "c8545-powerbase", 1),
  of("C8202", "c8202-r1-curve", 2),
  of("C8278", "c8278-r1-half-curve", 2),
  of("C8201", "c8201-r1-hairpin", 2),
  of("C8206", "c8206-r2-curve", 2),
  of("C8234", "c8234-r2-half-curve", 2),
  of("C8204", "c8204-r3-curve", 2),
  of("C8235", "c8235-r4-curve", 2),
  of("C8193", "c8193-racing-curve", 2),
  of("C8210", "c8210-straight-crossover", 1),
  of("C8295", "c8295-elevated-crossover", 1),
  of("C7016", "c7016-single-lane-half-straight", 4),
  of("C7017", "c7017-r3-single-lane", 4),
  { code: "C7014", title: "Pit Lane (left)", holds: { "c7014-pit-entry-left": 1, "c7014-pit-exit-left": 1 } },
  { code: "C7015", title: "Pit Lane (right)", holds: { "c7015-pit-entry-right": 1, "c7015-pit-exit-right": 1 } },
  of("C7036", "c7036-straight-lane-change", 1),
  of("C8240", "c8240-r1-outer-border", 4),
  of("C8228", "c8228-r2-outer-border", 4),
  of("C8239", "c8239-r2-outer-border-half", 4),
  of("C8224", "c8224-r3-outer-border", 4),
  of("C8238", "c8238-r4-outer-border", 4),
  { ...of("C8279", "c8279-r1-inner-border", 8), size: "pack of 2 half-discs, each 4 sections" }, // ours are 45°
  of("C8280", "c8280-r2-inner-border", 4),
  of("C8225", "c8225-r2-inner-border", 4),
  of("C8281", "c8281-r3-inner-border", 4),
  of("C8282", "c8282-r4-inner-border", 4),
  of("C8223", "c8223-half-straight-border", 4),
  { code: "C8233", title: "Lead-In / Lead-Out Borders", holds: { "c8233-lead-in-border": 1, "c8233-lead-out-border": 1 } },
];
