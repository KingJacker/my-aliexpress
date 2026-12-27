// My AliExpress: local-only page fixes. Pure DOM work.
// No network requests, no identifiers, nothing leaves the browser.
//
// Features (each can be switched off in the popup):
//   ads      paid placements ("p4p" links): "hide", "mark" or "off"
//   sort     re-sort loaded search results by real order count
//   orders   show the exact order count on each search card
//   bundle   "Just this item" link on bundle-deal cards
//   badge    store trust badge on item pages
//   cart     store rating next to each item in the shopping cart
//   seen     store rating on search cards of items already opened
//   skip     hide search cards of opened items from a risky store:
//            "off", "bad" (red only) or "warn" (red and amber)
//
// Store numbers are not available on the cart page. Each time an item
// page is opened, its store's numbers are remembered in
// chrome.storage.local ("storeCache"); the cart shows what is known.
// The item's store is remembered too ("itemStores"), so search cards
// of items opened before can show their store's rating.
(() => {
  "use strict";

  const DEFAULTS = { ads: "hide", sort: false, orders: true, bundle: true, badge: true, cart: true, seen: true, skip: "off" };
  let cfg = { ...DEFAULTS };
  let storeCache = {}; // storeId -> { name, pos, followers, t }
  const CACHE_MAX = 500;
  let itemStores = {}; // itemId -> { s: storeId, t }
  const ITEMS_MAX = 5000;

  // ---------- number parsing ----------

  // Parses "12,713", "2.6M", "100K+", "+60 Tsd.", "1,2 Mio.", "10 000+".
  function parseCount(raw) {
    if (!raw) return null;
    let s = String(raw).replace(/\u00a0/g, " ").trim();
    let mult = 1;
    if (/(\d\s*)(k|tsd|тыс|mil\b|mille)/i.test(s)) mult = 1e3;
    if (/(\d\s*)(m\b|m\+|mio|млн|million)/i.test(s)) mult = 1e6;
    const m = s.match(/\d[\d.,\s]*/);
    if (!m) return null;
    let n = m[0].replace(/\s/g, "");
    const seps = n.match(/[.,]/g) || [];
    if (seps.length > 1 || (seps.length === 1 && mult === 1 && /[.,]\d{3}$/.test(n))) {
      n = n.replace(/[.,]/g, ""); // thousands separators
    } else {
      n = n.replace(",", "."); // decimal comma
    }
    const v = parseFloat(n);
    return Number.isFinite(v) ? Math.round(v * mult) : null;
  }

  function parsePercent(raw) {
    const m = String(raw || "").match(/(\d+(?:[.,]\d+)?)\s*%/);
    return m ? parseFloat(m[1].replace(",", ".")) : null;
  }

  // ---------- search results ----------

  const SOLD_WORDS =
    /sold|verkauft|vendu|vendid|venduti|sprzedan|продан|satıldı|verkocht|판매|販売|已售|ขายแล้ว|terjual|đã bán|נמכר|مباع/i;

  function cardOrders(card) {
    // Item links carry the exact count: pdp_ext_f={"order":"12713",...}
    try {
      const ext = new URL(card.href).searchParams.get("pdp_ext_f");
      if (ext) {
        const o = JSON.parse(ext).order;
        if (o !== undefined && /^\d+$/.test(String(o))) return { n: +o, exact: true };
      }
    } catch {}
    // Bundle cards only show rounded text such as "+60 Tsd. verkauft".
    // Read small elements' textContent: innerText is empty on some cards.
    for (const el of card.querySelectorAll("span, div")) {
      if (el.childElementCount > 0) continue;
      const line = el.textContent.trim();
      if (line.length < 40 && SOLD_WORDS.test(line)) {
        const n = parseCount(line);
        if (n !== null) return { n, exact: false };
      }
    }
    return { n: 0, exact: false };
  }

  function isAd(card) {
    return /[?&](aem_p4p_detail|search_p4p_id)=/.test(card.href || "");
  }

  // Write text only when it changed, so our own updates don't
  // re-trigger the MutationObserver in an endless loop.
  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function fmt(n) {
    return n.toLocaleString(undefined);
  }

  function processSearch() {
    const list = document.getElementById("card-list");
    if (!list) return;
    const slots = [...list.children];
    let adCount = 0;
    let skipCount = 0;
    const rows = [];

    slots.forEach((slot, i) => {
      const card = slot.querySelector("a.search-card-item");
      if (!card) return;
      if (slot.dataset.myaIndex === undefined) slot.dataset.myaIndex = String(i);

      // Ads
      const ad = isAd(card);
      if (ad) adCount++;
      slot.classList.toggle("mya-ad-hidden", ad && cfg.ads === "hide");
      slot.classList.toggle("mya-ad-marked", ad && cfg.ads === "mark");

      // Order count
      const o = cardOrders(card);
      rows.push({ slot, orders: o.n, ad, idx: +slot.dataset.myaIndex });
      let tag = card.querySelector(":scope .mya-orders");
      if (cfg.orders && o.n > 0) {
        if (!tag) {
          tag = document.createElement("div");
          tag.className = "mya-orders";
          card.appendChild(tag);
        }
        setText(tag, (o.exact ? "" : "≈ ") + fmt(o.n) + " orders");
      } else if (tag) {
        tag.remove();
      }

      // Store rating of items opened before; optionally hide risky ones
      const level = seenChip(card);
      const skip = !!level && level !== "good" && (cfg.skip === "warn" || (cfg.skip === "bad" && level === "bad"));
      if (skip) skipCount++;
      slot.classList.toggle("mya-skip-hidden", skip);

      // Bundle cards: add a direct item link
      if (cfg.bundle) addBundleLink(card);
    });

    // Sorting uses CSS `order` on the flex container's children, so the
    // page's own DOM stays untouched and switching back is instant.
    if (cfg.sort) {
      rows
        .slice()
        .sort((a, b) => b.orders - a.orders || a.idx - b.idx)
        .forEach((r, rank) => (r.slot.style.order = String(rank)));
    } else {
      rows.forEach((r) => (r.slot.style.order = ""));
    }

    updateToolbar(adCount, skipCount, rows.length);
  }

  // The extension's logo (bag with check mark), inlined so no
  // web_accessible_resources are needed.
  const LOGO_SVG =
    '<svg viewBox="0 0 128 128" width="22" height="22" aria-hidden="true">' +
    '<defs><linearGradient id="mya-g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#0f766e"/></linearGradient></defs>' +
    '<rect x="4" y="4" width="120" height="120" rx="30" fill="url(#mya-g)"/>' +
    '<path d="M46 52V42a18 18 0 0 1 36 0v10" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/>' +
    '<path d="M28 50h72l-5 52a10 10 0 0 1-10 9H43a10 10 0 0 1-10-9z" fill="#fff"/>' +
    '<path d="M46 80l12 12 24-25" fill="none" stroke="#0f766e" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>' +
    "</svg>";

  // Small floating control on search pages.
  function updateToolbar(adCount, skipCount, total) {
    let bar = document.getElementById("mya-toolbar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "mya-toolbar";
      bar.innerHTML =
        '<span class="mya-logo" title="My AliExpress">' + LOGO_SVG + "</span>" +
        '<button type="button" class="mya-tg" data-k="sort" title="Re-order loaded results by order count">' +
        '<span class="mya-tg-dot"></span>Most orders</button>' +
        '<span class="mya-sep"></span>' +
        '<span class="mya-seg" role="radiogroup" aria-label="Paid ads">' +
        '<button type="button" data-ads="hide">Hide ads</button>' +
        '<button type="button" data-ads="mark">Mark</button>' +
        '<button type="button" data-ads="off">Show</button></span>' +
        '<span class="mya-info"></span>';
      bar.addEventListener("click", (ev) => {
        const b = ev.target.closest("button");
        if (!b) return;
        if (b.dataset.k === "sort") save({ sort: !cfg.sort });
        if (b.dataset.ads) save({ ads: b.dataset.ads });
      });
      document.body.appendChild(bar);
    }
    const sortBtn = bar.querySelector('[data-k="sort"]');
    if (sortBtn.getAttribute("aria-pressed") !== String(cfg.sort)) sortBtn.setAttribute("aria-pressed", String(cfg.sort));
    for (const b of bar.querySelectorAll("[data-ads]")) {
      const on = String(b.dataset.ads === cfg.ads);
      if (b.getAttribute("aria-checked") !== on) {
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", on);
      }
    }
    const skipped = skipCount ? ` \u00b7 ${skipCount} risky store${skipCount === 1 ? "" : "s"} hidden` : "";
    setText(bar.querySelector(".mya-info"), `${adCount} ad${adCount === 1 ? "" : "s"}${skipped} \u00b7 ${total} loaded`);
  }

  // ---------- bundle deals ----------

  function itemUrl(id) {
    return `${location.origin}/item/${id}.html`;
  }

  function idFromBundleHref(href) {
    try {
      const ids = new URL(href, location.href).searchParams.get("productIds");
      const first = ids && ids.split(",")[0].split(":")[0];
      return /^\d+$/.test(first || "") ? first : null;
    } catch {
      return null;
    }
  }

  function makeItemLink(id) {
    const url = itemUrl(id);
    // A <span>: it usually sits inside the card's own <a>.
    const el = document.createElement("span");
    el.className = "mya-item-link";
    el.textContent = "Just this item \u2192";
    el.title = url;
    el.setAttribute("role", "link");
    el.tabIndex = 0;
    const open = (ev) => {
      if (ev.type === "auxclick" && ev.button !== 1) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.type === "auxclick" || ev.ctrlKey || ev.metaKey) window.open(url, "_blank", "noopener");
      else location.assign(url);
    };
    el.addEventListener("click", open);
    el.addEventListener("auxclick", open);
    el.addEventListener("keydown", (ev) => ev.key === "Enter" && open(ev));
    return el;
  }

  function addBundleLink(a) {
    if (a.dataset.myaBundle || !/BundleDeals/.test(a.href)) return;
    const id = idFromBundleHref(a.href);
    if (!id) return;
    a.dataset.myaBundle = "1";
    a.appendChild(makeItemLink(id));
  }

  function processBundles() {
    if (!cfg.bundle) return;
    // Other listings (home page, "more to love", wishlist ...)
    for (const a of document.querySelectorAll('a[href*="BundleDeals"]')) addBundleLink(a);

    // Product tiles on the bundle page itself
    if (/\/BundleDeals\d*/.test(location.pathname)) {
      for (const tile of document.querySelectorAll("a[class*='prodContainer_']")) {
        if (tile.dataset.myaBundle) continue;
        const m = (tile.getAttribute("href") || "").match(/\/item\/(\d+)\.html/);
        const id = /^\d+$/.test(tile.id) ? tile.id : m && m[1];
        if (!id) continue;
        tile.dataset.myaBundle = "1";
        (tile.querySelector("[class*='infoContainer_']") || tile).appendChild(makeItemLink(id));
      }
      for (const box of document.querySelectorAll("[id*='info_container.']")) {
        if (box.dataset.myaBundle) continue;
        const id = box.id.split("info_container.")[1];
        if (!/^\d+$/.test(id || "")) continue;
        box.dataset.myaBundle = "1";
        box.appendChild(makeItemLink(id));
      }
    }
  }

  // ---------- store trust badge ----------

  // Heuristic only. Thresholds follow common buyer advice:
  // under ~95% positive feedback is a warning sign on AliExpress.
  const RANK = { good: 0, warn: 1, bad: 2 };

  // Returns one check per signal plus the overall level (the worst check).
  function judgeStore(pos, followers) {
    if (pos === null) return null;
    const checks = [];
    checks.push({
      label: "Positive feedback",
      value: `${pos}%`,
      level: pos < 93 ? "bad" : pos < 96 ? "warn" : "good",
      note: pos < 93 ? "below 93%: many unhappy buyers" : pos < 96 ? "below 96%: some problems" : "96% or more",
    });
    if (followers !== null) {
      checks.push({
        label: "Followers",
        value: fmtCompact(followers),
        level: followers < 300 ? "warn" : "good",
        note: followers < 300 ? "under 300: new or small store" : "established store",
      });
    }
    const level = checks.reduce((w, c) => (RANK[c.level] > RANK[w] ? c.level : w), "good");
    return { level, checks };
  }

  function fmtCompact(n) {
    return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
  }

  const VERDICT = {
    good: { icon: "\u2713", title: "Store looks solid" },
    warn: { icon: "!", title: "Be careful with this store" },
    bad: { icon: "\u2715", title: "Risky store" },
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Floating store badge, bottom left. Collapsed it's a round icon;
  // a click expands it into a panel with the details.
  function storeIdFromHref(href) {
    const m = String(href || "").match(/\/store\/(\d+)/);
    return m ? m[1] : null;
  }

  // Reads the store block on an item page.
  function readItemStore() {
    const desc = document.querySelector('[class*="store-info--desc"]');
    if (!desc) return null;
    const nameLink =
      document.querySelector('[class*="store-info--name"] a') ||
      document.querySelector('a[class*="store-detail--wrap"]');
    const name =
      document.querySelector('[class*="store-info--name"]')?.textContent.trim() ||
      document.querySelector('[class*="store-detail--storeName"]')?.textContent.trim() ||
      "This store";
    const nums = [...desc.querySelectorAll("strong")].map((s) => s.textContent);
    return {
      id: storeIdFromHref(nameLink?.getAttribute("href")),
      href: nameLink?.href || null,
      name,
      pos: parsePercent(nums.find((t) => t.includes("%"))),
      followers: parseCount(nums.find((t) => !t.includes("%"))),
      key: (nameLink?.href || "") + "|" + desc.textContent,
    };
  }

  // Remembers a store's numbers for the cart. Writes only on change.
  function rememberStore(s) {
    if (!s.id || s.pos === null) return;
    const prev = storeCache[s.id];
    const fresh = prev && Date.now() - prev.t < 864e5; // re-save at most daily
    if (prev && fresh && prev.pos === s.pos && prev.followers === s.followers) return;
    storeCache[s.id] = { name: s.name, pos: s.pos, followers: s.followers, t: Date.now() };
    const ids = Object.keys(storeCache);
    if (ids.length > CACHE_MAX) {
      ids.sort((a, b) => storeCache[a].t - storeCache[b].t)
        .slice(0, ids.length - CACHE_MAX)
        .forEach((id) => delete storeCache[id]);
    }
    chrome.storage.local.set({ storeCache });
  }

  // Remembers which store sells an item, for the search chips.
  function rememberItem(itemId, s) {
    if (!s.id || s.pos === null) return;
    if (itemStores[itemId]?.s === s.id) return;
    itemStores[itemId] = { s: s.id, t: Date.now() };
    const ids = Object.keys(itemStores);
    if (ids.length > ITEMS_MAX) {
      ids.sort((a, b) => itemStores[a].t - itemStores[b].t)
        .slice(0, ids.length - ITEMS_MAX)
        .forEach((id) => delete itemStores[id]);
    }
    chrome.storage.local.set({ itemStores });
  }

  function processItemPage() {
    if (!/\/item\/\d+\.html/.test(location.pathname)) return;
    const info = readItemStore();
    if (!info) return;
    rememberStore(info);
    rememberItem(location.pathname.match(/\/item\/(\d+)\.html/)[1], info);
    if (!cfg.badge) return;
    const nameLink = info.href ? { href: info.href } : null;
    const storeName = info.name;
    const key = info.key;
    const old = document.getElementById("mya-store");
    if (old && old.dataset.key === key) return;

    const pos = info.pos;
    const followers = info.followers;
    const verdict = judgeStore(pos, followers);
    if (!verdict) return;
    const v = VERDICT[verdict.level];

    const root = el("div", "mya-store mya-" + verdict.level);
    root.id = "mya-store";
    root.dataset.key = key;
    if (old?.classList.contains("mya-open")) root.classList.add("mya-open");

    const fab = el("button", "mya-fab", v.icon);
    fab.type = "button";
    fab.title = v.title + " (click for details)";
    fab.setAttribute("aria-expanded", "false");

    const panel = el("div", "mya-panel");
    const head = el("div", "mya-panel-head");
    head.append(el("span", "mya-dot", v.icon), el("strong", "", v.title));
    const close = el("button", "mya-close", "\u00d7");
    close.type = "button";
    close.title = "Close";
    head.append(close);

    const store = nameLink ? el("a", "mya-store-name", storeName) : el("div", "mya-store-name", storeName);
    if (nameLink) {
      store.href = nameLink.href;
      store.target = "_blank";
      store.rel = "noopener";
    }

    const list = el("ul", "mya-checks");
    for (const c of verdict.checks) {
      const li = el("li", "mya-" + c.level);
      li.append(
        el("span", "mya-dot", VERDICT[c.level].icon),
        el("span", "mya-check-label", c.label),
        el("strong", "mya-check-value", c.value),
        el("span", "mya-check-note", c.note)
      );
      list.append(li);
    }

    panel.append(
      head,
      store,
      list,
      el("p", "mya-foot", "Rough rule of thumb from the store's public numbers. Calculated on this page; nothing is sent anywhere.")
    );
    root.append(panel, fab);

    const toggle = (open) => {
      root.classList.toggle("mya-open", open);
      fab.setAttribute("aria-expanded", String(open));
    };
    fab.addEventListener("click", () => toggle(!root.classList.contains("mya-open")));
    close.addEventListener("click", () => toggle(false));

    if (old) old.replaceWith(root);
    else document.body.append(root);
  }

  // ---------- search: items opened before ----------

  function cardItemId(card) {
    const m = (card.getAttribute("href") || "").match(/\/item\/(\d+)\.html/);
    return m ? m[1] : idFromBundleHref(card.href);
  }

  // Chip on a search card whose item page was opened before.
  // Items never opened get no chip: search cards don't name the store.
  // Returns the store's verdict level, or null when unknown.
  function seenChip(card) {
    let chip = card.querySelector(":scope .mya-seen-chip");
    const id = cardItemId(card);
    const known = id && itemStores[id] ? storeCache[itemStores[id].s] : null;
    const verdict = known ? judgeStore(known.pos, known.followers) : null;
    if (!verdict || !cfg.seen) {
      chip?.remove();
      return verdict ? verdict.level : null;
    }
    const state = verdict.level + "|" + known.pos + "|" + known.followers + "|" + known.t;
    if (chip && chip.dataset.state === state) return verdict.level;
    if (!chip) {
      chip = el("div", "mya-seen-chip");
      card.appendChild(chip);
    }
    chip.dataset.state = state;
    chip.className = "mya-seen-chip mya-" + verdict.level;
    const v = VERDICT[verdict.level];
    const parts = [`${known.pos}%`];
    if (known.followers !== null) parts.push(fmtCompact(known.followers));
    chip.replaceChildren(el("span", "mya-dot", v.icon), el("span", "", "Seen \u00b7 " + parts.join(" \u00b7 ")));
    chip.title =
      `${v.title}: ${known.name}\n` +
      verdict.checks.map((c) => `${c.label}: ${c.value} (${c.note})`).join("\n") +
      `\n\nYou opened this item before. Numbers seen ${ageText(known.t)}.`;
    return verdict.level;
  }

  // ---------- shopping cart ----------

  function ageText(t) {
    const days = Math.floor((Date.now() - t) / 864e5);
    return days < 1 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  }

  // Adds a rating chip next to each item's store name in the cart.
  function processCart() {
    if (!cfg.cart || !/shoppingcart/i.test(location.pathname)) return;
    for (const shop of document.querySelectorAll("a.cart-product-shop")) {
      const id = storeIdFromHref(shop.getAttribute("href"));
      if (!id) continue;
      const known = storeCache[id];
      const verdict = known ? judgeStore(known.pos, known.followers) : null;
      const state = verdict ? verdict.level + "|" + known.t : "unknown";

      let chip = shop.nextElementSibling;
      if (!chip || !chip.classList.contains("mya-cart-chip")) {
        chip = el("span", "mya-cart-chip");
        shop.after(chip);
      }
      if (chip.dataset.state === state) continue;
      chip.dataset.state = state;
      chip.className = "mya-cart-chip mya-" + (verdict ? verdict.level : "unknown");
      chip.replaceChildren();

      if (verdict) {
        const v = VERDICT[verdict.level];
        const parts = [`${known.pos}%`];
        if (known.followers !== null) parts.push(`${fmtCompact(known.followers)} followers`);
        chip.append(el("span", "mya-dot", v.icon), el("span", "", v.title + " \u00b7 " + parts.join(" \u00b7 ")));
        chip.title =
          verdict.checks.map((c) => `${c.label}: ${c.value} (${c.note})`).join("\n") +
          `\n\nNumbers seen ${ageText(known.t)}.` +
          (verdict.level !== "good" ? "\nTip: use the cart's \"find similar\" button to look for another shop." : "");
      } else {
        chip.append(el("span", "mya-dot", "?"), el("span", "", "Store not checked yet: open the item once"));
        chip.title = "My AliExpress learns a store's rating when you open one of its item pages.";
      }
    }
  }

  // ---------- wiring ----------

  function run() {
    try { processSearch(); } catch (e) { console.debug("[My AliExpress] search", e); }
    try { processBundles(); } catch (e) { console.debug("[My AliExpress] bundle", e); }
    try { processItemPage(); } catch (e) { console.debug("[My AliExpress] badge", e); }
    try { processCart(); } catch (e) { console.debug("[My AliExpress] cart", e); }
  }

  function save(patch) {
    cfg = { ...cfg, ...patch };
    chrome.storage.local.set(patch);
    run();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [k, v] of Object.entries(changes)) {
      if (k === "storeCache") storeCache = v.newValue || {};
      else if (k === "itemStores") itemStores = v.newValue || {};
      else cfg[k] = v.newValue;
    }
    if (!cfg.cart) document.querySelectorAll(".mya-cart-chip").forEach((c) => c.remove());
    if (!cfg.badge) document.getElementById("mya-store")?.remove();
    if (!cfg.bundle) {
      document.querySelectorAll(".mya-item-link").forEach((b) => b.remove());
      document.querySelectorAll("[data-mya-bundle]").forEach((e) => delete e.dataset.myaBundle);
    }
    run();
  });

  // AliExpress renders lazily and on scroll; rescan on DOM changes.
  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      run();
    }, 400);
  });

  chrome.storage.local.get({ ...DEFAULTS, storeCache: {}, itemStores: {} }, (stored) => {
    storeCache = stored.storeCache || {};
    itemStores = stored.itemStores || {};
    delete stored.storeCache;
    delete stored.itemStores;
    cfg = { ...DEFAULTS, ...stored };
    run();
    observer.observe(document.documentElement, { childList: true, subtree: true });
  });
})();
