#!/usr/bin/env bash
# publish_packs.sh <tag> <packs dir>: the asset packs (web-dev/tools/build_ios_packs.py) as assets of a dedicated
# pre-release (kept separate from the IPA release so the main release shows only the IPA). Needs gh and GH_TOKEN.
# Only what the release does not have yet is uploaded: a part is named after its own hash, so one that is there
# already is the same part. Order: the new parts, then index.json, then the parts the new index no longer names
# are removed; a phone in the middle of a download finds every part its index names until the index is replaced,
# and reads the new index when a part has gone.
set -euo pipefail
tag="$1"; dir="$2"
[ -f "$dir/index.json" ] || { echo "no $dir/index.json" >&2; exit 1; }
repo_args=()
[ -n "${GITHUB_REPOSITORY:-}" ] && repo_args=(--repo "$GITHUB_REPOSITORY")

if ! gh release view "$tag" "${repo_args[@]}" >/dev/null 2>&1; then
    gh release create "$tag" "${repo_args[@]}" --prerelease --latest=false --target "${GITHUB_SHA:-HEAD}" \
        --title "iOS: asset packs" \
        --notes "Asset packs (\`index.json\` and \`assets-*.part\`) downloaded automatically by the iOS app on first launch. You do not need to download these manually — download \`Tsukihime-unsigned.ipa\` from the \`ios-latest\` release instead."
fi

have="$(mktemp)"; want="$(mktemp)"
trap 'rm -f "$have" "$want"' EXIT
gh release view "$tag" "${repo_args[@]}" --json assets --jq '.assets[].name' >"$have"
python3 -c 'import json, sys; print("\n".join(p["name"] for p in json.load(open(sys.argv[1]))["parts"]))' "$dir/index.json" >"$want"

new=()
while read -r name; do
    grep -qxF "$name" "$have" || new+=("$dir/$name")
done <"$want"
echo "parts: $(wc -l <"$want" | tr -d ' ') in the index, ${#new[@]} to upload"
if [ "${#new[@]}" -gt 0 ]; then
    gh release upload "$tag" "${repo_args[@]}" "${new[@]}"
fi
gh release upload "$tag" "${repo_args[@]}" "$dir/index.json" --clobber

{ grep '\.part$' "$have" || true; } | while read -r name; do
    if ! grep -qxF "$name" "$want"; then
        echo "removing $name (no longer in the index)"
        gh release delete-asset "$tag" "$name" "${repo_args[@]}" --yes
    fi
done
echo "published: $(gh release view "$tag" "${repo_args[@]}" --json url --jq .url)"
