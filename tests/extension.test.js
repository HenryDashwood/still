import { expect, test } from "bun:test";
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
