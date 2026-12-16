#!/bin/bash
set -euo pipefail
platform=$1
package=$2
version=$3
build=$4
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

case "$platform" in
  ios)
    ditto -x -k "$package" "$work"
    app="$work/Payload/Still.app"
    contents=""
    ;;
  osx)
    pkgutil --check-signature "$package"
    pkgutil --expand-full "$package" "$work/expanded"
    app=$(find "$work/expanded" -name Still.app -type d -print -quit)
    contents="/Contents"
    ;;
  *) exit 2 ;;
esac

verify() {
  local bundle=$1 id=$2 plist="$1$contents/Info.plist"
  codesign --verify --deep --strict --verbose=2 "$bundle"
  local signature
  signature=$(codesign -dvv "$bundle" 2>&1)
  grep -Fx "Identifier=$id" <<< "$signature"
  grep -Fx "TeamIdentifier=67F2439F4X" <<< "$signature"
  grep -E '^Authority=(Apple Distribution|iPhone Distribution|3rd Party Mac Developer Application|Mac App Distribution):' <<< "$signature"
  test "$(plutil -extract CFBundleShortVersionString raw "$plist")" = "$version"
  test "$(plutil -extract CFBundleVersion raw "$plist")" = "$build"
}
verify "$app" com.henrydashwood.Still
verify "$app$contents/PlugIns/Still Extension.appex" com.henrydashwood.Still.Extension
test "$(plutil -extract ITSAppUsesNonExemptEncryption raw -expect bool "$app$contents/Info.plist")" = false
echo "Verified $platform distribution signatures, version $version ($build) and export compliance flag"
