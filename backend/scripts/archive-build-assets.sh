#!/bin/sh
# Keeps content-hashed frontend assets reachable after the build that shipped
# them is replaced. A client still running the previous build asks for route
# chunks the new image no longer has; nginx falls back to this archive on a
# /build/assets/ miss (backend/nginx-docker.conf).
#
# Copying refreshes the mtime of every file this build uses. The entrypoint
# runs this once and supervisord again daily, so a file ages only once no
# running container ships it, and pruning by age can never drop the assets of
# a slot that is still live, however long it has been up.
set -u

ARCHIVE_ROOT=/var/www/build-archive
ASSETS=/var/www/public/build/assets
DAYS=${BUILD_ASSET_ARCHIVE_DAYS:-30}

[ -d "$ARCHIVE_ROOT" ] && [ -d "$ASSETS" ] || exit 0

mkdir -p "$ARCHIVE_ROOT/build/assets" || exit 0
cp -R "$ASSETS/." "$ARCHIVE_ROOT/build/assets/" || echo "Warning: could not archive build assets"
find "$ARCHIVE_ROOT/build/assets" -type f -mtime "+$DAYS" -delete \
    || echo "Warning: could not prune archived build assets"
