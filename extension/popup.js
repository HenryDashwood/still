document.querySelector("header button").onclick = () => window.close();
const alertBox = document.querySelector('[role="alert"]');

function collapse(group) {
  group.open = false;
  group.querySelector("summary").focus();
}

document.addEventListener("keydown", (event) => {
  const open = document.querySelector("details[open]");
  if (event.key === "Escape" && open) {
    event.preventDefault();
    collapse(open);
  }
});

async function init() {
  const storage = (globalThis.browser ?? globalThis.chrome).storage.local;
  const saved = await storage.get({
    facebook: "viewer",
    instagram: "viewer",
    x: "viewer",
    youtube: "strict",
    followingOnly: false,
  });
  if (saved.youtube === "viewer") saved.youtube = "strict";
  const following = document.querySelector("#following");
  following.checked = saved.followingOnly;
  following.disabled = false;
  following.onchange = async () => {
    following.disabled = true;
    alertBox.textContent = "";
    try {
      await storage.set({ followingOnly: following.checked });
    } catch {
      following.checked = !following.checked;
      alertBox.textContent = "Couldn’t save this change. Try again.";
    } finally {
      following.disabled = false;
    }
  };
  for (const group of document.querySelectorAll("details")) {
    const buttons = [...group.querySelectorAll("button")];
    function render(mode) {
      for (const button of buttons) {
        const active = button.dataset.mode === mode;
        button.setAttribute("aria-pressed", String(active));
        if (active) group.querySelector("span").textContent = button.textContent;
      }
    }
    render(saved[group.id]);
    for (const button of buttons) {
      button.disabled = false;
      button.onclick = async () => {
        alertBox.textContent = "";
        const mode = button.dataset.mode;
        try {
          await storage.set({ [group.id]: mode });
          render(mode);
          collapse(group);
        } catch {
          alertBox.textContent = "Couldn’t save this change. Try again.";
        }
      };
    }
  }
}
init().catch(() => {
  alertBox.textContent = "Couldn’t load settings. Reopen Still to try again.";
});
