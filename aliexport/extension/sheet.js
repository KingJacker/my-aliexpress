// AliExport: renders the stored item data as a printable sheet.
(async () => {
  "use strict";

  const main = document.getElementById("sheet");
  const id = new URLSearchParams(location.search).get("id");
  const key = "sheet:" + id;
  const data = id ? (await chrome.storage.local.get(key))[key] : null;
  if (!data) {
    document.getElementById("empty").hidden = false;
    return;
  }

  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k) e.append(k);
    return e;
  }

  // Wraps an <img> so it can be removed with a × button before printing.
  function removable(img) {
    const fig = el("figure", { class: "pic" });
    if (img.parentNode) img.replaceWith(fig);
    fig.append(img);
    const drop = el("button", { type: "button", class: "drop", title: "Leave this image out", text: "×" });
    drop.addEventListener("click", () => fig.remove());
    fig.append(drop);
    return fig;
  }

  function image(src, alt = "") {
    return el("img", { src, alt, loading: "lazy" });
  }

  function section(name, heading, ...body) {
    return el("section", { "data-section": name }, el("h2", { text: heading }), ...body);
  }

  document.title = data.title ? data.title.slice(0, 100) : "AliExport " + data.id;

  // ---------- head ----------
  const date = (data.captured || "").slice(0, 10);
  const meta = el("p", { class: "meta" });
  meta.append("AliExpress item ", el("a", { href: data.url, text: data.id }));
  if (data.store) meta.append(" · Store: ", el("a", { href: data.store.url, text: data.store.name }));
  if (date) meta.append(" · Captured " + date);
  const [first, ...rest] = data.images || [];
  const head = el("header", { class: first ? "head" : "head noimage" },
    el("div", {}, el("h1", { text: data.title || "Untitled item" }), meta));
  if (first) head.append(el("div", { class: "hero" }, removable(image(first, "Main product image"))));
  main.append(head);

  // ---------- specifications ----------
  if (data.specs && data.specs.length) {
    const table = el("table", { class: "specs" });
    for (const s of data.specs) table.append(el("tr", {}, el("th", { text: s.name }), el("td", { text: s.value })));
    main.append(section("specs", "Specifications", table));
  }

  // ---------- variants ----------
  if (data.variants && data.variants.length) {
    const box = el("div");
    for (const v of data.variants) {
      if (v.name) box.append(el("p", { class: "variant-name", text: v.name }));
      const ul = el("ul", { class: "options" });
      for (const o of v.options) {
        const li = el("li", { class: (o.selected ? "selected " : "") + (o.img ? "" : "noimg") });
        if (o.img) li.append(image(o.img));
        li.append(o.label + (o.selected ? " ✓" : ""));
        ul.append(li);
      }
      box.append(ul);
    }
    main.append(section("variants", "Variants", box));
  }

  // ---------- product images ----------
  if (rest.length) {
    const grid = el("div", { class: "gallery" });
    for (const src of rest) grid.append(removable(image(src, "Product image")));
    main.append(section("images", "Product images", grid));
  }

  // ---------- description ----------
  if (data.description) {
    const parsed = new DOMParser().parseFromString(data.description, "text/html");
    const box = el("div", { class: "desc" });
    box.append(AX_clean.sanitize(parsed.body, document, { minWidth: 0 }));
    for (const img of [...box.querySelectorAll("img")]) {
      img.loading = "lazy";
      removable(img);
    }
    main.append(section("description", "Description", box));
  }

  // ---------- toolbar ----------
  for (const box of document.querySelectorAll(".toolbar input[data-section]")) {
    const name = box.dataset.section;
    if (!main.querySelector(`section[data-section="${name}"]`)) box.closest("label").hidden = true;
    box.addEventListener("change", () => {
      const sec = main.querySelector(`section[data-section="${name}"]`);
      if (sec) sec.classList.toggle("off", !box.checked);
    });
  }

  // Lazy images that are not loaded yet would print blank: load all first.
  document.getElementById("print").addEventListener("click", async () => {
    const imgs = [...main.querySelectorAll("img")];
    imgs.forEach((i) => (i.loading = "eager"));
    await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => {
      i.addEventListener("load", r, { once: true });
      i.addEventListener("error", r, { once: true });
    }))));
    window.print();
  });
})();
