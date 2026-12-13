#!/usr/bin/env bash
# Regenerates the two fonts in src/fonts/ from Fontsource's latin variable
# WOFF2s. Run it from anywhere: `bash scripts/subset-fonts.sh`.
#
# Each source covers the whole 1–1000 weight axis; the page only draws Sofia
# Sans at 400 and 600 and the Extra Condensed headings at 700 and 800. The
# axis is narrowed to those ranges (still one variable file per family, which
# came out smaller than two static instances each) and the character set is
# cut to Basic Latin, Latin-1 and common typographic punctuation.
#
# If the page starts using another weight, widen its range in FAMILIES below
# and re-run this. The range is part of the file name, so then also: point the
# @font-face `src` in src/style.css at the new file and set its `font-weight`
# to the new range, update the preload `href` in index.html and 404.html (for
# the Extra Condensed face), and delete the old file from src/fonts/.
#
# Needs fonttools with brotli. By default it runs a pinned fonttools through
# uvx; point FONTTOOLS at another `fonttools` command to use something else.
# Timestamps are kept from the source, so the same inputs and fonttools version
# give byte-identical files (and unchanged fingerprinted URLs).
set -euo pipefail
# FONTTOOLS is expanded unquoted so it can hold a command with arguments; keep
# the brackets in "fonttools[woff]" from being read as a glob.
set -f

FONTSOURCE_VERSION="5.3.1"
FONTTOOLS="${FONTTOOLS:-uvx --from fonttools[woff]==4.69.1 fonttools}"

# Everything in Basic Latin and Latin-1, plus: ı Œ œ ʼ ˆ ˚ ˜ – — ‘ ’ ‚ “ ” „
# • … ‹ › € ™ −
UNICODES="U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02BC,U+02C6,U+02DA,\
U+02DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,\
U+2122,U+2212"
FEATURES="kern,liga,calt,ccmp,locl,mark,mkmk"

# family name in Fontsource, weight range kept
FAMILIES=(
  "sofia-sans 400:600"
  "sofia-sans-extra-condensed 700:800"
)

out_dir="$(cd "$(dirname "$0")/.." && pwd)/src/fonts"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

for entry in "${FAMILIES[@]}"; do
  read -r family weights <<<"$entry"
  tarball="https://registry.npmjs.org/@fontsource-variable/$family/-/$family-$FONTSOURCE_VERSION.tgz"
  curl -fsSL "$tarball" | tar -xz -C "$work"
  src="$work/package/files/$family-latin-wght-normal.woff2"
  instanced="$work/$family.ttf"
  dest="$out_dir/$family-latin-wght-${weights/:/-}.woff2"

  $FONTTOOLS varLib.instancer "$src" "wght=$weights" -o "$instanced" -q \
    --no-recalc-timestamp
  $FONTTOOLS subset "$instanced" \
    --unicodes="$UNICODES" \
    --layout-features="$FEATURES" \
    --flavor=woff2 \
    --output-file="$dest"
  rm -rf "$work/package"
  echo "$dest: $(wc -c <"$dest") bytes"
done
