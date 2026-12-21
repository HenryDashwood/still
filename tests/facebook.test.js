import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import manifest from "../extension/manifest.json";

const read = (name) => readFileSync(new URL("../extension/" + name, import.meta.url), "utf8");
const rules = runInNewContext(read("rules.js") + "\nstillRules", { URLSearchParams });
test("Facebook redirects viewers but keeps direct Watch videos and private surfaces", () => {
  for (const mode of ["viewer", "strict"]) {
    for (const path of ["/reel/", "/reels", "/reel/123/", "/reels/123", "/watch", "/watch/"]) {
      expect(rules("facebook", mode, path, "?ref=tab")).toEqual({ redirect: "/" });
      expect(rules("facebook", "off", path)).toEqual({});
    }
    for (const path of [
      "/messages/t/12",
      "/marketplace/",
      "/stories/12",
      "/reels/create/",
      "/settings",
      "/login/",
    ])
      expect(rules("facebook", mode, path)).toEqual({});
    expect(rules("facebook", mode, "/watch/", "?ref=tab&v=42")).toEqual({});
    for (const path of ["/", "/watch/live/", "/person/reels/", "/groups/42", "/watchlist"])
      expect(rules("facebook", mode, path).redirect).toBeUndefined();
  }
});

for (const host of ["facebook.com", "m.facebook.com", "www.facebook.com"]) {
  test(
    host + " handles newly playing videos, settings and same-page Watch navigation",
    async () => {
      const script = manifest.content_scripts[0];
      expect(script.matches).toContain("https://" + host + "/*");
      const window = new Window({ url: "https://" + host + "/" });
      const { document, HTMLVideoElement } = window;
      const redirects = [];
      const location = {
        hostname: host,
        pathname: "/",
        search: "",
        replace: (target) => redirects.push(target),
      };
      let change, check;
      const browser = {
        storage: {
          local: { get: async (defaults) => defaults },
          onChanged: { addListener: (fn) => (change = fn) },
        },
      };
      try {
        window.setInterval = (fn) => {
          check = fn;
        };
        runInNewContext(script.js.map(read).join("\n"), {
          window,
          document,
          location,
          browser,
          HTMLVideoElement,
          MutationObserver: window.MutationObserver,
          requestAnimationFrame: window.requestAnimationFrame.bind(window),
          cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
          URLSearchParams,
        });
        await Bun.sleep(0);
        const set = (mode) => change({ facebook: { newValue: mode } }, "local");
        const add = (parent) => {
          const video = parent.appendChild(document.createElement("video"));
          Object.defineProperty(video, "paused", { value: false, writable: true });
          video.pause = () => {
            video.paused = true;
          };
          video.dispatchEvent(new window.Event("playing"));
          return video;
        };
        document.body.innerHTML =
          '<div role="feed"><div role="article"></div><div role="dialog"></div></div>';
        const post = document.querySelector('[role="article"]');
        const feed = document.querySelector('[role="feed"]');
        feed.insertAdjacentHTML(
          "beforeend",
          `
          <section><h3>Stories</h3><div role="grid" aria-label="Stories"></div></section>
          <section id="carousel"><div><h3 id="reels">Reels</h3></div>
            <div><div role="grid" aria-labelledby="reels"><div role="gridcell" aria-label="Reel by A"></div></div></div>
          </section>
          <div data-type="vscroller">
            <div data-type="container" id="mobile"><div><div><h2><span>Reels</span></h2></div><div></div></div></div>
            <div data-type="container"><div><h2>Stories</h2></div><div></div></div>
          </div>
          <article><h3>Reels</h3><p>Shared text</p></article>`,
        );
        const carousel = document.getElementById("carousel");
        const mobile = document.getElementById("mobile");
        const hidden = () => [...document.querySelectorAll("[data-still-suggestion]")];
        await Bun.sleep(0);
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
        expect(hidden()).toEqual([carousel, mobile]);
        expect(add(carousel).paused).toBe(true);
        const scroller = mobile.parentElement;
        const player = scroller.appendChild(document.createElement("div"));
        player.dataset.type = "video";
        player.dataset.videoId = "42";
        const playing = add(player);
        expect(playing.paused).toBe(false);
        const inline = add(post);
        expect(inline.paused).toBe(false);
        set("strict");
        expect(hidden()).toEqual([carousel, mobile]);
        expect(inline.paused).toBe(true);
        expect(playing.paused).toBe(true);
        expect(add(player).paused).toBe(true);
        expect(add(post).paused).toBe(true);
        expect(add(document.querySelector('[role="dialog"]')).paused).toBe(false);
        set("off");
        expect(hidden()).toEqual([]);
        set("viewer");
        expect(hidden()).toEqual([carousel, mobile]);
        mobile.querySelector("span").textContent = "Stories";
        await Bun.sleep(0);
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
        expect(hidden()).toEqual([carousel]);
        location.pathname = "/messages/";
        check();
        expect(hidden()).toEqual([]);
        set("off");
        expect(add(post).paused).toBe(false);
        location.pathname = "/reel/42";
        check();
        expect(redirects).toEqual([]);
        location.pathname = "/watch/";
        location.search = "?v=123";
        check();
        set("viewer");
        expect(redirects).toEqual([]);
        location.search = "?ref=tab";
        check();
        expect(redirects).toEqual(["/"]);
        expect(add(post).paused).toBe(true);
      } finally {
        await window.happyDOM.close();
      }
    },
  );
}

// happy-dom caches computed video styles, so start with a fresh page per mode.
for (const mode of ["viewer", "strict", "off"]) {
  test("Facebook feed shortcuts and inline player visibility in " + mode, async () => {
    const window = new Window();
    const { document } = window;
    try {
      document.head.innerHTML = "<style>" + read("feed.css").replace(/\s+/g, " ") + "</style>";
      document.body.innerHTML = `
 <div role="tablist" data-mcomponent="MContainer">
 <div role="tab" id="home" aria-label="Home feed"></div>
 <div role="tab" id="reelTab" aria-label="Reels, 15 new"></div>
 <div role="tab" id="friends" aria-label="Friends"></div></div>
 <div role="tablist" data-mcomponent="MContainer"><div role="tab" id="profileTab" aria-label="Reels"></div></div>
 <nav><a id="reels" href="https://www.facebook.com/reels/">Reels</a>
 <a id="top" href="/reel/">Reels</a><a id="side" href="https://www.facebook.com/reel/">Reels</a>
 <ul><li id="topSlot"><div><a id="topTab" href="/reel/?s=tab">Reels</a></div></li>
 <li id="sideSlot"><div><a id="sideTab" href="https://www.facebook.com/reel/?s=tab">Reels</a></div></li></ul>
 <a id="watch" href="/watch/">Watch</a>
 <a id="profile" href="/someone/reels/">Profile</a>
 <a id="single" href="/watch/?v=42">Video</a></nav>
 <section id="shelf" role="region" aria-label="Reels"><a href="/reel/123/">Clip</a></section>
 <div role="main"><a id="link" href="/reels/">Shared</a>
 <video id="inline"></video></div>
 <div data-type="vscroller"><div data-type="container" style="height:674px">
 <div data-type="container" id="caption">Caption</div>
 <div data-type="container" id="slot" style="height:514px"><div><div data-type="video" data-video-id="42" id="player"></div></div></div>
 <div data-type="video" data-video-id="44" id="directPlayer"></div><div role="dialog"><div data-type="video" data-video-id="43" id="modal"></div></div>
 </div></div>`;
      document.documentElement.dataset.still = mode === "off" ? "" : "fb-" + mode;
      const hidden = (id) =>
        window.getComputedStyle(document.getElementById(id)).display === "none";
      for (const id of [
        "reelTab",
        "reels",
        "top",
        "side",
        "topTab",
        "sideTab",
        "topSlot",
        "sideSlot",
        "watch",
        "shelf",
      ])
        expect(hidden(id), id).toBe(mode !== "off");
      for (const id of ["link", "profile", "single", "home", "friends", "profileTab"])
        expect(hidden(id), id).toBe(false);
      expect(hidden("inline")).toBe(mode === "strict");
      expect(hidden("directPlayer")).toBe(mode === "strict");
      expect(hidden("slot")).toBe(mode === "strict");
      expect(hidden("caption")).toBe(false);
      expect(hidden("modal")).toBe(false);
    } finally {
      await window.happyDOM.close();
    }
  });
}

for (const host of ["www.facebook.com", "m.facebook.com"]) {
  test(
    host + " filters recommendations independently and preserves shares and other routes",
    async () => {
      const window = new Window({ url: "https://" + host + "/" });
      const { document, HTMLVideoElement } = window;
      const redirects = [];
      const location = {
        hostname: host,
        pathname: "/",
        search: "",
        replace: (url) => redirects.push(url),
      };
      let change, check;
      const browser = {
        storage: {
          local: {
            get: async (defaults) => ({ ...defaults, facebook: "off", followingOnly: true }),
          },
          onChanged: { addListener: (fn) => (change = fn) },
        },
      };
      const toggle = (value) => change({ facebookFollowingOnly: { newValue: value } }, "local");
      const hidden = () =>
        [...document.querySelectorAll("[data-still-suggestion]")].map((el) => el.id);
      try {
        window.setInterval = (fn) => (check = fn);
        document.body.innerHTML = `
 <div role="feed">
 <article><header>Friend</header><p>Follow</p>
 <article><header>Shared Page<button>Follow</button></header></article></article>
 <article><header>Joined group</header><button>Join</button></article>
 <article id="suggested"><header><span>Suggested for you</span></header></article>
 <article id="ad"><header>Shop<a aria-label="Sponsored"></a></header></article>
 <div id="groups"><h3>Suggested groups</h3></div>
 <div id="new"><h4>Author<button>Follow</button></h4></div>
 <article role="dialog"><header><button>Follow</button></header></article>
 </div>
 <div data-type="vscroller">
 <div data-type="container" id="cards"><div data-type="container">
   <div data-type="text"><span>People you may know</span></div><h3>A</h3><h3>B</h3>
 </div></div>
 <div data-type="container" id="page"><div data-type="container">
   <div data-type="text">Page</div><div role="button" data-type="text"><span>Follow</span></div>
 </div></div>
 <div data-type="container" id="group"><div data-type="container">
   <div data-type="text">Group</div><div role="button"><div data-type="text"><span>Join</span></div></div>
 </div></div>
 <div data-type="container"><div data-type="container"><div data-type="text">Friend</div></div>
   <div data-type="container"><div role="button" data-type="text">Follow</div></div>
 </div>
 <div data-type="container" id="mobileAd">
   <div data-type="container"><div data-tracking-image-id="1"></div></div>
   <div data-type="container"><div data-type="text">Page</div><div data-type="text">Ad\u{f078b}\u{f17e1}</div></div>
 </div>
 <div data-type="container" id="mobileSponsor">
   <div data-type="container"><div data-type="text">\u200eSponsored\u200e</div></div>
 </div>
 <div data-type="container" id="friend">
   <div data-type="container"><div data-type="text">Adam</div></div>
   <div data-type="container"><div data-type="text">Ad</div></div>
 </div>
 <div data-type="container" id="people"><h2>People you may know</h2></div>
 <div data-type="container" id="join"><div data-type="text">Group <span>Join</span></div></div>
 <div data-type="container"><div><h2>Reels</h2></div><div></div></div>
 </div>`;
        runInNewContext(manifest.content_scripts[0].js.map(read).join("\n"), {
          window,
          document,
          location,
          browser,
          HTMLVideoElement,
          URLSearchParams,
          MutationObserver: window.MutationObserver,
          requestAnimationFrame: window.requestAnimationFrame.bind(window),
          cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
        });
        await Bun.sleep(0);
        expect(hidden()).toEqual([]);
        toggle(true);
        const expected = [
          "suggested",
          "ad",
          "groups",
          "new",
          "cards",
          "page",
          "group",
          "mobileAd",
          "mobileSponsor",
          "people",
          "join",
        ];
        expect(hidden()).toEqual(expected);
        expect(document.documentElement.dataset.still).toBeUndefined();
        document.querySelector("#new button").textContent = "Following";
        await Bun.sleep(0);
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
        expect(hidden()).toEqual(expected.filter((id) => id !== "new"));
        for (const path of ["/messages/", "/groups/123/", "/someone/", "/marketplace/"]) {
          location.pathname = path;
          check();
          expect(hidden()).toEqual([]);
        }
        location.pathname = "/";
        check();
        toggle(false);
        expect(hidden()).toEqual([]);
        document.body.insertAdjacentHTML(
          "afterbegin",
          '<nav><a href="/?filter=all&amp;sk=h_chr">Feeds</a></nav>',
        );
        toggle(true);
        expect(redirects).toEqual([]); // Don't navigate away from a dialog.
        document.querySelector('[role="dialog"]').remove();
        for (const search of [
          "?filter=all&sk=h_chr",
          "?filter=friends&sk=h_chr",
          "?story_fbid=123",
        ]) {
          location.search = search;
          check();
          toggle(true);
          expect(redirects).toEqual([]);
        }
        location.search = "";
        check();
        expect(redirects).toEqual(host.startsWith("m.") ? [] : ["/?filter=all&sk=h_chr"]);
      } finally {
        await window.happyDOM.close();
      }
    },
  );
}
