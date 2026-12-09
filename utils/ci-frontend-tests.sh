#!/bin/sh
# Run from frontend/. Only ordinary TypeScript changes on PRs to dev can
# use Vitest's import graph. Changes to shared setup, including locale-url.ts
# which that setup reads via i18n, and release PRs run the full suite.
set -eu

if [ "${CI_PIPELINE_EVENT:-}" = pull_request ] &&
    [ "${CI_COMMIT_TARGET_BRANCH:-}" = dev ] &&
    base=$(git merge-base refs/remotes/origin/dev HEAD) &&
    changes=$(git diff --no-renames --name-status "$base" HEAD -- :/) &&
    printf '%s\n' "$changes" | awk -F '\t' '
        NF != 2 || $1 !~ /^[AM]$/ ||
        $2 !~ /^frontend\/src\/[[:alnum:]_./-]+\.tsx?$/ ||
        $2 ~ /^frontend\/src\/(i18n|testing)\// ||
        $2 == "frontend/src/lib/locale-url.ts" ||
        $2 ~ /\.d\.ts$/ { exit 1 }
    '
then
    echo "Running affected frontend tests since $base."
    CI_FRONTEND_TEST_MODE=affected exec ./node_modules/.bin/vp test run --changed "$base"
fi

echo "Running the full frontend test suite."
CI_FRONTEND_TEST_MODE=full exec ./node_modules/.bin/vp test run
