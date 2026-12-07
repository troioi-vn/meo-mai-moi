#!/bin/sh
# Keeps content-hashed frontend assets reachable after the build that shipped
# them is replaced. A client still running the previous build asks for route
# chunks the new image no longer has; nginx falls back to this archive on a
# /build/assets/ miss (backend/nginx-docker.conf).
#
# Every file this build uses gets a fresh mtime. The entrypoint
# runs this once and supervisord again daily, so a file ages only once no
# running container ships it, and pruning by age can never drop the assets of
# a slot that is still live, however long it has been up.
set -u

ARCHIVE_ROOT=/var/www/build-archive
ASSETS=/var/www/public/build/assets
DAYS=${BUILD_ASSET_ARCHIVE_DAYS:-30}

[ -d "$ARCHIVE_ROOT" ] && [ -d "$ASSETS" ] || exit 0

DEST="$ARCHIVE_ROOT/build/assets"
mkdir -p "$DEST" || exit 0

# nginx may serve any of these files while this runs, so an archived file is
# never written in place. Content hashes make an existing file identical to
# ours, so it only needs a fresh mtime. A new one is copied to a temporary
# name in the same directory and renamed, which is atomic on one filesystem.
# nginx never asks for the temporary names, since no build references them.
(cd "$ASSETS" && find . -type f) | while IFS= read -r file; do
    file=${file#./}
    target="$DEST/$file"
    if [ -f "$target" ]; then
        touch "$target"
        continue
    fi
    mkdir -p "$(dirname "$target")"
    tmp="$(dirname "$target")/.archive-tmp.$$.$(basename "$target")"
    if cp "$ASSETS/$file" "$tmp" && mv -f "$tmp" "$target"; then
        :
    else
        rm -f "$tmp"
        echo "Warning: could not archive $file"
    fi
done

find "$ARCHIVE_ROOT/build/assets" -type f -mtime "+$DAYS" -delete \
    || echo "Warning: could not prune archived build assets"
