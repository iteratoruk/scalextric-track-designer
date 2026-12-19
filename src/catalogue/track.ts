/** Sport track width in mm. The bends nest concentrically (each radius's outer
 *  edge is the next radius's inner edge: 214 / 370 / 526 / 682 mm), so this is
 *  also the radial pitch between R1–R4. Source: the official Scalextric Track
 *  Designer models and the Scalextric track-sections sheet. */
export const TRACK_WIDTH = 156;

/** How far each slot runs from the centre line of ordinary track, in mm.
 *  Measured, like the hairpin's below, from the official Track Designer models. */
export const SLOT_OFFSET = 39;

/** In the C8201 hairpin both slots run towards the outside of the bend. The
 *  outer one stays at SLOT_OFFSET; the inner one is only this far inside the
 *  centre line. The C8246 chicanes bring it across and back. */
export const HAIRPIN_INNER_SLOT = 7.5;
