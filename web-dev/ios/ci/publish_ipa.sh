#!/usr/bin/env bash
# publish_ipa.sh <tag> <ipa>: the unsigned IPA as the sole asset of its own Latest release, replacing the one
# before it, with a note of the commit and the run that built it. Needs gh and GH_TOKEN.
set -euo pipefail
tag="$1"; ipa="$2"
repo="${GITHUB_REPOSITORY:?}"
server="${GITHUB_SERVER_URL:-https://github.com}"
packs_tag="${PACKS_TAG:-ios-assets}"
notes="The unsigned IPA of the iOS app, replaced by every push to the \`ios\` branch. The game's files (2.8 GB) are downloaded automatically by the app on first launch from the \`${packs_tag}\` asset-pack release.

This build: commit ${GITHUB_SHA:-?}, run ${server}/${repo}/actions/runs/${GITHUB_RUN_ID:-?}.

How to install it without a Mac: [README.md](${server}/${repo}/blob/main/README.md#install-it)."

if ! gh release view "$tag" --repo "$repo" >/dev/null 2>&1; then
    gh release create "$tag" "$ipa" --repo "$repo" --latest \
        --target "${GITHUB_SHA:-HEAD}" --title "Tsukihime for iOS" --notes "$notes"
else
    gh release upload "$tag" "$ipa" --clobber --repo "$repo"
    gh release edit "$tag" --repo "$repo" --prerelease=false --latest \
        --title "Tsukihime for iOS" --notes "$notes"
    if [ -n "${GITHUB_SHA:-}" ]; then
        gh api -X PATCH "repos/${repo}/git/refs/tags/${tag}" -f sha="$GITHUB_SHA" -F force=true >/dev/null 2>&1 || true
    fi
fi
gh release view "$tag" --repo "$repo" --json assets --jq '.assets[] | select(.name | endswith(".ipa")) | "\(.name) \(.size) bytes"'
