// Keep these defaults in sync with DEFAULTS in content.js.
const DEFAULTS = { ads: "hide", sort: false, orders: true, bundle: true, badge: true, cart: true, seen: true, skip: "off" };

const set = (patch) => chrome.storage.local.set(patch);

chrome.storage.local.get({ ...DEFAULTS, storeCache: {} }, (cfg) => {
  // Switches
  for (const key of Object.keys(DEFAULTS)) {
    const el = document.getElementById(key);
    if (el?.type !== "checkbox") continue;
    el.checked = cfg[key];
    el.addEventListener("change", () => set({ [key]: el.checked }));
  }

  // Segmented controls (ads, skip)
  for (const seg of document.querySelectorAll(".seg")) {
    const key = seg.id;
    const paint = (value) =>
      seg.querySelectorAll("button").forEach((b) => {
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(b.dataset.v === value));
      });
    paint(cfg[key]);
    seg.addEventListener("click", (ev) => {
      const v = ev.target.closest("button")?.dataset.v;
      if (!v) return;
      paint(v);
      set({ [key]: v });
    });
  }

  // Remembered stores
  const count = document.getElementById("storeCount");
  const clear = document.getElementById("clear");
  const showCount = (n) => {
    count.textContent = `${n} store${n === 1 ? "" : "s"} remembered`;
    clear.hidden = n === 0;
  };
  showCount(Object.keys(cfg.storeCache || {}).length);
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("ready")));
  clear.addEventListener("click", () => {
    if (!clear.classList.contains("confirm")) {
      clear.classList.add("confirm");
      clear.textContent = "Click again to clear";
      return;
    }
    set({ storeCache: {}, itemStores: {} });
    clear.classList.remove("confirm");
    clear.textContent = "Clear";
    showCount(0);
  });
});

document.getElementById("version").textContent = "v" + chrome.runtime.getManifest().version + " on GitHub";
