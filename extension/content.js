/* global stillRules */
(() => {
  const site = location.hostname.split(".").at(-2);
  const { storage } = globalThis.browser ?? globalThis.chrome;
  const defaultMode = site === "youtube" ? "strict" : "viewer";
  let mode;
  let leaving = false;
  // Each site has its own preference. Only watch Home while a filter is active.
  let followingOnly, observer, frame;
  const hidden = "data-still-suggestion";
  // Desktop Facebook can render a grid of buttons with no Reel links.
  // Find the smallest panel containing both the grid and its own heading.
  function facebookShelves(hide) {
    // Mobile renders a single preview without a link or video element.
    // Collapse the fixed-height feed slot, including its heading and menu.
    for (const heading of document.querySelectorAll('[data-type="vscroller"] h2')) {
      if (heading.textContent.trim() !== "Reels" || heading.closest('[role="dialog"]')) continue;
      const slot = heading.closest('[data-type="vscroller"] > [data-type="container"]');
      if (
        slot &&
        slot.querySelectorAll("h2").length === 1 &&
        heading.parentElement.nextElementSibling
      )
        hide.add(slot);
    }
    for (const grid of document.querySelectorAll('[role="grid"],[role="table"]')) {
      if (grid.closest('[role="dialog"]')) continue;
      const label = grid.getAttribute("aria-label");
      if (label && !/^reels$/i.test(label.trim())) continue;
      const boundary = grid.closest('main,[role="main"],[role="feed"],body');
      for (
        let panel = grid.parentElement;
        panel && panel !== boundary;
        panel = panel.parentElement
      ) {
        if (panel.querySelectorAll('[role="grid"],[role="table"]').length > 1) break;
        const headings = panel.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]');
        if (!headings.length) continue;
        if (
          headings.length === 1 &&
          /^reels$/i.test(headings[0].textContent.trim()) &&
          !panel.querySelector('article,[role="article"]')
        )
          hide.add(panel);
        break;
      }
    }
  }

  const feedPath = "/?filter=all&sk=h_chr";
  function facebookRecommendations(hide) {
    // Only use Feeds when Facebook offers it on the signed-in desktop Home.
    // The same query on mobile just opens Home again.
    if (
      !leaving &&
      !location.search &&
      !location.hash &&
      location.hostname !== "m.facebook.com" &&
      document.querySelector(
        `:is(nav,[role="navigation"],[role="complementary"]) a:is([href="${feedPath}"],[href="https://www.facebook.com${feedPath}"])`,
      ) &&
      !document.querySelector('[role="dialog"],[contenteditable="true"]:focus')
    ) {
      leaving = true;
      location.replace(feedPath);
      return;
    }
    const suggestions =
      /^(people you may know|suggested (groups|pages|friends|for you)|groups you might like|pages you may like|recommended for you)$/i;
    const promo = /^(sponsored|paid partnership|ad)$/i;
    const action = /^(follow|join|join group)$/i;
    const text = (el) =>
      (el.getAttribute("aria-label") || el.textContent).replaceAll("\u200b", "").trim();
    // Only inspect the outer post header. A friend's shared post can contain
    // its own Follow button, and "Follow" in the caption isn't a signal.
    const mobile = '[data-type="vscroller"] > [data-type="container"]';
    const desktop =
      '[role="feed"] > div, [role="feed"] > article, [role="feed"] > [role="article"], main > article, [role="main"] > article';
    for (const post of document.querySelectorAll(mobile + "," + desktop)) {
      if (
        post.closest('[role="dialog"],[role="navigation"]') ||
        post.parentElement.closest('article,[role="article"],[aria-posinset]')
      )
        continue;
      // Mobile puts the author and action in separate branches of the
      // first container. Later containers include captions and shared posts.
      if (post.matches(mobile) && post.firstElementChild?.matches('[data-type="container"]')) {
        // A tracking pixel may occupy its own container before the author row.
        let top = post.firstElementChild;
        if (
          top.firstElementChild?.matches("[data-tracking-image-id]:only-child") &&
          top.nextElementSibling?.matches('[data-type="container"]')
        )
          top = top.nextElementSibling;
        const title = top.querySelector('[data-type="text"]');
        // People cards each have their own heading below the shelf title.
        if (
          (title && suggestions.test(text(title))) ||
          [...top.querySelectorAll('[role="button"],[data-type="text"]')].some((el) => {
            if (el.closest('blockquote,article,[role="article"],[role="dialog"]')) return false;
            // Mobile timestamps append private-use icon glyphs and bidi marks.
            const label = text(el)
              .replace(/[\p{Co}\p{Cf}]/gu, "")
              .trim();
            return promo.test(label) || (action.test(label) && el.closest('[role="button"]'));
          })
        )
          hide.add(post);
        continue;
      }
      const heading = post.querySelector('h2,h3,h4,[role="heading"],header');
      if (heading?.parentElement.closest('blockquote,[data-ad-preview="message"]')) continue;
      if (heading && suggestions.test(text(heading))) {
        hide.add(post);
        continue;
      }
      const header = post.matches(mobile)
        ? post.querySelector('h2,h3,h4,[role="heading"],header,[data-type="text"]')
        : heading;
      if (!header) continue;
      const row =
        header.parentElement === post || header.matches("header") ? header : header.parentElement;
      if (row.querySelectorAll('h2,h3,h4,[role="heading"]').length > 1) continue;
      // The sponsorship label can replace the timestamp below the author.
      if (
        post.querySelector(
          '[aria-label="Sponsored" i]:not(blockquote *,[data-ad-preview="message"] *,[role="dialog"] *,article article *)',
        )
      ) {
        hide.add(post);
        continue;
      }
      const controls = row.querySelectorAll(
        'button,[role="button"],[role="link"],span,[aria-label]',
      );
      if (
        [...controls].some((el) => {
          if (el.closest('blockquote,[data-ad-preview="message"],[role="dialog"]')) return false;
          const label = text(el);
          return (
            promo.test(label) ||
            suggestions.test(label) ||
            (action.test(label) &&
              (el.matches('button,[role="button"],[role="link"]') || header.contains(el)))
          );
        }) ||
        promo.test(text(header)) ||
        suggestions.test(text(header))
      )
        hide.add(post);
    }
  }

  function filterFeed() {
    frame = undefined;
    const hide = new Set();
    if (site === "facebook" && observer && location.pathname === "/") {
      if (mode !== "off") facebookShelves(hide);
      if (followingOnly) facebookRecommendations(hide);
    }
    const main = site === "instagram" && document.querySelector("main");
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
    const active = followingOnly || (site === "facebook" && mode !== "off");
    if (active && location.pathname === "/") {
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
    if (!(video instanceof HTMLVideoElement) || video.paused) return;
    const style = document.documentElement?.dataset.still;
    if (leaving || (observer && video.closest("[data-still-suggestion]"))) {
      video.pause();
    } else if (style === "fb-strict") {
      if (
        video.closest(
          'article, main, [role="main"], [role="article"], [role="feed"], [data-type="vscroller"] [data-type="video"][data-video-id]',
        ) &&
        !video.closest('[role="dialog"]')
      )
        video.pause();
    } else if (
      style?.endsWith("-strict") &&
      video.closest("article, main, [data-testid=videoPlayer]")
    ) {
      video.pause();
    }
  }

  function update() {
    const root = document.documentElement;
    if (!root || !mode || leaving) return;
    const { style, redirect } = stillRules(site, mode, location.pathname, location.search);
    leaving = !!redirect;
    if (leaving) root.dataset.still = "leaving";
    else if (style) root.dataset.still = style;
    else root.removeAttribute("data-still");
    if (site === "instagram" || site === "facebook") syncFilter();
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
    const route = () =>
      site === "facebook" ? location.pathname + location.search : location.pathname;
    let path = route();
    function checkPath() {
      if (document.hidden || path === route()) return;
      path = route();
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
  const filterKey = site === "facebook" ? "facebookFollowingOnly" : "followingOnly";
  if (site === "facebook") {
    (globalThis.browser ?? globalThis.chrome).runtime?.onMessage?.addListener((message) => {
      if (!message?.refreshFacebookFilter) return;
      storage.local.get({ [filterKey]: false }).then((settings) => {
        followingOnly = settings[filterKey];
        update();
      });
    });
  }
  storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    const filter = (site === "instagram" || site === "facebook") && changes[filterKey];
    if (filter) followingOnly = filter.newValue === true;
    if (changes[site]) mode = changes[site].newValue ?? defaultMode;
    if (filter || changes[site]) update();
  });
  storage.local.get({ [site]: defaultMode, [filterKey]: false }).then((settings) => {
    followingOnly ??= settings[filterKey];
    mode ??= settings[site];
    update();
  });
})();
