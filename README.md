# Still

Still blocks scrolling video viewers on Facebook, X, Instagram and YouTube in Chrome, Edge, Firefox and Safari. Each browser keeps its own settings. On Facebook, X and Instagram, viewer only leaves inline playback available. Strict mode also hides feed videos. Off disables video blocking for that site. Native social apps are unaffected.

**Facebook → Reels and Watch** sends Reel links and the Watch feed to Facebook Home. Direct Watch links with a video ID and ordinary inline videos remain available. Select **Also hide inline videos** to hide and pause videos in feed posts. Select **Off** to restore Facebook’s normal behaviour.

**YouTube → Hide Shorts** hides Shorts shelves, cards and the sidebar shortcut by default. Direct Shorts links go to Home. Regular videos stay available. Choose **Off** to restore YouTube’s usual behavior.

**Facebook → Friends and following only** is off by default and works even with video blocking off. When desktop Home offers Facebook’s Feeds view, Still opens its chronological All tab for friends, followed Pages and joined groups. On mobile it filters Home in place. It looks for English labels such as Follow, Join, Sponsored and People you may know. It keeps unlabelled posts, so some recommendations and ads may remain. To return to regular Home, turn the switch off and select Home.

**Instagram → Following only** is a separate switch, off by default. On Home it hides suggested accounts, posts with a Follow or Sponsored label and recommendations after the caught-up message. It uses English page labels locally. Unlabelled recommendations and other languages can slip through. It does not download your following list.

## Android

In Firefox 142 or later, open [Still on Mozilla Add-ons](https://addons.mozilla.org/android/addon/still-feed-control/) and choose **Add to Firefox**. In Edge, look for Still in the Extensions menu. Availability depends on Microsoft’s mobile catalogue.

Open **Extensions → Still** in the browser menu to change settings. Refresh open tabs and use the websites in that browser. If a link opens a native app, open the website directly in a browser tab.

## Develop

Run `bun install --frozen-lockfile`, then `bun test`, `bun lint` and `bun fmt --check`. Run `bun fmt` to rewrite files. The project pins Bun canary for formatting and linting.

Edit the manifest, styles, popup and content scripts in `extension/`. Xcode references those files directly. Add new files to both extension targets and the shared packaging script. The Swift code only hosts the extension and displays setup instructions. No server or native messaging is required.

## Chrome

Load `extension/` unpacked in chrome://extensions. Existing local profiles that loaded the project root have compatibility links. Use the subfolder on a fresh checkout. Reload the extension and refresh open tabs after content script changes. Run `bun run build:chrome` to create `dist/Still.zip`.

## Microsoft Edge

Run `bun run build:edge` to create `dist/Still.zip`. Edge and Chrome use the same Chromium package. For local testing, open `edge://extensions`, enable Developer mode and select **Load unpacked**. Choose `extension/` and refresh any open Facebook, Instagram, X and YouTube tabs.

See [Edge listing materials](store/edge/listing.md) for the Partner Center submission.

## Firefox

Run `bun run build:firefox` to create `dist/Still-firefox.zip` and an unpacked copy in `dist/firefox/`. The build adds Firefox’s ID and data collection declaration to the shared manifest. Keep the ID stable for updates. The Android minimum is Firefox 142.

In desktop Firefox 140 or later, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `dist/firefox/manifest.json`. Allow access to Facebook, Instagram, X and YouTube and refresh open tabs. After edits, rebuild and click **Reload**. Temporary installs last until Firefox restarts.

Run `bunx web-ext lint --source-dir dist/firefox` to validate the package. The release workflow submits the same ZIP for desktop and Android.

## Safari

Open `apple/Still.xcodeproj` in Xcode. Run Still (macOS) or Still (iOS). The command `bun run build:safari` builds both debug apps with XcodeBuildMCP and Xcode 27.3. It defaults to an iPhone 18 Pro simulator. Set SIMULATOR_NAME to choose another installed simulator.

- Mac builds go to `dist/mac/Build/Products/Debug/Still.app`. The script uses ad hoc signing. Use an Apple development signing identity in Xcode for normal Safari testing. Enable Still in Safari Settings under Extensions.
- The simulator app is in `dist/ios/Build/Products/Debug-iphonesimulator/Still.app`. Run the iOS scheme, then enable Still in Settings → Apps → Safari → Extensions.
- On a physical device, choose your Apple development team for both the app and its extension. Use an available bundle identifier and keep the extension ID in ViewController.swift aligned with the target. Select the device and run. Simulator builds cannot be installed on a physical phone.
- Grant access to facebook.com, x.com, instagram.com and youtube.com. Rebuild and refresh the sites after changing shared files.

## Smoke test

1. With viewer-only mode, open Instagram Reels directly and from Home. Expect Home and visible inline video.
2. Open an X post with a /video/1 suffix. Expect the original post and inline playback.
3. Switch X and Instagram independently to strict mode. Check newly loaded videos, photo posts, messages and back navigation.
4. Choose Off and confirm the viewer opens normally. Reopen the popup and check that choices persist.
5. On desktop and mobile YouTube, check Home, search and a regular video. Direct Shorts links should return to Home. Switch off and check that Shorts return.
6. On www.facebook.com and m.facebook.com, try a Reel, the Watch tab and a direct Watch link with a video ID. Check inline playback in each mode and confirm that Messenger is unaffected.

## Releases

See [Releasing Still](releases/README.md) for the shared notes, GitHub Actions workflow and store setup.
