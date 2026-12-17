import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (name) => readFileSync(new URL("../extension/" + name, import.meta.url), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const scripts = manifest.content_scripts[0].js.map(read).join("\n");

for (const [site, path, target] of [
  ["instagram", "/reels/", "/"],
  ["instagram", "/reel/abc/", "/"],
  ["instagram", "/reels/abc/", "/"],
  ["x", "/i/videos", "/home"],
  ["x", "/i/immersive", "/home"],
  ["x", "/person/status/123/video/1", "/person/status/123"],
  ["x", "/i/web/status/123/video/2", "/i/web/status/123"],
]) {
  test(path, () => {
    const rules = runInNewContext(read("rules.js") + "\nstillRules");
    for (const mode of ["viewer", "strict"]) {
      expect(rules(site, mode, path).redirect).toBe(target);
      expect(rules(site, mode, target).redirect).toBeUndefined();
    }
    expect(rules(site, "off", path)).toEqual({});
  });
}

for (const [api, site, hostname, feed, exception, viewer] of [
  ["browser", "instagram", "www.instagram.com", "ig", "/direct/inbox/", "/reels/"],
  ["chrome", "x", "mobile.x.com", "x", "/i/chat", "/i/videos"],
]) {
  test(api + " storage, mode changes and same-page navigation", async () => {
    const dataset = {},
      events = {},
      redirects = [];
    const on = (name, callback) => {
      events[name] = callback;
    };
    const location = { hostname, pathname: "/", replace: (target) => redirects.push(target) };
    const context = {
      location,
      document: {
        documentElement: {
          dataset,
          removeAttribute: () => {
            delete dataset.still;
          },
        },
        addEventListener: on,
        querySelectorAll: () => [],
      },
      window: {
        addEventListener: on,
        navigation: api === "chrome" ? { addEventListener: on } : undefined,
        setInterval: (callback) => on("interval", callback),
      },
      [api]: {
        storage: {
          local: { get: async (defaults) => defaults },
          onChanged: { addListener: (callback) => on("change", callback) },
        },
      },
    };
    runInNewContext(scripts, context);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(dataset.still).toBe(feed + "-viewer");
    events.change({ [site]: { newValue: "strict" } }, "local");
    expect(dataset.still).toBe(feed + "-strict");
    const navigate = events.interval ?? events.currententrychange;
    location.pathname = exception;
    navigate();
    expect(dataset.still).toBeUndefined();
    location.pathname = viewer;
    navigate();
    expect(redirects).toHaveLength(1);
  });
}

test("X mobile mediaViewer locks only the selected clip", async () => {
  const path = "/person/status/123/mediaViewer";
  const rules = runInNewContext(read("rules.js") + "\nstillRules");
  expect(rules("x", "viewer", path)).toEqual({ style: "x-single" });
  expect(rules("x", "strict", path)).toEqual({ redirect: "/person/status/123" });
  expect(rules("x", "off", path)).toEqual({});
  expect(rules("x", "viewer", "/person/status/123/photo/1")).toEqual({ style: "x-viewer" });
  const listeners = {};
  const on = (name, callback) => {
    listeners[name] = callback;
  };
  const location = { hostname: "x.com", pathname: "/home" };
  const root = {
    dataset: {},
    removeAttribute: () => {
      delete root.dataset.still;
    },
  };
  runInNewContext(scripts, {
    location,
    window: {
      addEventListener: on,
      navigation: { addEventListener: on },
      setInterval: (cb) => on("timer", cb),
    },
    document: { documentElement: root, addEventListener: on, querySelectorAll: () => [] },
    browser: {
      storage: {
        local: { get: async (d) => d },
        onChanged: { addListener: (cb) => on("change", cb) },
      },
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  function swipe(x, y) {
    let blocked = false;
    listeners.touchstart({ touches: [{ clientX: 0, clientY: 0 }] });
    listeners.touchmove({
      touches: [{ clientX: x, clientY: y }],
      cancelable: true,
      preventDefault() {
        blocked = true;
      },
      stopImmediatePropagation() {},
    });
    return blocked;
  }
  expect(swipe(0, 100)).toBe(false);
  location.pathname = path;
  listeners.timer();
  expect(swipe(0, 100)).toBe(true);
  expect(swipe(0, -100)).toBe(true);
  expect(swipe(100, 5)).toBe(false);
  location.pathname = "/person/status/123";
  listeners.currententrychange();
  expect(swipe(0, 100)).toBe(false);
  location.pathname = path;
  listeners.currententrychange();
  listeners.change({ x: { newValue: "off" } }, "local");
  expect(swipe(0, 100)).toBe(false);
});

for (const api of ["browser", "chrome"]) {
  test(
    api + " X fullscreen prevents automatic advance, including before Safari route sync",
    async () => {
      const window = new Window({ url: "https://x.com/home" });
      const { document, HTMLVideoElement } = window;
      let change;
      const location = { hostname: "x.com", pathname: "/home" };
      try {
        runInNewContext(scripts, {
          document,
          window,
          HTMLVideoElement,
          location,
          [api]: {
            storage: {
              local: { get: async (defaults) => defaults },
              onChanged: { addListener: (cb) => (change = cb) },
            },
          },
        });
        await Bun.sleep(0);
        const video = document.body.appendChild(document.createElement("video"));
        const seen = [];
        for (const type of ["timeupdate", "pause", "ended", "play"])
          video.addEventListener(type, () => seen.push(type));
        const fire = (type) => video.dispatchEvent(new window.Event(type));
        location.pathname = "/person/status/123/mediaViewer";
        Object.defineProperty(video, "ended", { value: false, writable: true });
        fire("timeupdate");
        video.ended = true;
        fire("timeupdate");
        fire("pause");
        fire("ended");
        video.ended = false;
        fire("play");
        expect(seen).toEqual(["timeupdate", "pause", "play"]);
        location.pathname = "/home";
        fire("ended");
        location.pathname = "/person/status/123/mediaViewer";
        change({ x: { newValue: "off" } }, "local");
        fire("ended");
        expect(seen).toEqual(["timeupdate", "pause", "play", "ended", "ended"]);
      } finally {
        await window.happyDOM.close();
      }
    },
  );
}

test("YouTube sends Shorts to Home and preserves regular pages", () => {
  const rules = runInNewContext(read("rules.js") + "\nstillRules");
  for (const path of ["/shorts", "/shorts/", "/shorts/abc-d_12345/"]) {
    expect(rules("youtube", "strict", path)).toEqual({ redirect: "/" });
    expect(rules("youtube", "viewer", path)).toEqual({ redirect: "/" });
    expect(rules("youtube", "off", path)).toEqual({});
  }
  for (const path of ["/", "/watch", "/@creator/shorts", "/results", "/playlist", "/embed/abc"]) {
    expect(rules("youtube", "strict", path)).toEqual({ style: "yt-hide" });
  }
});

for (const hostname of ["www.youtube.com", "m.youtube.com", "youtube.com"]) {
  test(hostname + " responds to changes and same-tab Shorts navigation", async () => {
    expect(manifest.content_scripts[0].matches).toContain("https://" + hostname + "/*");
    const events = {};
    const on = (name, callback) => {
      events[name] = callback;
    };
    const dataset = {};
    const redirects = [];
    const location = { hostname, pathname: "/watch", replace: (url) => redirects.push(url) };
    class HTMLVideoElement {
      paused = false;
      closest() {
        return true;
      }
      pause() {
        this.paused = true;
      }
    }
    const video = new HTMLVideoElement();
    runInNewContext(scripts, {
      HTMLVideoElement,
      location,
      document: {
        documentElement: {
          dataset,
          removeAttribute: () => {
            delete dataset.still;
          },
        },
        addEventListener: on,
        querySelectorAll: () => [video],
      },
      window: { addEventListener: on, navigation: { addEventListener: on } },
      chrome: {
        storage: {
          local: { get: async (defaults) => ({ ...defaults, x: "off" }) },
          onChanged: { addListener: (fn) => on("change", fn) },
        },
      },
    });
    await Bun.sleep(0);
    const change = (newValue) => events.change({ youtube: { newValue } }, "local");
    expect(dataset.still).toBe("yt-hide");
    expect(video.paused).toBe(false);
    change("off");
    expect(dataset.still).toBeUndefined();
    location.pathname = "/shorts/abc-d_12345";
    events["yt-navigate-finish"]();
    expect(redirects).toEqual([]);
    change("strict");
    events.currententrychange();
    expect(redirects).toEqual(["/"]);
    expect(video.paused).toBe(true);
  });
}

for (const mode of ["yt-hide", "off"]) {
  test("YouTube shelf visibility in " + mode, () => {
    const window = new Window();
    const { document } = window;
    try {
      // happy-dom skips rules with multiline functional selectors.
      document.head.innerHTML = "<style>" + read("feed.css").replace(/\s+/g, " ") + "</style>";
      const short =
        '<ytm-shorts-lockup-view-model-v2><a href="/shorts/id">Clip</a></ytm-shorts-lockup-view-model-v2>';
      document.body.innerHTML = `
      <ytm-pivot-bar-item-renderer id="mobileShorts"><div role="tab" class="pivot-shorts"></div></ytm-pivot-bar-item-renderer>
      <ytm-pivot-bar-item-renderer id="mobileHome"><div role="tab" class="pivot-w2w"></div></ytm-pivot-bar-item-renderer>
      <ytd-guide-entry-renderer id="guide"><a title="Shorts"></a></ytd-guide-entry-renderer>
      <ytd-rich-section-renderer id="home"><ytd-rich-shelf-renderer is-shorts>${short}</ytd-rich-shelf-renderer></ytd-rich-section-renderer>
      <grid-shelf-view-model id="mobileSearch">
        <div><ytm-shorts-lockup-view-model><a href="/shorts/id">Clip</a></ytm-shorts-lockup-view-model></div>
        <div class="ytGridShelfViewModelGridShelfBottomButtonContainer"></div>
      </grid-shelf-view-model>
      <grid-shelf-view-model id="mobileMixed">
        <ytm-shorts-lockup-view-model></ytm-shorts-lockup-view-model><a href="/watch?v=id">Video</a>
      </grid-shelf-view-model>
      <grid-shelf-view-model id="search">${short}</grid-shelf-view-model>
      <grid-shelf-view-model id="mixed">${short}<a href="/watch?v=id">Video</a></grid-shelf-view-model>
      <main><video id="regular"></video></main>`;
      if (mode !== "off") document.documentElement.dataset.still = mode;
      const hidden = (id) =>
        window.getComputedStyle(document.getElementById(id)).display === "none";
      expect(hidden("mobileShorts")).toBe(mode === "yt-hide");
      expect(hidden("mobileHome")).toBe(false);
      expect(hidden("mobileSearch")).toBe(mode === "yt-hide");
      expect(hidden("mobileMixed")).toBe(false);
      expect(hidden("guide")).toBe(mode !== "off");
      expect(hidden("home")).toBe(mode === "yt-hide");
      expect(hidden("search")).toBe(mode === "yt-hide");
      expect(hidden("mixed")).toBe(false);
      expect(hidden("regular")).toBe(false);
    } finally {
      window.close();
    }
  });
}
