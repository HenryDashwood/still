/* global stillRules */
(() => {
  const site = location.hostname.endsWith("instagram.com") ? "instagram" : "x";
  const { storage } = globalThis.browser ?? globalThis.chrome;
  let mode;
  let leaving = false;
  function pause(video) {
    if (
      video instanceof HTMLVideoElement &&
      !video.paused &&
      (leaving ||
        (document.documentElement.dataset.still?.endsWith("-strict") &&
          video.closest("article, main, [data-testid=videoPlayer]")))
    )
      video.pause();
  }

  function update() {
    const root = document.documentElement;
    if (!root || !mode || leaving) return;
    const { style, redirect } = stillRules(site, mode, location.pathname);
    leaving = !!redirect;
    if (leaving) root.dataset.still = "leaving";
    else if (style) root.dataset.still = style;
    else root.removeAttribute("data-still");
    document.querySelectorAll("video").forEach(pause);
    if (redirect) location.replace(redirect);
  }

  // Capture non-bubbling playback events, including on newly inserted posts.
  for (const event of ["play", "playing"])
    document.addEventListener(event, (e) => pause(e.target), true);
  if (window.navigation?.addEventListener) {
    window.navigation.addEventListener("currententrychange", update);
  } else {
    // Older Safari doesn't notify isolated content scripts about pushState.
    let path = location.pathname;
    function checkPath() {
      if (document.hidden || path === location.pathname) return;
      path = location.pathname;
      update();
    }
    window.addEventListener("popstate", checkPath);
    document.addEventListener("visibilitychange", checkPath);
    window.setInterval(checkPath, 250);
  }
  window.addEventListener("pageshow", () => {
    leaving = false;
    update();
  });
  document.addEventListener("DOMContentLoaded", update, { once: true });
  storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[site]) {
      mode = changes[site].newValue ?? "viewer";
      update();
    }
  });
  storage.local.get({ [site]: "viewer" }).then((settings) => {
    mode ??= settings[site];
    update();
  });
})();
