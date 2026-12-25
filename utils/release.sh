#!/usr/bin/env bash
# Mechanical parts of a production release. The judgement parts (release
# notes, the go-ahead for production) live in the meo-mai-moi-release skill.
#
# Versions are calendar-based: vYYYY.M.N, N counting releases within the month.
#
#   ./utils/release.sh next                 print "<OLD> <NEW>"
#   ./utils/release.sh preflight            check the checkout is ready to release
#   ./utils/release.sh notes                draft notes from merged PRs since OLD
#   ./utils/release.sh bump <NEW>           push a bump branch for a PR into dev
#   ./utils/release.sh e2e [DEV_SHA]        wait for the full run (default origin/dev)
#   ./utils/release.sh status [NEW PR]      reconstruct progress without writing
#   ./utils/release.sh resume NEW PR [NOTES] --approved
#                                          finish an authorized, merged release
#
# See docs/deploy.md for required origins, release title and approval.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION_FILE="$ROOT/backend/config/version.php"
cd "$ROOT"

die() { echo "release: $*" >&2; exit 1; }

latest_tag() { git tag -l 'v*' --sort=version:refname | tail -n 1; }

next_version() {
    local prefix last
    prefix="v$(date +%Y).$(date +%-m)"
    last=$(git tag -l "$prefix.*" --sort=version:refname | tail -n 1)
    echo "$prefix.$(( ${last:+${last##*.}} + 1 ))"
}

check_version() {
    [[ "$1" =~ ^v[0-9]{4}\.([1-9]|1[0-2])\.[1-9][0-9]*$ ]] || die "not a vYYYY.M.N version: $1"
    git rev-parse -q --verify "refs/tags/$1" >/dev/null && die "tag $1 already exists"
    return 0
}

cmd_preflight() {
    git fetch --no-prune --tags --quiet origin dev
    [ "$(git branch --show-current)" = dev ] || die "not on dev"
    [ -z "$(git status --porcelain)" ] || die "working tree is not clean"
    [ "$(git rev-parse dev)" = "$(git rev-parse origin/dev)" ] || die "dev does not match origin/dev"
    if [ -n "${RELEASE_PROD_URL:-}" ]; then
        local live
        live=$(curl -fsS "$RELEASE_PROD_URL/api/version" | sed -n 's/.*"version":"\([^"]*\)".*/\1/p')
        [ "$live" = "$(latest_tag)" ] || echo "warning: production reports $live, latest tag is $(latest_tag)" >&2
    fi
    echo "Ready: $(latest_tag) -> $(next_version)"
}

cmd_notes() {
    local old new
    old=$(latest_tag)
    new=$(next_version)
    gh api "repos/{owner}/{repo}/releases/generate-notes" \
        -f tag_name="$new" -f target_commitish=dev -f previous_tag_name="$old" --jq .body
}

cmd_bump() {
    local new="${1:-}"
    cmd_preflight
    check_version "$new"
    local branch="release/bump-$new"
    [ "$new" = "$(next_version)" ] || die "expected $(next_version)"
    local pending
    pending=$(git ls-remote origin "refs/heads/$branch")
    [ -z "$pending" ] || die "inspect existing origin/$branch"
    grep -Fq "'api' => env('API_VERSION', '$new')" "$VERSION_FILE" && die "dev already carries $new"
    git switch -c "$branch"
    sed -i -E "s/('api' => env\('API_VERSION', ')[^']*('\))/\1$new\2/" "$VERSION_FILE"
    grep -Fq "'api' => env('API_VERSION', '$new')" "$VERSION_FILE" || die "could not set the version in $VERSION_FILE"
    git add "$VERSION_FILE"
    git commit -m "chore(release): bump version to $new"
    git switch dev
    git push --no-follow-tags origin "refs/heads/$branch:refs/heads/$branch"
    echo "Next: open a PR from $branch into dev with the T3 PR tools."
}

case "${1:-}" in
    next) echo "$(latest_tag) $(next_version)" ;;
    preflight) cmd_preflight ;;
    notes) cmd_notes ;;
    bump) cmd_bump "${2:-}" ;;
    e2e|status|resume) exec python3 "$ROOT/utils/release.py" "$@" ;;
    tag) die "use resume NEW PR [NOTES] --approved after explicit release approval" ;;
    *) sed -n '2,/^set -/ { /^#/p; }' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
