// Called by content.js, loaded next in the same Chrome isolated world.
// eslint-disable-next-line no-unused-vars
function stillRules(site, mode, path, search = "") {
  if (mode === "off") return {};
  const strict = mode === "strict";
  if (site === "youtube") {
    if (/^\/shorts(?:\/|$)/.test(path)) return { redirect: "/" };
    return { style: "yt-hide" };
  }
  const feed = strict ? "strict" : "viewer";
  if (site === "facebook") {
    if (/^\/(?:messages|stories|settings|login|marketplace|reels?\/create)(?:\/|$)/i.test(path))
      return {};
    // Watch uses the same path for the feed and for a single linked video.
    if (/^\/watch\/?$/i.test(path) && new URLSearchParams(search).get("v")) return {};
    if (/^\/(?:reels?(?:\/|$)|watch\/?$)/i.test(path)) return { redirect: "/" };
    return { style: "fb-" + feed };
  }
  if (site === "instagram") {
    if (/^\/(direct|stories|accounts|create)(\/|$)/i.test(path)) return {};
    if (/^\/reels?(\/|$)/i.test(path)) return { redirect: "/" };
    return { style: "ig-" + feed };
  }
  if (/^\/(messages|i\/chat|compose|settings)(\/|$)/i.test(path)) return {};
  // Mobile X uses a separate viewer with a vertical carousel. Keep the
  // selected clip in viewer mode, but never open the carousel in strict mode.
  const media = path.match(/^(\/\w+\/status\/\d+)\/mediaViewer\/?$/i);
  if (media) return strict ? { redirect: media[1] } : { style: "x-single" };
  const video = path.match(/^(\/(?:[\w]+|i\/web)\/status\/\d+)\/video(?:\/|$)/i);
  if (video) return { redirect: video[1] };
  if (/^\/i\/(?:videos?|immersive|video_feed|immersive_video)(\/|$)/i.test(path))
    return { redirect: "/home" };
  return { style: "x-" + feed };
}
