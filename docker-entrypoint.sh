#!/bin/sh
set -e

PUID="${PUID:-0}"
PGID="${PGID:-0}"

mkdir -p /data

# No PUID/PGID: stay root.
if [ "$PUID" = "0" ] && [ "$PGID" = "0" ]; then
    exec "$@"
fi

if ! getent group "$PGID" >/dev/null 2>&1; then
    groupadd --gid "$PGID" chessbook
fi
group_name="$(getent group "$PGID" | cut -d: -f1)"

if ! getent passwd "$PUID" >/dev/null 2>&1; then
    useradd --uid "$PUID" --gid "$PGID" --no-create-home --shell /usr/sbin/nologin chessbook
fi
user_name="$(getent passwd "$PUID" | cut -d: -f1)"

# Fixes a /data host folder Docker created as root.
chown -R "$PUID:$PGID" /data

# tsx keeps its compile cache under TMPDIR.
export HOME=/tmp
exec gosu "$user_name:$group_name" "$@"
