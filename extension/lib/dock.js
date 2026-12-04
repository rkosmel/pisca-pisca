// SPDX-License-Identifier: GPL-2.0-or-later
// Strings of lights along the dock (Ubuntu Dock or Dash to Dock), one per
// dock. The dock is found by the name of its actor and followed: it can be
// recreated at any time (settings, monitors, the lock screen), and it can
// slide in and out.

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as Bulb from './bulb.js';
import {Garland, hangWire, seededRandom} from './garland.js';
import {PALETTES} from './palette.js';

const DOCK_NAME = 'dashtodockContainer';
const SPAN = 140; // average distance between two hooks
const SAG = 5; // how much the wire bows out between hooks
const SPACING = 27; // distance between bulbs along the wire
const HOOK_INSET = 4; // hooks sit this far inside the dock's outer edge
const END_GAP = 18; // the string starts and ends this far inside the dock's ends
const DROOP = 0.45; // on a dock at a side, bulbs lean towards the floor
const SEED = 1225;

// Which way is "out of the dock", for each place the dock can be.
const SIDES = {
    left: {out: {x: 1, y: 0}, vertical: true},
    right: {out: {x: -1, y: 0}, vertical: true},
    top: {out: {x: 0, y: 1}, vertical: false},
    bottom: {out: {x: 0, y: -1}, vertical: false},
};

function sideOf(dock) {
    return Object.keys(SIDES).find(side => dock.has_style_class_name(side)) ?? 'left';
}

/** The lights along one dock. */
class DockStrand {
    constructor(dock, animator, getStyle) {
        this._dock = dock;
        this._animator = animator;
        this._getStyle = getStyle;
        this._garland = null;
        this._shape = '';
        this._laterId = 0;

        // Click-through (not reactive) and hidden when a window is fullscreen.
        // GNOME shows and hides the container for fullscreen; the lights
        // inside hide on their own when the dock slides away.
        this._container = new St.Widget({name: 'piscaPiscaDock', reactive: false});
        Main.layoutManager.addChrome(this._container, {trackFullscreen: true});
        this._content = new St.Widget({reactive: false});
        this._container.add_child(this._content);

        // The dock slides its box in and out; the dark background inside the
        // box is what you see as the dock.
        this._box = dock.get_child?.()?.get_child?.() ?? dock;
        this._background = dock.dash?._background ?? this._box;
        this._followed = new Map();
        this._follow(dock, ['notify::allocation', 'notify::mapped']);
        this._follow(this._box, ['notify::allocation']);
        this._follow(this._background, ['notify::allocation']);
        this.queueSync();
    }

    rebuild() {
        this._shape = '';
        this.queueSync();
    }

    destroy() {
        if (this._laterId) {
            global.compositor.get_laters().remove(this._laterId);
            this._laterId = 0;
        }
        for (const [actor, ids] of this._followed)
            ids.forEach(id => actor.disconnect(id));
        this._followed.clear();
        this._destroyGarland();
        this._container.destroy();
        this._container = null;
    }

    /**
     * Plain handlers, dropped as soon as the actor goes: the dock's own
     * 'destroy' handler takes its dash (and the background) down before
     * anyone else hears that the dock is going.
     */
    _follow(actor, signals) {
        if (this._followed.has(actor))
            return;
        const ids = signals.map(signal => actor.connect(signal, () => this.queueSync()));
        ids.push(actor.connect('destroy', () => this._followed.delete(actor)));
        this._followed.set(actor, ids);
    }

    queueSync() {
        if (this._laterId)
            return;
        this._laterId = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._laterId = 0;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sync() {
        const dock = this._dock;
        if (!this._followed.has(dock) || !this._followed.has(this._background))
            return;
        const monitor = Main.layoutManager.monitors[dock.monitorIndex] ?? Main.layoutManager.primaryMonitor;
        const {origin, size} = this._background.get_transformed_extents();
        // Before its first allocation the dock has no size yet (NaN).
        const sized = size.width >= 1 && size.height >= 1 &&
            Number.isFinite(origin.x) && Number.isFinite(origin.y);
        if (!dock.mapped || !monitor || !sized) {
            this._content.hide();
            return;
        }

        // Only while most of the dock is on screen: with autohide it slides
        // away, and the lights go with it.
        const side = sideOf(dock);
        const {vertical} = SIDES[side];
        const onScreen = vertical
            ? Math.min(origin.x + size.width, monitor.x + monitor.width) - Math.max(origin.x, monitor.x)
            : Math.min(origin.y + size.height, monitor.y + monitor.height) - Math.max(origin.y, monitor.y);
        if (onScreen < (vertical ? size.width : size.height) * 0.6) {
            this._content.hide();
            return;
        }
        this._content.show();

        const shape = `${side},${Math.round(size.width)},${Math.round(size.height)}`;
        if (shape !== this._shape) {
            this._shape = shape;
            this._build(side, size.width, size.height);
        }
        const {x, y} = this._place(side, origin, size);
        this._container.set_position(Math.round(x), Math.round(y));

        // Right above the dock: its menus and previews still open over the lights.
        const ui = Main.layoutManager.uiGroup;
        if (dock.get_parent() === ui && this._container.get_previous_sibling() !== dock)
            ui.set_child_above_sibling(this._container, dock);
    }

    /** Size of the lights' area, and where the wire runs inside it. */
    _geometry(side, width, height) {
        const {palette, bulbSize, spacing, curvature} = this._getStyle();
        const s = St.ThemeContext.get_for_stage(global.stage).scale_factor * bulbSize;
        const {out, vertical} = SIDES[side];
        const sag = SAG * curvature * s;
        const pad = Math.ceil(Bulb.HALO_R * 1.25 * s);
        const depth = Math.ceil(pad + sag * 1.25 + Bulb.BULB_LENGTH * s + pad);
        const along = (vertical ? height : width) + 2 * pad;
        // The hook line: `pad` in from the side the lights hang away from.
        const hook = out.x + out.y > 0 ? pad : depth - pad;
        const gap = END_GAP * s;
        return {
            s, sag, pad, palette, spacing, out, vertical, hook,
            width: vertical ? depth : along,
            height: vertical ? along : depth,
            from: vertical ? {x: hook, y: pad + gap} : {x: pad + gap, y: hook},
            to: vertical ? {x: hook, y: along - pad - gap} : {x: along - pad - gap, y: hook},
        };
    }

    _place(side, origin, size) {
        const g = this._geometry(side, size.width, size.height);
        const inset = HOOK_INSET * g.s;
        switch (side) {
        case 'left':
            return {x: origin.x + size.width - inset - g.hook, y: origin.y - g.pad};
        case 'right':
            return {x: origin.x + inset - g.hook, y: origin.y - g.pad};
        case 'top':
            return {x: origin.x - g.pad, y: origin.y + size.height - inset - g.hook};
        default:
            return {x: origin.x - g.pad, y: origin.y + inset - g.hook};
        }
    }

    _build(side, width, height) {
        this._destroyGarland();
        const g = this._geometry(side, width, height);
        // A dock with almost nothing in it has no room for a string.
        const length = g.vertical ? g.to.y - g.from.y : g.to.x - g.from.x;
        if (length < SPACING * g.s)
            return;
        const random = seededRandom(SEED + this._dock.monitorIndex);
        const segments = hangWire({
            from: g.from,
            to: g.to,
            span: SPAN * g.s,
            sag: g.sag,
            towards: g.out,
            random,
        });
        this._container.set_size(g.width, g.height);
        this._content.set_size(g.width, g.height);
        this._garland = new Garland({
            width: g.width,
            height: g.height,
            segments,
            scale: g.s,
            spacing: SPACING * g.spacing * g.s,
            offset: 10 * g.s,
            colors: PALETTES[g.palette] ?? PALETTES.classic,
            outward: g.out,
            droop: g.vertical ? DROOP : 0,
            random,
        });
        this._content.add_child(this._garland.actor);
        this._animator.add(this._garland);
    }

    _destroyGarland() {
        if (!this._garland)
            return;
        this._animator.remove(this._garland);
        this._garland.destroy();
        this._garland = null;
    }
}

export class DockLights {
    /**
     * @param {object} animator - the shared Animator
     * @param {function(): object} getStyle - current {palette, bulbSize, spacing, curvature}
     */
    constructor(animator, getStyle) {
        this._animator = animator;
        this._getStyle = getStyle;
        this._strands = new Map();

        // Docks come and go: the dock extension recreates them on settings
        // changes, on monitor changes and around the lock screen, and it
        // takes a dock off the stage and puts it back when it starts. The
        // lights follow a dock until it is destroyed.
        const ui = Main.layoutManager.uiGroup;
        ui.connectObject(
            'child-added', (_ui, actor) => this._track(actor),
            'child-removed', (_ui, actor) => this._strands.get(actor)?.queueSync(),
            this);
        for (const actor of ui.get_children())
            this._track(actor);
    }

    rebuild() {
        for (const strand of this._strands.values())
            strand.rebuild();
    }

    destroy() {
        Main.layoutManager.uiGroup.disconnectObject(this);
        for (const dock of [...this._strands.keys()])
            this._untrack(dock);
    }

    _track(actor) {
        // The dock extension also puts up a stand-in with the same name for
        // a moment, to read colors from the theme, and never destroys it:
        // only a real dock has a dash.
        if (actor.name !== DOCK_NAME || !actor.dash)
            return;
        if (this._strands.has(actor)) {
            this._strands.get(actor).queueSync();
            return;
        }
        // A plain connect: connectObject() drops its handlers when the
        // emitter is destroyed, before they would see the 'destroy' signal.
        const strand = new DockStrand(actor, this._animator, this._getStyle);
        strand.destroyId = actor.connect('destroy', () => this._untrack(actor));
        this._strands.set(actor, strand);
    }

    _untrack(actor) {
        const strand = this._strands.get(actor);
        if (!strand)
            return;
        this._strands.delete(actor);
        actor.disconnect(strand.destroyId);
        strand.destroy();
    }
}
