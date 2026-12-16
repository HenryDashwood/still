#!/bin/sh
set -eu
project="$PWD/apple/Still.xcodeproj"
xcodebuildmcp macos build --project-path "$project" --scheme 'Still (macOS)' --configuration Debug --derived-data-path "$PWD/dist/mac" --extra-args CODE_SIGN_IDENTITY=-
xcodebuildmcp simulator build --project-path "$project" --scheme 'Still (iOS)' --configuration Debug --derived-data-path "$PWD/dist/ios" --simulator-name "${SIMULATOR_NAME:-iPhone 18 Pro}"
