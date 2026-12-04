# SPDX-License-Identifier: GPL-2.0-or-later
# Shared setup for the isolated GNOME Shells in dev/. Sourced, not run.
#
# Isolation, so nothing leaks into your real session:
# - its own dconf database (~/.config/dconf/<db>), through DCONF_PROFILE
#   (the name goes into a D-Bus path: letters, digits and _ only);
# - its own extensions folder (.dev/<name>/data), through XDG_DATA_HOME;
# - its own runtime folder ($XDG_RUNTIME_DIR/pisca-pisca-<name>). What lives
#   there is per user, not per session (the accessibility bus, Wayland
#   sockets, the shell's "it crashed, turn the extensions off" mark), so
#   sharing yours would step on your real session;
# - its own D-Bus (set up by the scripts that source this). The bus gets the
#   same environment as the shell, so what it starts on demand (the
#   preferences window, portals...) stays inside the test session too.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
UUID="pisca-pisca@rkosmel.github.io"
DEVTOOLS="devtools@pisca-pisca.local"

# prepare_env STATE_DIR DCONF_DB EXTENSION_UUID...
prepare_env() {
    local state="$1" db="$2"
    shift 2
    local ext="$state/data/gnome-shell/extensions"
    mkdir -p "$ext"
    ln -sfn "$ROOT/extension" "$ext/$UUID"
    ln -sfn "$ROOT/dev/$DEVTOOLS" "$ext/$DEVTOOLS"
    printf 'user-db:%s\n' "$db" > "$state/dconf-profile"
    glib-compile-schemas "$ROOT/extension/schemas"

    # Translations, compiled the way the release zip will carry them.
    local po lang
    if command -v msgfmt >/dev/null; then
        for po in "$ROOT"/po/*.po; do
            [ -e "$po" ] || continue
            lang="$(basename "$po" .po)"
            mkdir -p "$ROOT/extension/locale/$lang/LC_MESSAGES"
            msgfmt -o "$ROOT/extension/locale/$lang/LC_MESSAGES/pisca-pisca.mo" "$po"
        done
    else
        echo "aviso: sem msgfmt (sudo apt install gettext), os textos ficam em inglês" >&2
    fi

    # Services that would reach outside the test session are masked: a
    # second file indexer (it would crawl your home again, on the same
    # database as the real one), the keyring, and the document portal (a FUSE
    # mount). The bus looks for services in $XDG_DATA_HOME before
    # /usr/share, so these copies win.
    local services="$state/data/dbus-1/services" f
    mkdir -p "$services"
    for f in /usr/share/dbus-1/services/*.service; do
        if grep -q -E '^Exec=.*(localsearch|gnome-keyring-daemon|xdg-document-portal|goa-daemon|goa-identity-service)' "$f"; then
            sed -e 's|^Exec=.*|Exec=/bin/false|' -e '/^SystemdService=/d' "$f" >"$services/${f##*/}"
        fi
    done

    local enabled
    enabled="[$(printf "'%s', " "$@" | sed 's/, $//')]"

    # Look like your desktop (wallpaper, accent, your dock and its apps),
    # read from your real settings. Writing goes only to the test database.
    local -a kv=(
        "org.gnome.shell enabled-extensions $enabled"
        "org.gnome.shell welcome-dialog-last-shown-version '999'"
        "org.gnome.desktop.notifications show-banners false"
        "org.gnome.desktop.session idle-delay uint32 0"
        "org.gnome.desktop.screensaver lock-enabled false"
        "org.gnome.desktop.interface color-scheme 'prefer-dark'"
        "org.gnome.desktop.interface accent-color $(gsettings get org.gnome.desktop.interface accent-color)"
        "org.gnome.desktop.background picture-uri $(gsettings get org.gnome.desktop.background picture-uri)"
        "org.gnome.desktop.background picture-uri-dark $(gsettings get org.gnome.desktop.background picture-uri-dark)"
        "org.gnome.desktop.background picture-options $(gsettings get org.gnome.desktop.background picture-options)"
        "org.gnome.shell favorite-apps $(gsettings get org.gnome.shell favorite-apps)"
    )
    local dock
    for dock in dash-max-icon-size dock-position extend-height dock-fixed show-apps-at-top; do
        kv+=("org.gnome.shell.extensions.dash-to-dock $dock $(gsettings get org.gnome.shell.extensions.dash-to-dock "$dock")")
    done
    local line schema key value
    for line in "${kv[@]}"; do
        read -r schema key value <<<"$line"
        DCONF_PROFILE="$state/dconf-profile" timeout 10 gsettings set "$schema" "$key" "$value"
    done
}

# runtime_dir NAME: the runtime folder of a test session.
runtime_dir() {
    printf '%s/pisca-pisca-%s\n' "${XDG_RUNTIME_DIR:-/run/user/$(id -u)}" "$1"
}

# fresh_runtime_dir DIR: empty, and private to you.
fresh_runtime_dir() {
    clean_runtime_dir "$1"
    mkdir -m 700 -p "$1"
}

# clean_runtime_dir DIR
clean_runtime_dir() {
    [ -d "$1" ] || return 0
    # A crash can leave a FUSE mount behind: never delete through one.
    local mnt
    while read -r mnt; do
        [ -n "$mnt" ] || continue
        fusermount3 -u "$mnt" 2>/dev/null || fusermount -u "$mnt" 2>/dev/null || true
    done < <(findmnt -rn -o TARGET | grep -F -- "$1/" | sort -r || true)
    rm -rf --one-file-system -- "$1" || echo "aviso: não consegui apagar tudo em $1" >&2
}

# shell_env STATE_DIR RUNTIME_DIR: environment of a test session.
shell_env() {
    local state="$1" run="$2"
    printf '%s\n' \
        "DCONF_PROFILE=$state/dconf-profile" \
        "XDG_DATA_HOME=$state/data" \
        "XDG_RUNTIME_DIR=$run" \
        "XDG_CURRENT_DESKTOP=ubuntu:GNOME" \
        "GNOME_SHELL_SESSION_MODE=ubuntu" \
        "GVFS_DISABLE_FUSE=1"
}
