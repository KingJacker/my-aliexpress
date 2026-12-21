// Keep these defaults in sync with DEFAULTS in content.js.
const DEFAULTS = { ads: "hide", sort: false, orders: true, bundle: true, badge: true, cart: true };

chrome.storage.local.get(DEFAULTS, (cfg) => {
  for (const [key, value] of Object.entries(cfg)) {
    const el = document.getElementById(key);
    if (!el) continue;
    if (el.type === "checkbox") el.checked = value;
    else el.value = value;
    el.addEventListener("change", () => {
      chrome.storage.local.set({ [key]: el.type === "checkbox" ? el.checked : el.value });
    });
  }
});
