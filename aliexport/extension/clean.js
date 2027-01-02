// AliExport: allowlist sanitizer for seller-written description HTML.
// Used twice: by the content script on the live description (where image
// sizes are known) and by the sheet page on the stored HTML (defence in depth).
(() => {
  "use strict";

  const DROP = new Set([
    "script", "style", "noscript", "iframe", "frame", "video", "audio", "source",
    "object", "embed", "svg", "canvas", "form", "input", "button", "select",
    "textarea", "link", "meta", "template", "map", "area",
  ]);
  const KEEP = new Set([
    "p", "div", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li",
    "table", "thead", "tbody", "tfoot", "tr", "td", "th", "b", "strong", "i", "em",
    "u", "pre", "blockquote", "sup", "sub",
  ]);
  const VOID = new Set(["br", "hr", "img"]);
  const CELL = new Set(["td", "th"]);

  function imageSrc(el) {
    let src = el.getAttribute("src") || el.getAttribute("data-src") || "";
    src = src.trim();
    if (src.startsWith("//")) src = "https:" + src;
    return /^https?:\/\//i.test(src) ? src : "";
  }

  // Images that link somewhere are store banners, category tiles or other
  // items: not about this product. Tiny images are icons and spacers.
  function keepImage(el, minWidth) {
    if (!minWidth) return true;
    const w = el.naturalWidth || parseInt(el.getAttribute("width"), 10) || 0;
    return !w || w >= minWidth;
  }

  function walk(node, doc, opts, out) {
    if (node.nodeType === 3) {
      out.appendChild(doc.createTextNode(node.nodeValue));
      return;
    }
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    const tag = node.nodeType === 1 ? node.localName : "";
    if (DROP.has(tag)) return;
    if (tag === "a" && node.querySelector("img")) return;
    if (tag === "img") {
      const src = imageSrc(node);
      if (src && keepImage(node, opts.minWidth)) {
        const img = doc.createElement("img");
        img.src = src;
        out.appendChild(img);
      }
      return;
    }
    const target = KEEP.has(tag) ? doc.createElement(tag) : null;
    if (target && CELL.has(tag)) {
      for (const a of ["colspan", "rowspan"]) {
        const v = node.getAttribute(a);
        if (v && /^\d{1,2}$/.test(v)) target.setAttribute(a, v);
      }
    }
    const into = target || out;
    const kids = node.nodeType === 1 && node.shadowRoot ? [node.shadowRoot] : node.childNodes;
    for (const c of kids) walk(c, doc, opts, into);
    if (!target) return;
    const empty = !VOID.has(tag) && !CELL.has(tag) && !target.querySelector("img, td, th") &&
      !target.textContent.trim();
    if (!empty) out.appendChild(target);
  }

  // Returns a DocumentFragment of `doc` with the cleaned content of `root`.
  // opts.minWidth: drop images narrower than this (0 = keep all).
  function sanitize(root, doc, opts = {}) {
    const frag = doc.createDocumentFragment();
    walk(root, doc, opts, frag);
    // Runs of <br> left behind by removed images.
    for (const br of frag.querySelectorAll("br + br")) br.remove();
    return frag;
  }

  function toHTML(frag) {
    const box = document.createElement("div");
    box.appendChild(frag);
    return box.innerHTML;
  }

  globalThis.AX_clean = { sanitize, toHTML };
})();
