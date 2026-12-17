/* global stillRules */
(() => {
  const site = location.hostname.split(".").at(-2);
  const { storage } = globalThis.browser ?? globalThis.chrome;
  const defaultMode = site === "youtube" ? "strict" : "viewer";
  let mode;
  let leaving = false;
  // Instagram Home interleaves recommendations with regular posts, then
  // appends a separate list after the caught-up message.
  let followingOnly, observer, frame;
  const hidden = "data-still-suggestion";
  function filterFeed() {
    frame = undefined;
    const hide = new Set();
    const main = document.querySelector("main");
    if (main && observer && location.pathname === "/") {
      for (const post of main.querySelectorAll("article")) {
        if (post.closest('[role="dialog"]')) continue;
        // The web layout often uses divs instead of a semantic header.
        let row =
          post.querySelector("header") ??
          post.querySelector('[aria-label="More Options"],[aria-label="More options"]');
        while (row && row !== post && !row.querySelector("a[href]")) row = row.parentElement;
        if (!row || row === post) continue;
        if (
          [...row.querySelectorAll('button,[role="button"],span')].some(
            (el) =>
              /^(follow|follow back|requested|sponsored|ad|suggested for you)$/i.test(
                el.textContent.trim(),
              ) && !el.closest("a[href]"),
          )
        )
          hide.add(post);
      }
      for (const label of main.querySelectorAll('h2,h3,[role="heading"],span[dir="auto"]')) {
        if (label.closest('article,[role="dialog"],a[href]') || label.childElementCount) continue;
        const text = label.textContent.trim();
        if (
          /^suggested posts$/i.test(text) ||
          /^you(?:['’]ve|['’]re) (?:completely |all )?caught up[.!]?$/i.test(text)
        ) {
          if (/^suggested/i.test(text)) hide.add(label);
          let marker = label;
          while (marker !== main && !marker.parentElement.querySelector(":scope > article")) {
            marker = marker.parentElement;
          }
          if (marker !== main) {
            for (let next = marker.nextElementSibling; next; next = next.nextElementSibling) {
              if (next.matches("article") || next.querySelector("article")) hide.add(next);
            }
          }
        }
        if (/^(suggested for you|suggested accounts|discover people)$/i.test(text)) {
          let panel = label.parentElement;
          while (panel !== main && !panel.querySelector('button,[role="button"]'))
            panel = panel.parentElement;
          if (panel !== main && !panel.querySelector('article,[role="listbox"]')) hide.add(panel);
        }
      }
    }
    for (const el of document.querySelectorAll("[data-still-suggestion]")) {
      if (!hide.has(el)) el.removeAttribute(hidden);
    }
    for (const el of hide) {
      if (!el.hasAttribute(hidden)) el.setAttribute(hidden, "");
      el.querySelectorAll("video").forEach(pause);
    }
  }

  function syncFilter() {
    if (followingOnly && location.pathname === "/") {
      if (!observer) {
        observer = new MutationObserver(() => {
          frame ??= requestAnimationFrame(filterFeed);
        });
        observer.observe(document.documentElement, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }
      cancelAnimationFrame(frame);
      filterFeed();
    } else if (observer) {
      observer.disconnect();
      observer = undefined;
      cancelAnimationFrame(frame);
      frame = undefined;
      filterFeed();
    }
  }

  function pause(video) {
    if (
      video instanceof HTMLVideoElement &&
      !video.paused &&
      (leaving ||
        (observer && video.closest("[data-still-suggestion]")) ||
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
    if (site === "instagram") syncFilter();
    document.querySelectorAll("video").forEach(pause);
    if (redirect) location.replace(redirect);
  }

  if (site === "x") {
    // X handles some gestures itself. Block vertical movement before its
    // handlers see it, while preserving taps, seeking and pinch zoom.
    const single = () => document.documentElement.dataset.still === "x-single";
    // X can advance without a gesture. Capture completion before the player
    // sees it, including WebKit's final timeupdate. Let pause update the UI.
    function blockAdvance(event) {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement) || (event.type !== "ended" && !video.ended)) return;
      // Safari may not have reported a same-document route change yet.
      if (mode === "viewer" && stillRules(site, mode, location.pathname).style === "x-single")
        event.stopImmediatePropagation();
    }
    window.addEventListener("ended", blockAdvance, true);
    window.addEventListener("timeupdate", blockAdvance, true);

    let start;
    window.addEventListener(
      "touchstart",
      (event) => {
        start = single() && event.touches.length === 1 ? event.touches[0] : null;
      },
      { capture: true, passive: true },
    );
    function blockVertical(event, dx, dy) {
      if (!single() || Math.abs(dy) <= Math.abs(dx)) return;
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    }
    window.addEventListener(
      "touchmove",
      (event) => {
        if (!start || event.touches.length !== 1) return;
        const point = event.touches[0];
        blockVertical(event, point.clientX - start.clientX, point.clientY - start.clientY);
      },
      { capture: true, passive: false },
    );
    window.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey) blockVertical(event, event.deltaX, event.deltaY);
      },
      { capture: true, passive: false },
    );
  }

  // Capture non-bubbling playback events, including on newly inserted posts.
  for (const event of ["play", "playing"])
    document.addEventListener(event, (e) => pause(e.target), true);
  if (site === "youtube") document.addEventListener("yt-navigate-finish", update);
  if (window.navigation?.addEventListener) {
    window.navigation.addEventListener("currententrychange", update);
  }
  if (!window.navigation?.addEventListener || globalThis.browser) {
    // Some versions of Safari don't notify isolated content scripts about pushState.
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
    if (area !== "local") return;
    const filter = site === "instagram" && changes.followingOnly;
    if (filter) followingOnly = filter.newValue === true;
    if (changes[site]) mode = changes[site].newValue ?? defaultMode;
    if (filter || changes[site]) update();
  });
  storage.local.get({ [site]: defaultMode, followingOnly: false }).then((settings) => {
    followingOnly ??= settings.followingOnly;
    mode ??= settings[site];
    update();
  });
})();
