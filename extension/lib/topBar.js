// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// The string of lights hanging under the top bar.

import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as Bulb from './bulb.js';
import {Garland, hangWire, reachOf, seededRandom} from './garland.js';
import {PALETTES} from './palette.js';

const SPAN = 150; // average distance between two hooks
const SAG = 7; // how much the wire droops between hooks
const SPACING = 27; // distance between bulbs along the wire
const HOOK_INSET = 5.5; // hooks sit this far above the bar's bottom edge
const SEED = 2512;

export class TopBarLights {
    /**
     * @param {object} animator - the shared Animator
     * @param {function(): object} getStyle - current {model, palette, bulbSize, spacing, curvature}
     */
    constructor(animator, getStyle) {
        this._animator = animator;
        this._getStyle = getStyle;
        this._garland = null;
        this._geometry = '';
        this._idleId = 0;

        // Click-through (not reactive) and hidden when a window is fullscreen.
        this._container = new St.Widget({name: 'piscaPiscaTopBar', reactive: false});
        Main.layoutManager.addChrome(this._container, {trackFullscreen: true});
        // When the shell shuts down it destroys its whole UI, ours included,
        // without disabling extensions first: forget what is gone.
        this._container.connect('destroy', () => (this._container = null));
        // Right above the bar and below everything else, so the bar's menus,
        // notifications and dialogs still open over the lights.
        Main.layoutManager.uiGroup.set_child_above_sibling(this._container, Main.layoutManager.panelBox);

        Main.layoutManager.panelBox.connectObject('notify::allocation', () => this._queueRebuild(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._queueRebuild(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor', () => this.rebuild(), this);

        this.rebuild();
    }

    destroy() {
        if (this._idleId) {
            GLib.source_remove(this._idleId);
            this._idleId = 0;
        }
        Main.layoutManager.panelBox.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        St.ThemeContext.get_for_stage(global.stage).disconnectObject(this);
        this._destroyGarland();
        this._container?.destroy();
        this._container = null;
    }

    rebuild() {
        this._destroyGarland();
        if (!this._container)
            return;

        const panel = Main.layoutManager.panelBox;
        const {x, y, width, height} = panel;
        this._geometry = `${x},${y},${width},${height}`;
        if (width <= 0 || height <= 0)
            return;

        const {model, palette, bulbSize, spacing, curvature} = this._getStyle();
        const s = St.ThemeContext.get_for_stage(global.stage).scale_factor * bulbSize;
        const random = seededRandom(SEED);

        // Hooks along the bottom edge of the bar, the wire drooping between them.
        const sag = SAG * curvature * s;
        const pad = Math.ceil(Bulb.HALO_R * 1.25 * s);
        const hookY = height - HOOK_INSET * s;
        const top = Math.floor(hookY - pad);
        const bottom = Math.ceil(hookY + sag * 1.25 + reachOf(model) * s + pad);
        const segments = hangWire({
            from: {x: -10 * s, y: hookY - top},
            to: {x: width + 10 * s, y: hookY - top},
            span: SPAN * s,
            sag,
            towards: {x: 0, y: 1},
            random,
        });

        this._container.set_position(x, y + top);
        this._container.set_size(width, bottom - top);
        this._garland = new Garland({
            width,
            height: bottom - top,
            segments,
            scale: s,
            spacing: SPACING * spacing * s,
            offset: 14 * s,
            colors: PALETTES[palette] ?? PALETTES.classic,
            outward: {x: 0, y: 1},
            random,
            model,
        });
        this._container.add_child(this._garland.actor);
        this._animator.add(this._garland);
    }

    _destroyGarland() {
        if (!this._garland)
            return;
        this._animator.remove(this._garland);
        this._garland.destroy();
        this._garland = null;
    }

    _queueRebuild() {
        if (this._idleId)
            return;
        this._idleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._idleId = 0;
            const {x, y, width, height} = Main.layoutManager.panelBox;
            if (`${x},${y},${width},${height}` !== this._geometry)
                this.rebuild();
            return GLib.SOURCE_REMOVE;
        });
    }
}
