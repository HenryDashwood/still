import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (name) => readFileSync(new URL("../extension/" + name, import.meta.url), "utf8");
test("Following only filters Instagram Home independently of video mode", async () => {
  const window = new Window({ url: "https://www.instagram.com/" });
  const { document, location } = window;
  const settings = { instagram: "off" };
  let change;
  const storage = {
    local: {
      get: async (defaults) => ({ ...defaults, ...settings }),
      set: async (values) => {
        Object.assign(settings, values);
        change(
          Object.fromEntries(Object.entries(values).map(([k, newValue]) => [k, { newValue }])),
          "local",
        );
      },
    },
    onChanged: {
      addListener: (fn) => {
        change = fn;
      },
    },
  };
  const context = {
    window,
    document,
    location,
    chrome: { storage },
    MutationObserver: window.MutationObserver,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  };
  try {
    document.body.innerHTML = `<main>
      <section><button>Stories</button></section>
      <div><div><span dir="auto">Suggested for you</span></div><button>Follow</button></div>
      <section id="feed">
        <article id="friend"><header><a href="/a">Author</a></header><span>Sponsored</span><button>Follow</button></article>
        <article id="ad"><header><a href="/b">Author</a><span>Sponsored</span></header></article>
        <article id="suggestion"><div><a href="/c">Author</a><div role="button">Follow</div><div aria-label="More Options"></div></div></article>
        <div><span dir="auto">You've completely caught up</span><h3>Suggested posts</h3></div>
        <article id="later">Unlabelled post</article>
      </section>
    </main>`;
    const filtered = () =>
      [...document.querySelectorAll("[data-still-suggestion]")].map((el) => el.id || el.tagName);
    runInNewContext(read("rules.js") + "\n" + read("content.js"), context);
    await Bun.sleep(0);
    expect(filtered()).toEqual([]);
    await storage.local.set({ followingOnly: true });
    const expected = ["DIV", "ad", "suggestion", "H3", "later"];
    expect(filtered()).toEqual(expected);
    expect(document.documentElement.dataset.still).toBeUndefined();
    document
      .querySelector("#feed")
      .insertAdjacentHTML("beforeend", '<article id="more">More</article>');
    await Bun.sleep(0);
    await new Promise((resolve) => window.requestAnimationFrame(resolve));
    expect(filtered()).toEqual([...expected, "more"]);
    await storage.local.set({ instagram: "strict" });
    expect(document.documentElement.dataset.still).toBe("ig-strict");
    for (const path of [
      "/profile/",
      "/direct/inbox/",
      "/explore/",
      "/stories/person/",
      "/p/abc/",
      "/",
    ]) {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new window.Event("popstate"));
      expect(filtered()).toEqual(path === "/" ? [...expected, "more"] : []);
    }
    await storage.local.set({ followingOnly: false });
    expect(filtered()).toEqual([]);
    expect(settings.instagram).toBe("strict");
  } finally {
    await window.happyDOM.abort();
    window.close();
  }
});

test("Instagram switch persists separately from video choices", async () => {
  const window = new Window();
  const { document } = window;
  const settings = {};
  const storage = {
    local: {
      get: async (d) => ({ ...d, ...settings }),
      set: async (values) => Object.assign(settings, values),
    },
  };
  async function open() {
    document.body.innerHTML = read("popup.html").split("<body>")[1].split("</body>")[0];
    runInNewContext(read("popup.js"), { window, document, browser: { storage } });
    await Bun.sleep(0);
    return document.querySelector("#following");
  }
  try {
    const toggle = await open();
    expect(document.querySelector("#youtube span").textContent.trim()).toBe("Hide Shorts");
    expect(document.querySelectorAll("#youtube button")).toHaveLength(2);
    expect(document.querySelector("#facebook span").textContent.trim()).toBe("Reels and Watch");
    expect(toggle.checked).toBe(false);
    toggle.click();
    await Bun.sleep(0);
    expect(settings).toEqual({ followingOnly: true });
    document.querySelector('#instagram [data-mode="off"]').click();
    await Bun.sleep(0);
    expect(settings).toEqual({ followingOnly: true, instagram: "off" });
    document.querySelector('#youtube [data-mode="off"]').click();
    await Bun.sleep(0);
    expect(settings).toEqual({ followingOnly: true, instagram: "off", youtube: "off" });
    document.querySelector('#facebook [data-mode="strict"]').click();
    await Bun.sleep(0);
    expect(settings.facebook).toBe("strict");
    const friends = document.querySelector("#facebook input");
    expect(friends.checked).toBe(false);
    friends.click();
    await Bun.sleep(0);
    expect(settings.facebookFollowingOnly).toBe(true);
    expect(settings.facebook).toBe("strict");
    expect((await open()).checked).toBe(true);
    expect(document.querySelector("#facebook input").checked).toBe(true);
    document.querySelector("#facebook input").click();
    await Bun.sleep(0);
    expect(settings.facebookFollowingOnly).toBe(false);
    expect(settings.followingOnly).toBe(true);
    expect(document.querySelector("#facebook span").textContent.trim()).toBe(
      "Also hide inline videos",
    );
    expect(document.querySelector("#youtube span").textContent.trim()).toBe("Off");
    expect(document.querySelector("#x span").textContent.trim()).toBe("Video viewer only");
  } finally {
    window.close();
  }
});

for (const mode of ["x-strict", "ig-strict", "ig-viewer", "x-viewer", ""]) {
  test("Mobile media frames preserve text and photos in " + (mode || "off"), async () => {
    const window = new Window();
    const { document } = window;
    try {
      document.documentElement.dataset.still = mode;
      document.head.innerHTML = "<style>" + read("feed.css").replace(/\s+/g, " ") + "</style>";
      const box = (id, media) =>
        `<div id="${id}"><div><div><div style="padding-bottom: 56%"></div><div>${media}</div></div></div></div>`;
      document.body.innerHTML = `<main><article>
      <p id="text">Caption</p>
      ${box("player", '<div><div data-testid="videoPlayer"><video></video></div></div>')}
      ${box("photo", "<img>")}
      <div id="reel" style="padding-bottom: 125%"><video></video><button>Play</button></div>
      </article><article><ul><li><div id="slide" style="padding-bottom: 100%"><video></video></div></li><li><img></li></ul>
    </article></main>`;
      const hidden = (id) =>
        window.getComputedStyle(document.getElementById(id)).display === "none";
      expect(hidden("player"), mode).toBe(mode === "x-strict");
      expect(hidden("reel"), mode).toBe(mode === "ig-strict");
      for (const id of ["text", "photo", "slide"]) expect(hidden(id), id).toBe(false);
    } finally {
      await window.happyDOM.close();
    }
  });
}
