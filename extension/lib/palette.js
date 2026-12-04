// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Bulb colors and small color helpers (RGB channels in 0..1).

export const PALETTES = {
    // Vermelho, verde, amarelo e azul: o pisca-pisca de sempre.
    classic: ['#ff2a22', '#1fd25a', '#ffc21a', '#2f7bff'],
    party: ['#ff2a22', '#ff8a1a', '#ffd21a', '#1fd25a', '#2f7bff', '#b24bff'],
    ice: ['#a6dbff', '#eaf7ff', '#5aa8ff', '#cbeeff'],
    // De uma cor só, como os pisca-piscas de LED vendidos assim.
    warm: ['#ffc46e'],
    gold: ['#ffb21f'],
    cool: ['#eaf4ff'],
    // Dourado e prata: só no show do Ano-Novo, fora do menu.
    'new-year': ['#ffc53a', '#fff1c9', '#e0a526', '#e6ecf5'],
};

/**
 * @param {string} hex - like '#ff2a22'
 * @returns {number[]} [r, g, b] in 0..1
 */
export function hexToRgb(hex) {
    const v = parseInt(hex.slice(1), 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/**
 * Linear mix between two colors.
 *
 * @param {number[]} a - first color
 * @param {number[]} b - second color
 * @param {number} t - 0 gives a, 1 gives b
 * @returns {number[]}
 */
export function mix(a, b, t) {
    return a.map((x, i) => x + (b[i] - x) * t);
}

/**
 * Darken (k < 1) or brighten (k > 1) a color.
 *
 * @param {number[]} c - color
 * @param {number} k - factor
 * @returns {number[]}
 */
export function shade(c, k) {
    return c.map(x => Math.min(1, x * k));
}
