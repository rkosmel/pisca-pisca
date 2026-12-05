// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Icicle lights (cascata): short strands of tiny LEDs hanging from the wire,
// in a repeating pattern of lengths, like icicles along a roof. The LEDs
// are drawn like the fairy lights'. Sizes are in pixels at size 1 and are
// multiplied by `s`.

/** Strands hang closer together than bulbs. */
export const SPACING = 0.6;
/** From the wire to the first LED of a strand. */
export const FIRST = 3.5;
/** From one LED to the next, down a strand. */
export const PITCH = 5.5;
/** How many LEDs each strand has, in turn. */
export const LENGTHS = [3, 5, 2, 4, 3, 5, 4, 2];
/** From the wire to the end of the longest strand. */
export const REACH = FIRST + PITCH * (Math.max(...LENGTHS) - 1) + 2;

/**
 * The thin wires of the strands, from the main wire to their last LED.
 *
 * @param {Cairo.Context} cr - context
 * @param {number} s - scale
 * @param {object[]} strands - {x0, y0, x1, y1} each
 */
export function drawStrands(cr, s, strands) {
    cr.setLineWidth(0.8 * s);
    cr.setSourceRGBA(0.07, 0.19, 0.09, 1);
    for (const {x0, y0, x1, y1} of strands) {
        cr.moveTo(x0, y0);
        cr.lineTo(x1, y1);
    }
    cr.stroke();
}
