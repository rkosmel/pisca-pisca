#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
#
# A headless GNOME Shell for automated checks: screenshots and JS eval.
# Isolated (see common.sh) and on a private D-Bus. A helper extension turns on
# "unsafe mode" there, and only there, so screenshots and eval work over D-Bus.
#
#   dev/test-shell.sh start [WxH]          start it (default 1920x1080)
#   dev/test-shell.sh shot FILE [X Y W H]  screenshot of the screen or of an area
#   dev/test-shell.sh eval 'JS'            run JS inside the shell
#   dev/test-shell.sh set KEY VALUE        change a Pisca-Pisca setting there
#   dev/test-shell.sh prefs                open the preferences window there
#   dev/test-shell.sh info                 extension state and errors
#   dev/test-shell.sh log                  the shell's log
#   dev/test-shell.sh stop                 stop everything
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/common.sh"
STATE="$ROOT/.dev/test"
DB="pisca_pisca_test"
RUN="$(runtime_dir test)"
mkdir -p "$STATE"

addr() { head -1 "$STATE/bus.addr"; }

ev() {
    gdbus call --address "$(addr)" --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Eval "$1"
}

# Through the test shell's own bus, so it hears about the change.
set_key() {
    DBUS_SESSION_BUS_ADDRESS="$(addr)" DCONF_PROFILE="$STATE/dconf-profile" timeout 10 \
        gsettings --schemadir "$ROOT/extension/schemas" set org.gnome.shell.extensions.pisca-pisca "$1" "$2"
}

start() {
    local size="${1:-1920x1080}"
    stop
    prepare_env "$STATE" "$DB" "$UUID" "$DEVTOOLS"
    fresh_runtime_dir "$RUN"
    : > "$STATE/shell.log"

    # Nothing from your real display or session: the bus and the shell only
    # see the test environment.
    local -a vars
    mapfile -t vars < <(shell_env "$STATE" "$RUN")
    local -a test_env=(env -u WAYLAND_DISPLAY -u DISPLAY -u XDG_SESSION_ID -u XDG_SEAT -u XDG_VTNR "${vars[@]}")
    "${test_env[@]}" dbus-daemon --session --fork --print-address=3 --print-pid=4 \
        3>"$STATE/bus.addr" 4>"$STATE/bus.pid" 2>>"$STATE/shell.log"
    "${test_env[@]}" DBUS_SESSION_BUS_ADDRESS="$(addr)" \
        setsid gnome-shell --headless --wayland --no-x11 --virtual-monitor "$size" --mode=ubuntu \
        >>"$STATE/shell.log" 2>&1 </dev/null &
    echo $! > "$STATE/shell.pid"

    local _
    for _ in $(seq 1 120); do
        if [[ "$(ev 'Main.layoutManager._startingUp === false' 2>/dev/null)" == "(true, 'true')" ]]; then
            echo "pronto: $(ev 'global.stage.width + "x" + global.stage.height')"
            return 0
        fi
        if ! kill -0 "$(cat "$STATE/shell.pid")" 2>/dev/null; then
            echo "o shell de teste fechou; fim do log:" >&2
            tail -40 "$STATE/shell.log" >&2
            return 1
        fi
        sleep 0.5
    done
    echo "o shell de teste não respondeu em 60 s; fim do log:" >&2
    tail -40 "$STATE/shell.log" >&2
    return 1
}

shot() {
    local file
    file="$(realpath -m "$1")"
    shift
    if [ $# -eq 4 ]; then
        gdbus call --address "$(addr)" --dest org.gnome.Shell.Screenshot --object-path /org/gnome/Shell/Screenshot \
            --method org.gnome.Shell.Screenshot.ScreenshotArea "$1" "$2" "$3" "$4" false "$file"
    else
        gdbus call --address "$(addr)" --dest org.gnome.Shell.Screenshot --object-path /org/gnome/Shell/Screenshot \
            --method org.gnome.Shell.Screenshot.Screenshot false false "$file"
    fi
}

info() {
    ev "(() => { const e = Main.extensionManager.lookup('$UUID'); return e ? {state: e.state, error: String(e.error ?? '')} : 'não encontrada'; })()"
}

stop() {
    if [ -f "$STATE/shell.pid" ]; then
        local pid
        pid="$(cat "$STATE/shell.pid")"
        kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    fi
    if [ -f "$STATE/bus.pid" ]; then
        kill "$(cat "$STATE/bus.pid")" 2>/dev/null || true
        # What the bus started leaves when the bus goes away.
        sleep 1
    fi
    rm -f "$STATE/shell.pid" "$STATE/bus.pid" "$STATE/bus.addr"
    clean_runtime_dir "$RUN"
}

cmd="${1:-}"
shift || true
case "$cmd" in
start) start "$@" ;;
shot) shot "$@" ;;
eval) ev "$1" ;;
set) set_key "$1" "$2" ;;
prefs) DBUS_SESSION_BUS_ADDRESS="$(addr)" gnome-extensions prefs "$UUID" ;;
info) info ;;
log) cat "$STATE/shell.log" ;;
stop) stop ;;
*)
    sed -n '4,15p' "${BASH_SOURCE[0]}"
    exit 2
    ;;
esac
