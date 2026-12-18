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
  const api = globalThis.browser ?? globalThis.chrome;
  const storage = api.storage.local;
  const saved = await storage.get({
    facebook: "viewer",
    instagram: "viewer",
    x: "viewer",
    youtube: "strict",
    followingOnly: false,
    facebookFollowingOnly: false,
  });
  if (saved.youtube === "viewer") saved.youtube = "strict";
  for (const toggle of document.querySelectorAll('input[role="switch"]')) {
    toggle.checked = saved[toggle.name];
    toggle.disabled = false;
    toggle.onchange = async () => {
      toggle.disabled = true;
      alertBox.textContent = "";
      try {
        await storage.set({ [toggle.name]: toggle.checked });
        // Mobile Safari can miss storage events while its popup is open.
        if (toggle.name === "facebookFollowingOnly" && api.tabs) {
          api.tabs
            .query({ active: true, currentWindow: true })
            .then(([tab]) => tab && api.tabs.sendMessage(tab.id, { refreshFacebookFilter: true }))
            .catch(() => {}); // The active tab may not run Still.
        }
      } catch {
        toggle.checked = !toggle.checked;
        alertBox.textContent = "Couldn’t save this change. Try again.";
      } finally {
        toggle.disabled = false;
      }
    };
  }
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
