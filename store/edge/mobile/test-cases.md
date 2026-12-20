# Still 0.3.1 for Edge on Android

Extension ID: fpmcldomenddfippbaopgninfmgaakdi

## Setup and YouTube

Use a fresh Edge test profile in mobile view. Keep links in the browser. Use your own signed-in test sessions for Facebook, Instagram and X with English site labels. Still needs no account.

| Step | Action                                                                                                             | Expected result                                                                                                                                        | Screen         |
| ---- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| 0.1  | Install Still 0.3.1 in Edge for Android using the ID above. Allow access to all four sites. Refresh existing tabs. | Still appears under Extensions. No Still sign-in is required.                                                                                          | Edge menu      |
| 0.2  | Open Extensions > Still in portrait. Expand each row and scroll to the last control.                               | All controls are reachable. Both feed filters are off. Instagram and X use viewer-only modes. Facebook uses Reels and Watch. YouTube uses Hide Shorts. | Still settings |
| 1.1  | Set YouTube to Off. Open m.youtube.com and locate a Shorts shelf, a Short and a regular video. Save both links.    | A Short can open in the viewer. The regular video opens on a watch page.                                                                               | YouTube Home   |
| 1.2  | Select Hide Shorts. Revisit Home and open the saved Short directly in Edge.                                        | Shorts shelves, cards and the Shorts shortcut disappear. The Short redirects to Home.                                                                  | YouTube Home   |
| 1.3  | Play the saved regular video. Return to Home using Back.                                                           | Normal playback works. Shorts stay hidden after in-tab navigation.                                                                                     | Watch page     |
| 1.4  | Choose Off. Reopen the saved Short, then restore Hide Shorts.                                                      | The viewer works with blocking off. Restoring Hide Shorts returns the viewer to Home.                                                                  | Shorts         |

## Facebook and Instagram

Use the mobile Home feeds. Find a labelled example before testing a filter. If the feed lacks one, record the step as blocked and retry with suitable content. Unlabelled suggestions can remain.

| Step | Action                                                                                                                | Expected result                                                                                                           | Screen         |
| ---- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 2.1  | Select Reels and Watch. Open m.facebook.com/reels/ and m.facebook.com/watch/ separately.                              | Both routes return to Home. Reels shortcuts and the Reels carousel are hidden.                                            | Facebook Home  |
| 2.2  | Play an ordinary feed video. Select Also hide inline videos and scroll to another video post.                         | Playback works before the change. Video previews disappear and hidden clips stop playing. Text posts remain readable.     | Facebook feed  |
| 2.3  | Choose Off. Find a Sponsored post and an ordinary friend post. Enable Friends and following only. Turn it off again.  | The labelled ad disappears while the friend post remains. Switching the filter off restores normal filtering by Facebook. | Facebook Home  |
| 2.4  | Select Reels viewer only. Visit www.instagram.com/reels/ and then play a video in a regular Home post.                | Reels returns to Instagram Home. The regular video can play.                                                              | Instagram Home |
| 2.5  | Select Reels and inline videos. Inspect the video and scroll to newly loaded posts. Then select Off and reopen Reels. | Videos stop and their frames collapse without a video-sized gap. Photos remain visible. Off allows Reels.                 | Instagram feed |
| 2.6  | With video blocking Off, locate a suggested post with a Follow button. Enable Following only, then disable it.        | The suggestion disappears while ordinary followed posts stay visible. Disabling the filter allows suggestions again.      | Instagram Home |

## X and saved settings

Use a single-video post on x.com. Choose a clip that opens the site's full-screen viewer with another clip available. Use the same post throughout the playback checks.

| Step | Action                                                                                                                  | Expected result                                                                                        | Screen            |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------- |
| 3.1  | Select Off for X. Open the clip full screen and swipe up. Return to the original post.                                  | The usual X viewer allows another clip. If unavailable, choose another post before comparing modes.    | X viewer          |
| 3.2  | Select Video viewer only. Open x.com/i/videos, then return to the saved post and play it full screen.                   | The video feed redirects to Home. The selected clip can still play.                                    | X Home and viewer |
| 3.3  | Swipe up in the full-screen viewer. Let the selected clip finish without touching the screen.                           | Neither the swipe nor the end of playback advances to a different video.                               | X viewer          |
| 3.4  | Return to the timeline. Select Viewer and inline videos. Inspect the post and scroll to new video posts.                | Videos stop playing. Hidden players leave no video-sized gaps. Post text and images remain accessible. | X timeline        |
| 4.1  | Keep X in strict mode. Set YouTube to Off and enable Instagram Following only. Close and reopen Edge and inspect Still. | The three choices persist independently. X videos stay hidden and a direct YouTube Short opens.        | Still settings    |
| 4.2  | Restore all settings from step 0.2. Refresh each site and reopen Still.                                                 | The defaults are saved. Both optional feed filters are off.                                            | Still settings    |
