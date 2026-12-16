#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out="$PWD/dist/Apple"
mkdir -p "$out"

archive() {
  platform=$1
  workflow=$2
  archive_path="$out/Still-$platform.xcarchive"
  xcodebuildmcp "$workflow" build --project-path "$PWD/apple/Still.xcodeproj" \
    --scheme "Still ($platform)" --configuration Release --derived-data-path "$out/$platform" \
    --extra-args archive -archivePath "$archive_path"
  app="$archive_path/Products/Applications/Still.app"
  codesign --verify --deep --strict "$app"
  resources="$app/PlugIns/Still Extension.appex"
  if [ "$platform" = macOS ]; then
    resources="$app/Contents/PlugIns/Still Extension.appex/Contents/Resources"
  fi
  for file in extension/*.js extension/*.css extension/*.html extension/manifest.json; do
    cmp "$file" "$resources/${file##*/}"
  done
  printf 'Verified %s\n' "$archive_path"
}

archive iOS device
archive macOS macos
