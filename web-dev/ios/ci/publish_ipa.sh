#!/usr/bin/env bash
# publish_ipa.sh <tag> <ipa>: the unsigned IPA as the sole asset of its own Latest release, replacing the one
# before it. Needs gh and GH_TOKEN.
set -euo pipefail
tag="$1"; ipa="$2"
repo="${GITHUB_REPOSITORY:?}"
server="${GITHUB_SERVER_URL:-https://github.com}"
version="$(python3 -c 'import plistlib, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    p = next(n for n in z.namelist() if n.endswith(".app/Info.plist"))
    print(plistlib.loads(z.read(p)).get("CFBundleShortVersionString", "1.0"))
' "$ipa" 2>/dev/null || echo "1.0")"
title="Tsukihime for iOS v${version}"
notes="- **Requirements:** iPhone with iOS 18+ and 3.5 GB of free space.
- **Install:** Sideload \`Tsukihime-unsigned.ipa\` with Sideloadly or AltStore — [step-by-step guide](${server}/${repo}/blob/main/README.md#install-it).
- **First launch:** The app downloads the game data (2.8 GB) once over Wi-Fi, then plays completely offline.
- **Re-signing (free Apple ID):** Refresh every 7 days by installing over the app — **do not delete it**, or your saves and downloaded files will be lost.
- **Movies:** Require hardware AV1 decoding (iPhone 15 Pro / iPhone 16 and newer); older iPhones skip movies and continue the story normally."

if ! gh release view "$tag" --repo "$repo" >/dev/null 2>&1; then
    gh release create "$tag" "$ipa" --repo "$repo" --latest \
        --target "${GITHUB_SHA:-HEAD}" --title "$title" --notes "$notes"
else
    gh release upload "$tag" "$ipa" --clobber --repo "$repo"
    gh release edit "$tag" --repo "$repo" --prerelease=false --latest \
        --title "$title" --notes "$notes"
    if [ -n "${GITHUB_SHA:-}" ]; then
        gh api -X PATCH "repos/${repo}/git/refs/tags/${tag}" -f sha="$GITHUB_SHA" -F force=true >/dev/null 2>&1 || true
    fi
fi
gh release view "$tag" --repo "$repo" --json assets --jq '.assets[] | select(.name | endswith(".ipa")) | "\(.name) \(.size) bytes"'
