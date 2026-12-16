// Called by content.js, loaded next in the same Chrome isolated world.
// eslint-disable-next-line no-unused-vars
function stillRules(site, mode, path) {
  if (mode === "off") return {};
  const instagram = site === "instagram";
  const inline = mode === "strict";
  const feed = inline ? "strict" : "viewer";
  if (instagram) {
    if (/^\/(direct|stories|accounts|create)(\/|$)/i.test(path)) return {};
    if (/^\/reels?(\/|$)/i.test(path)) return { redirect: "/" };
    return { style: "ig-" + feed };
  }
  if (/^\/(messages|i\/chat|compose|settings)(\/|$)/i.test(path)) return {};
  const video = path.match(/^(\/(?:[\w]+|i\/web)\/status\/\d+)\/video(?:\/|$)/i);
  if (video) return { redirect: video[1] };
  if (/^\/i\/(?:videos?|immersive|video_feed|immersive_video)(\/|$)/i.test(path))
    return { redirect: "/home" };
  return { style: "x-" + feed };
}
