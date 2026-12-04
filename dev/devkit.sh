#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
#
# Opens a GNOME Shell inside a window (the Mutter devkit), with Pisca-Pisca
# on. Isolated like test-shell.sh: your real session and settings are not
# touched, and a bug in the extension cannot take your desktop down.
#
#   dev/devkit.sh          open the window (close it, or Ctrl+C here, to quit)
#   dev/devkit.sh prefs    open Pisca-Pisca's preferences inside the window
#
# Needs: sudo apt install mutter-dev-bin
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
STATE="$ROOT/.dev/devkit"
RUN="$(runtime_dir devkit)"
mkdir -p "$STATE"

running() {
    [ -s "$STATE/bus.addr" ] &&
        gdbus call --address "$(cat "$STATE/bus.addr")" --dest org.freedesktop.DBus \
            --object-path /org/freedesktop/DBus --method org.freedesktop.DBus.GetId >/dev/null 2>&1
}

if [ "${1:-}" = prefs ]; then
    if ! running; then
        echo "a janela de teste não está aberta: rode dev/devkit.sh antes" >&2
        exit 1
    fi
    exec env DBUS_SESSION_BUS_ADDRESS="$(cat "$STATE/bus.addr")" gnome-extensions prefs "$UUID"
fi

if running; then
    echo "a janela de teste já está aberta" >&2
    exit 1
fi

prepare_env "$STATE" "pisca_pisca_devkit" "$UUID"
fresh_runtime_dir "$RUN"
mapfile -t vars < <(shell_env "$STATE" "$RUN")

# The window itself goes to your desktop: with the test session's own
# runtime folder, your display has to be named by its full path. The
# picture travels through your PipeWire, the way screen sharing does.
real_run="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
display="${WAYLAND_DISPLAY:-wayland-0}"
[[ "$display" == /* ]] || display="$real_run/$display"

# The test environment goes on the bus too (see common.sh). The bus address
# is saved so "dev/devkit.sh prefs" can reach this session.
trap 'rm -f "$STATE/bus.addr"; clean_runtime_dir "$RUN"' EXIT
env -u DISPLAY WAYLAND_DISPLAY="$display" PIPEWIRE_RUNTIME_DIR="$real_run" "${vars[@]}" dbus-run-session -- \
    bash -c 'printf "%s\n" "$DBUS_SESSION_BUS_ADDRESS" >"$0"; exec "$@"' "$STATE/bus.addr" \
    gnome-shell --devkit --wayland --no-x11 --mode=ubuntu "$@"
