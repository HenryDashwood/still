# Still

## Store description

Keep up with people you follow without getting pulled into an endless video feed.

Still lets you choose how Facebook, Instagram, X and YouTube work in Microsoft Edge. By default, it blocks the scrolling video viewers on Facebook, Instagram and X while keeping videos in regular posts available.

Open Still from the Microsoft Edge toolbar on desktop or the Extensions menu on Android to change each site independently.

• Facebook — Block Reels and the Watch feed, hide inline videos too, or switch blocking off. Enable Friends and following only to open chronological Feeds where available and hide labelled recommendations and sponsored posts.
• YouTube — Hide Shorts and return to Home when you open a Shorts link. Regular videos stay available.
• Instagram — Block the Reels viewer, hide inline videos too, or turn video blocking off.
• Following only — Hide suggested posts, suggested accounts and labelled sponsored posts on Instagram Home. This optional switch works independently of Reels blocking.
• X — Block the scrolling video viewer or hide inline videos too.

The optional Facebook and Instagram filters use English labels. Some recommendations may slip through when labels are missing or the site changes.

Your settings stay in this browser. Still runs locally without analytics or a separate account. It works on the websites in Microsoft Edge. It does not change the native apps.

## Partner Center

- Package — `dist/Still.zip` from `bun run build:edge`
- Logo — `store/edge/logo.png` rendered from `extension/icons/still.svg`
- Screenshots — `store/edge/facebook.png`, `store/edge/youtube.png`, `store/edge/instagram.png` and `store/edge/x.png` (1280 × 800)
- Small promotional tile — `store/edge/tile.png` (440 × 280)

- Language — English (US)
- Category — Productivity
- Homepage — https://github.com/HenryDashwood/still
- Support — https://github.com/HenryDashwood/still/issues
- Privacy policy — https://github.com/HenryDashwood/still/blob/master/PRIVACY.md

## Single purpose

Give users control over distracting content in their Facebook, Instagram, X and YouTube feeds by filtering scrolling video viewers, inline videos and recommendations on Facebook and Instagram.

## Storage permission

Save the site-specific video blocking choices and the Facebook and Instagram feed preferences locally, and apply changes to open tabs.

## Site access

Still needs to read and modify pages on Facebook, Instagram, X and YouTube to recognise video viewers, hide selected posts, pause hidden videos and stop scrolling to the next clip. Its content scripts run only on the listed Facebook, Instagram, X and YouTube hosts.

## Data and remote code

All filtering is local. Still transmits no user data off the device. All executable code is bundled with the extension.

## Reviewer instructions

Open https://www.facebook.com/reels/ while signed in and check that Still returns to Facebook Home. Open https://www.youtube.com/shorts/ and check that Still returns to Home. Check that regular videos remain available. Still requires no account of its own. For full feed testing use signed-in Instagram and X web sessions. With default settings, visit https://www.instagram.com/reels/ and https://x.com/i/videos and confirm that Still returns you to the respective home feeds. Open the toolbar popup and select Instagram. Enable Following only on English Instagram Home with suggestions present. Check that suggested posts disappear and that turning the switch off restores them. Choose the strict video option for Instagram and X to hide inline videos. Turn video blocking off to restore the normal viewers. On Facebook Home, enable Friends and following only. Check for the chronological Feeds view on desktop or fewer labelled suggestions on mobile. Reopen the popup to check that settings persist.
