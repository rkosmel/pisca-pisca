// SPDX-License-Identifier: GPL-2.0-or-later
// Generated with AI for personal use.
// Do NOT upload to extensions.gnome.org (EGO) unless you understand JavaScript
// and can maintain this code.
//
// Strings of lights on the dock (Ubuntu Dock or Dash to Dock), one per dock,
// hung one of two ways:
//
// - wrapped: round and round the dock like a spiral. The wire crosses in
//   front of the dock in the gaps between the icons, where the bulbs hang,
//   and goes back behind the dock, seen through its background;
// - edge: hanging along the dock's outer edge.
//
// The dock is found by the name of its actor and followed: it can be
// recreated at any time (settings, monitors, the lock screen), slide in and
// out, and gain or lose icons. Moving along costs nothing; a new shape is
// drawn once the dock stops changing, not on every frame of its animations.

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as Bulb from './bulb.js';
import {Garland, hangWire, reachOf, sagSegment, seededRandom} from './garland.js';
import * as Meteor from './meteor.js';
import {PALETTES} from './palette.js';

const DOCK_NAME = 'dashtodockContainer';
const SEED = 1225;
const SETTLE_MS = 300; // a new shape waits until the dock stops changing
const SPACING = 27; // distance between bulbs along the wire

// Along the edge.
const SPAN = 140; // average distance between two hooks
const SAG = 5; // how much the wire bows out between hooks
const HOOK_INSET = 4; // hooks sit this far inside the dock's outer edge
const END_GAP = 18; // the string starts and ends this far inside the dock's ends
const DROOP = 0.45; // on a dock at a side, bulbs lean towards the floor

// Wrapped around.
const WRAP_OUT = 3; // the wire goes this far round the dock's sides
const WRAP_TILT = 5; // each crossing runs a little downhill, like a spiral
const WRAP_SAG = 2.5; // and sags a little in the middle
const WRAP_BULGE = 9; // round the outer side, the wire bows out where it shows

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

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Where the wire crosses in front of the dock: in the gap between two
 * icons, and about an icon apart where there are none (like the stretch
 * before the button that shows all the apps).
 *
 * @param {object} dash - the dock's dash
 * @param {object} origin - top left corner of the dock's background, on the stage
 * @param {boolean} vertical - whether the dock stands at a side of the screen
 * @param {number} length - the dock's length
 * @param {number} margin - keep this far inside the dock's ends
 * @returns {number[]} distances along the dock
 */
function crossings(dash, origin, vertical, length, margin) {
    const items = [...dash?._box?.get_children() ?? [], dash?._showAppsIcon]
        .filter(item => item?.mapped && !item.has_style_class_name?.('dash-separator'))
        .map(item => {
            const {origin: o, size} = item.get_transformed_extents();
            const start = vertical ? o.y - origin.y : o.x - origin.x;
            return [start, start + (vertical ? size.height : size.width)];
        })
        .filter(([a, b]) => b - a >= 4 && b > 0 && a < length)
        .sort((p, q) => p[0] - q[0]);

    const pitch = items.length ? median(items.map(([a, b]) => b - a)) : 64;
    const raw = [];
    if (items.length === 0) {
        for (let at = margin; at <= length - margin; at += pitch)
            raw.push(at);
    } else {
        raw.push(items[0][0]);
        items.forEach(([, end], i) => {
            const next = items[i + 1]?.[0];
            if (next === undefined) {
                raw.push(end);
            } else if (next - end < pitch / 2) {
                raw.push((end + next) / 2);
            } else {
                const n = Math.max(1, Math.round((next - end) / pitch));
                for (let k = 0; k <= n; k++)
                    raw.push(end + (next - end) * k / n);
            }
        });
    }

    const result = [];
    for (let at of raw) {
        at = Math.min(Math.max(at, margin), length - margin);
        if (result.length === 0 || at - result[result.length - 1] > pitch * 0.35)
            result.push(at);
    }
    return result;
}

/** The lights on one dock. */
class DockStrand {
    constructor(dock, animator, getStyle) {
        this._dock = dock;
        this._animator = animator;
        this._getStyle = getStyle;
        this._garland = null;
        this._backWire = null;
        this._shape = '';
        this._settled = false;
        this._laterId = 0;
        this._settleId = 0;

        // Click-through and hidden when a window is fullscreen. GNOME shows
        // and hides the containers for fullscreen; the lights inside hide on
        // their own when the dock slides away. The front goes right above
        // the dock, the back (the wrapped wire behind it) right below.
        const chrome = {trackFullscreen: true};
        this._container = new St.Widget({name: 'piscaPiscaDock', reactive: false});
        this._content = new St.Widget({reactive: false});
        this._container.add_child(this._content);
        this._back = new St.Widget({name: 'piscaPiscaDockBack', reactive: false});
        this._backContent = new St.Widget({reactive: false});
        this._back.add_child(this._backContent);
        Main.layoutManager.addChrome(this._container, chrome);
        Main.layoutManager.addChrome(this._back, chrome);
        // When the shell shuts down it destroys its whole UI, ours included,
        // without disabling extensions first: forget what is gone.
        this._container.connect('destroy', () => (this._container = null));
        this._back.connect('destroy', () => (this._back = null));

        // The dock slides its box in and out; the dark background inside the
        // box is what you see as the dock. The icons tell where the gaps are.
        this._box = dock.get_child?.()?.get_child?.() ?? dock;
        this._background = dock.dash?._background ?? this._box;
        this._followed = new Map();
        this._follow(dock, ['notify::allocation', 'notify::mapped']);
        this._follow(this._box, ['notify::allocation']);
        this._follow(this._background, ['notify::allocation']);
        const icons = dock.dash?._box;
        if (icons) {
            this._follow(icons, ['notify::allocation', 'child-removed', ['child-added', (_box, item) => {
                this._follow(item, ['notify::allocation']);
                this.queueSync();
            }]]);
            icons.get_children().forEach(item => this._follow(item, ['notify::allocation']));
        }
        if (dock.dash?._showAppsIcon)
            this._follow(dock.dash._showAppsIcon, ['notify::allocation', 'notify::mapped']);
        // Scrolling a long dock moves the icons. The adjustments go away with
        // the dash, without a signal of their own: let go of them as soon as
        // the dash starts going (its children go after its 'destroy').
        const scroll = dock.dash?._scrollView;
        this._adjustments = [scroll?.vadjustment, scroll?.hadjustment].filter(Boolean);
        this._adjustments.forEach(adj => adj.connectObject('notify::value', () => this.queueSync(), this));
        if (dock.dash)
            this._follow(dock.dash, [], () => this._dropAdjustments());
        this.queueSync();
    }

    /** A setting changed: redraw now. */
    rebuild() {
        this._shape = '';
        this._settled = true;
        this.queueSync();
    }

    destroy() {
        if (this._laterId)
            global.compositor.get_laters().remove(this._laterId);
        if (this._settleId)
            GLib.source_remove(this._settleId);
        this._laterId = this._settleId = 0;
        for (const [actor, ids] of this._followed)
            ids.forEach(id => actor.disconnect(id));
        this._followed.clear();
        this._dropAdjustments();
        this._destroyGarlands();
        this._container?.destroy();
        this._back?.destroy();
        this._container = this._back = null;
    }

    /**
     * Plain handlers, dropped as soon as the actor goes: the dock's own
     * 'destroy' handler takes its dash (and the background) down before
     * anyone else hears that the dock is going.
     *
     * @param {object} actor - what to follow
     * @param {Array} signals - signal names (they queue a sync), or [name, handler]
     * @param {function(): void} [onGone] - called when the actor is destroyed
     */
    _follow(actor, signals, onGone) {
        if (this._followed.has(actor))
            return;
        const ids = signals.map(signal => typeof signal === 'string'
            ? actor.connect(signal, () => this.queueSync())
            : actor.connect(...signal));
        ids.push(actor.connect('destroy', () => {
            this._followed.delete(actor);
            onGone?.();
        }));
        this._followed.set(actor, ids);
    }

    _dropAdjustments() {
        this._adjustments.forEach(adj => adj.disconnectObject(this));
        this._adjustments = [];
    }

    queueSync() {
        if (this._laterId || !this._container || !this._back)
            return;
        this._laterId = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._laterId = 0;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _show(shown) {
        this._content.visible = shown;
        this._backContent.visible = shown;
    }

    _sync() {
        const dock = this._dock;
        if (!this._container || !this._back)
            return;
        if (!this._followed.has(dock) || !this._followed.has(this._background))
            return;
        const monitor = Main.layoutManager.monitors[dock.monitorIndex] ?? Main.layoutManager.primaryMonitor;
        const {origin, size} = this._background.get_transformed_extents();
        // Before its first allocation the dock has no size yet (NaN).
        const sized = size.width >= 1 && size.height >= 1 &&
            Number.isFinite(origin.x) && Number.isFinite(origin.y);
        if (!dock.mapped || !monitor || !sized) {
            this._show(false);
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
            this._show(false);
            return;
        }
        this._show(true);

        const g = this._geometry(side, size.width, size.height);
        const length = vertical ? size.height : size.width;
        const anchors = g.wrapped
            ? crossings(dock.dash, origin, vertical, length, Bulb.BULB_LENGTH * g.s * 0.5)
            : [];
        const shape = [side, Math.round(size.width), Math.round(size.height), g.wrapped,
            ...anchors.map(Math.round)].join(',');
        if (shape !== this._shape) {
            if (this._garland && !this._settled) {
                this._settleLater();
            } else {
                this._shape = shape;
                this._settled = false;
                this._build(g, anchors);
            }
        }

        const {x, y} = g.wrapped
            ? {x: origin.x - g.pad, y: origin.y - g.pad}
            : this._place(side, origin, size, g);
        this._container.set_position(Math.round(x), Math.round(y));
        this._back.set_position(Math.round(x), Math.round(y));

        // Right above the dock (its menus and previews still open over the
        // lights), and the back of the wire right below it.
        const ui = Main.layoutManager.uiGroup;
        if (dock.get_parent() === ui) {
            if (this._container.get_previous_sibling() !== dock)
                ui.set_child_above_sibling(this._container, dock);
            if (this._back.get_next_sibling() !== dock)
                ui.set_child_below_sibling(this._back, dock);
        }
    }

    _settleLater() {
        if (this._settleId)
            GLib.source_remove(this._settleId);
        this._settleId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
            this._settleId = 0;
            this._settled = true;
            this.queueSync();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Sizes, style and where the wire runs, for a dock this big. */
    _geometry(side, width, height) {
        const {model, palette, bulbSize, spacing, curvature, dockStyle} = this._getStyle();
        const s = St.ThemeContext.get_for_stage(global.stage).scale_factor * bulbSize;
        const {out, vertical} = SIDES[side];
        const wrapped = dockStyle !== 'edge';
        // Round a wrapped dock, the tubes of a meteor shower hang (or stand)
        // just off its outer side: they need room all around.
        const room = wrapped && model === 'meteor' ? Meteor.REACH + Meteor.GLOW : 0;
        const pad = Math.ceil(Math.max(Bulb.HALO_R * 1.25, room) * s);
        const g = {
            s, pad, model, palette, spacing, curvature, out, vertical, width, height, wrapped,
            colors: PALETTES[palette] ?? PALETTES.classic,
        };
        if (g.wrapped)
            return g;

        const sag = SAG * curvature * s;
        // Tubes stand up on a dock at the bottom, but hang beside one at a side.
        const reach = vertical && model === 'meteor' ? Bulb.BULB_LENGTH : reachOf(model);
        const depth = Math.ceil(pad + sag * 1.25 + reach * s + pad);
        const along = (vertical ? height : width) + 2 * pad;
        // The hook line: `pad` in from the side the lights hang away from.
        const hook = out.x + out.y > 0 ? pad : depth - pad;
        const gap = END_GAP * s;
        return {
            ...g, sag, hook,
            boxWidth: vertical ? depth : along,
            boxHeight: vertical ? along : depth,
            from: vertical ? {x: hook, y: pad + gap} : {x: pad + gap, y: hook},
            to: vertical ? {x: hook, y: along - pad - gap} : {x: along - pad - gap, y: hook},
        };
    }

    _place(side, origin, size, g) {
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

    _build(g, anchors) {
        this._destroyGarlands();
        const random = seededRandom(SEED + this._dock.monitorIndex);
        if (g.wrapped)
            this._buildWrapped(g, anchors, random);
        else
            this._buildEdge(g, random);
    }

    _buildEdge(g, random) {
        // A dock with almost nothing in it has no room for a string.
        const length = g.vertical ? g.to.y - g.from.y : g.to.x - g.from.x;
        if (length < SPACING * g.s)
            return;
        const segments = hangWire({
            from: g.from,
            to: g.to,
            span: SPAN * g.s,
            sag: g.sag,
            towards: g.out,
            random,
        });
        this._setSize(g.boxWidth, g.boxHeight);
        this._garland = new Garland({
            width: g.boxWidth,
            height: g.boxHeight,
            segments,
            scale: g.s,
            spacing: SPACING * g.spacing * g.s,
            offset: 10 * g.s,
            colors: g.colors,
            outward: g.out,
            droop: g.vertical ? DROOP : 0,
            random,
            model: g.model,
        });
        this._content.add_child(this._garland.actor);
        this._animator.add(this._garland);
    }

    /**
     * Round and round: each crossing goes in front of the dock from the
     * screen's edge to the dock's outer side, a little downhill. There the
     * wire bows round the outer side, where it shows, and goes back behind
     * the dock to the screen's edge, at the next gap. The tubes of a meteor
     * shower can't hang in the gaps: one hangs off the outer side at the end
     * of each crossing.
     */
    _buildWrapped(g, anchors, random) {
        if (anchors.length === 0)
            return;
        const {s, pad, vertical, out} = g;
        const width = Math.ceil(g.width + 2 * pad);
        const height = Math.ceil(g.height + 2 * pad);
        const round = WRAP_OUT * s;
        const tilt = WRAP_TILT * s;
        const sag = WRAP_SAG * g.curvature * s;
        const bulge = WRAP_BULGE * s;
        // The wire runs a little before the middle of each gap, so the
        // bulbs hanging from it fill the gap between the two icons.
        const lead = Bulb.BULB_LENGTH * s * 0.5;
        const along = vertical ? {x: 0, y: 1} : {x: 1, y: 0};
        // Across the dock: from the screen's edge (near) to the outer side (far).
        const low = -round;
        const high = (vertical ? g.width : g.height) + round;
        const outward = out.x + out.y > 0;
        const [nearSide, farSide] = outward ? [low, high] : [high, low];
        const point = (across, at) => vertical
            ? {x: pad + across, y: pad + at}
            : {x: pad + at, y: pad + across};

        const front = [];
        const back = [];
        let prev = null;
        for (const anchor of anchors) {
            const at = anchor - lead;
            const near = point(nearSide, at - tilt / 2);
            const far = point(farSide, at + tilt / 2);
            front.push([sagSegment(near, far, sag, along)]);
            if (prev) {
                const d = at - prev.at;
                const c1 = {
                    x: prev.far.x + out.x * bulge + along.x * d * 0.35,
                    y: prev.far.y + out.y * bulge + along.y * d * 0.35,
                };
                const c2 = {x: near.x - along.x * d * 0.2, y: near.y - along.y * d * 0.2};
                back.push([[prev.far, c1, c2, near]]);
            }
            prev = {far, at};
        }

        this._setSize(width, height);
        this._garland = new Garland({
            width,
            height,
            runs: front,
            scale: s,
            spacing: SPACING * g.spacing * s,
            centered: true,
            ends: g.model === 'meteor',
            // Icicles in the gaps only reach as far as the bulbs would.
            room: Bulb.BULB_LENGTH * s,
            colors: g.colors,
            outward: g.model === 'meteor' ? out : along,
            droop: vertical ? 0 : DROOP,
            random,
            model: g.model,
        });
        this._content.add_child(this._garland.actor);
        this._animator.add(this._garland);

        if (back.length > 0) {
            this._backWire = new Garland({
                width,
                height,
                runs: back,
                scale: s,
                spacing: Infinity,
                colors: g.colors,
                outward: along,
                random,
                model: g.model,
            });
            this._backContent.add_child(this._backWire.actor);
        }
    }

    _setSize(width, height) {
        for (const actor of [this._container, this._content, this._back, this._backContent])
            actor.set_size(width, height);
    }

    _destroyGarlands() {
        if (this._garland) {
            this._animator.remove(this._garland);
            this._garland.destroy();
            this._garland = null;
        }
        this._backWire?.destroy();
        this._backWire = null;
    }
}

export class DockLights {
    /**
     * @param {object} animator - the shared Animator
     * @param {function(): object} getStyle - current {model, palette, bulbSize, spacing, curvature, dockStyle}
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
