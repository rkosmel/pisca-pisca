// SPDX-License-Identifier: GPL-2.0-or-later
// Test shell only: unsafe mode lets dev/test-shell.sh take screenshots and run
// JS over the shell's private D-Bus. Never install this in a real session.

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class PiscaPiscaDevTools extends Extension {
    enable() {
        global.context.unsafe_mode = true;
    }

    disable() {
        global.context.unsafe_mode = false;
    }
}
