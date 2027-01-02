// AliExport: collects the product data from an AliExpress item page and
// hands it to sheet.html. Reads only what the page already shows; makes no
// network requests of its own.
(() => {
  "use strict";

  const MIN_IMAGE_WIDTH = 300; // description images narrower than this are icons or tiles
  const SHEETS_MAX = 10; // stored sheets kept in chrome.storage.local
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");

  function itemId() {
    const m = location.pathname.match(/\/item\/(\d+)\.html/);
    return m ? m[1] : null;
  }

  // "…/kf/Sabc.jpg_220x220q75.jpg_.avif" or "…Sabc.jpg?has_lang=1&ver=2_220x…"
  // -> "…/kf/Sabc.jpg" (full size)
  function fullImage(src) {
    const m = String(src || "").match(/^(https?:\/\/[^?#]*?\.(?:jpe?g|png|webp|gif))/i);
    return m ? m[1] : src;
  }

  function title() {
    return text(document.querySelector('h1[data-pl="product-title"]') || document.querySelector("h1"));
  }

  function store() {
    const links = document.querySelectorAll('[class*="store-detail"] a[href*="/store/"], [class*="store-info"] a[href*="/store/"]');
    for (const a of links) {
      const name = text(a);
      if (name && name.length < 120) return { name, url: a.href.split("?")[0] };
    }
    return null;
  }

  function gallery() {
    const seen = new Set();
    const out = [];
    for (const img of document.querySelectorAll('[class*="slider--img"] img')) {
      const src = fullImage(img.currentSrc || img.src);
      if (src && !seen.has(src)) {
        seen.add(src);
        out.push(src);
      }
    }
    if (!out.length) {
      const main = document.querySelector('[class*="magnifier--image"]');
      if (main) out.push(fullImage(main.src));
    }
    return out;
  }

  function variants() {
    const out = [];
    for (const prop of document.querySelectorAll('[class*="sku-item--property"]')) {
      const head = text(prop.querySelector('[class*="sku-item--title"]'));
      const name = head.split(/[:：]/)[0].trim();
      const options = [];
      for (const o of prop.querySelectorAll('[class*="sku-item--image"], [class*="sku-item--text"]')) {
        const img = o.querySelector("img");
        const label = (img && img.alt) || text(o);
        if (!label) continue;
        options.push({
          label,
          selected: /selected/.test(o.className),
          img: img ? fullImage(img.src) : null,
        });
      }
      if (name || options.length) out.push({ name, options });
    }
    return out;
  }

  function readSpecs(box) {
    return [...box.querySelectorAll('[class*="specification--prop"]')].map((p) => ({
      name: text(p.querySelector('[class*="specification--title"]')),
      value: text(p.querySelector('[class*="specification--desc"]')),
    })).filter((s) => s.name || s.value);
  }

  // The list shows about half the rows until "Show more" is clicked. The
  // button toggles, so click it back if a click made the list shorter.
  async function specs() {
    const box = document.querySelector("#nav-specification");
    if (!box) return [];
    let rows = readSpecs(box);
    const btn = box.querySelector('[class*="specification--btn"]');
    if (btn) {
      btn.click();
      await sleep(400);
      const more = readSpecs(box);
      if (more.length >= rows.length) rows = more;
      else btn.click();
    }
    return rows;
  }

  function descriptionRoot() {
    const host = document.querySelector("#product-description");
    if (!host) return null;
    if (host.shadowRoot) return host.shadowRoot;
    for (const el of host.querySelectorAll("*")) if (el.shadowRoot) return el.shadowRoot;
    return host.childElementCount ? host : null;
  }

  // The description loads only once it scrolls into view. Scroll there,
  // wait for it, then scroll back.
  async function description() {
    let root = descriptionRoot();
    if (!root) {
      const anchor = document.querySelector("#nav-description");
      if (!anchor) return "";
      const y = window.scrollY;
      anchor.scrollIntoView({ block: "start" });
      for (let i = 0; i < 40 && !root; i++) {
        await sleep(250);
        root = descriptionRoot();
      }
      await sleep(300);
      window.scrollTo(0, y);
      if (!root) return "";
    }
    const frag = AX_clean.sanitize(root, document, { minWidth: MIN_IMAGE_WIDTH });
    return AX_clean.toHTML(frag);
  }

  let busy = false;
  async function collect() {
    const id = itemId();
    if (!id || busy) return;
    busy = true;
    setBusy(true);
    try {
      const data = {
        id,
        url: location.origin + location.pathname,
        title: title(),
        store: store(),
        images: [],
        variants: variants(),
        specs: await specs(),
        description: await description(),
        captured: new Date().toISOString(),
      };
      // The gallery also shows each variant's picture; those are already
      // in the variants list.
      const variantImgs = new Set(data.variants.flatMap((v) => v.options.map((o) => o.img)));
      const pics = gallery();
      data.images = pics.filter((src, i) => i === 0 || !variantImgs.has(src));
      const all = await chrome.storage.local.get(null);
      const old = Object.keys(all).filter((k) => k.startsWith("sheet:") && k !== "sheet:" + id)
        .sort((a, b) => String(all[a].captured).localeCompare(String(all[b].captured)));
      const drop = old.slice(0, Math.max(0, old.length - (SHEETS_MAX - 1)));
      if (drop.length) await chrome.storage.local.remove(drop);
      await chrome.storage.local.set({ ["sheet:" + id]: data });
      chrome.runtime.sendMessage({ type: "open-sheet", id });
    } finally {
      busy = false;
      setBusy(false);
    }
  }

  // ---------- button ----------

  let button = null;
  function setBusy(on) {
    if (!button) return;
    button.disabled = on;
    button.textContent = on ? "Collecting…" : "Data sheet";
  }

  function addButton() {
    if (button || !itemId()) return;
    button = document.createElement("button");
    button.id = "ax-open";
    button.type = "button";
    button.title = "Open a clean data sheet of this item (print or save as PDF)";
    button.addEventListener("click", collect);
    setBusy(false);
    document.body.appendChild(button);
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "collect") collect();
  });

  addButton();
})();
