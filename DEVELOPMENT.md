# Development notes

How to work on My AliExpress, and the AliExpress page quirks that break things quietly.

## Layout

- `my-aliexpress/`: the extension. This folder is what gets zipped and loaded.
  - `content.js` / `content.css`: everything that runs on AliExpress pages.
  - `popup.html` / `popup.css` / `popup.js`: settings popup.
  - `icons/`: PNGs rendered from `assets/icon.svg`.
- `assets/icon.svg`: icon source. `docs/`: images for the README.
- `aliexport/`: the second extension (data sheets). Its own `README.md` covers layout,
  testing and the item-page quirks it depends on.

No build step, no dependencies.

## Working on it

- **Load:** `chrome://extensions` > Developer mode > Load unpacked > `my-aliexpress/`.
  After an edit, click reload on the extension and refresh the AliExpress tab.
- **Storage keys** (`chrome.storage.local`): the settings, `storeCache` (store ID to
  numbers, max 500) and `itemStores` (item ID to store ID, max 5,000). Oldest entries
  are dropped first. The popup's "Clear" empties both caches.
- **Settings defaults** live in two places: `DEFAULTS` in `content.js` and in `popup.js`.
  Keep them in sync.
- **Icons:** `rsvg-convert -w N -h N assets/icon.svg -o my-aliexpress/icons/iconN.png`
  for N in 16, 32, 48 and 128.

## Releasing

1. Bump `version` in `my-aliexpress/manifest.json` and add a `CHANGELOG.md` entry.
2. Commit and push.
3. Zip the `my-aliexpress/` folder, keeping the folder itself and `icons/` inside it,
   as `my-aliexpress-X.Y.Z.zip`.
4. Tag `vX.Y.Z`, push the tag, and create a GitHub release with the zip attached
   (`gh release create vX.Y.Z my-aliexpress-X.Y.Z.zip`).

## AliExpress quirks

- **Observer loop.** A `MutationObserver` (childList, subtree) reruns all features. Text
  or nodes written on every run retrigger it forever. Write only when the value changed
  (`setText`, `data-state` checks). Attribute and style changes are safe.
- **`innerText` is empty on bundle cards** in search results. Read leaf elements'
  `textContent` instead.
- **Class names are hashed** (`store-info--desc--lBC4CUb`). Match the stable prefix:
  `[class*="store-info--desc"]`.
- **Content scripts can't see page globals** such as `window.runParams`. Read the DOM.
- **Store numbers aren't in any HTML.** Item, store and feedback pages load them through
  signed internal API calls. That's why the cart relies on `storeCache`, which is filled
  when item pages are visited. Don't try to call those APIs.
- **Search cards don't name the store:** no store link, ID or name, only the item ID in
  the link. That's why item pages also fill `itemStores` (item ID to store ID); the
  search chip and the "hide risky stores" option (`skip`) only work for items opened
  before. The "Vorschau anzeigen" quick-view
  button was not checked for store data.
- **Paid ads** have `aem_p4p_detail` or `search_p4p_id` in their link. Some locales also
  show a text label ("Werbeanzeige" in German), but the link marker is the reliable signal.
- **Exact order count:** item links carry `pdp_ext_f={"order":"12713",...}`. Bundle cards
  don't; they only show rounded text ("+60 Tsd. verkauft", "100K+ sold").
- **Search grid:** `#card-list` is a flex container. Sorting sets CSS `order` on its
  children and never moves DOM nodes, so the page's own re-renders don't break it.
- **Cart:** each item has `a.cart-product-shop` linking to `/store/<id>`. Its parent is a
  column flexbox, so chips need `align-self: flex-start` or they stretch full width.
- **Regional redirects:** `www.aliexpress.com` redirects by region (for example to
  `de.aliexpress.com` with German labels). Text matching must cover several languages.

## Testing without installing

On a live AliExpress tab, paste the code into the DevTools console with a stub
`chrome.storage` (`get(defaults, cb)`, `set()`, `onChanged.addListener()`). Loading the
files from a local server doesn't work: the page's security policy blocks it. AliExpress
may re-render cards after a one-off paste; the installed extension handles that by
rescanning.

## Testing the real extension headless

Chromium can load the unpacked extension headless, and AliExpress pages load fine that
way (verified 2026-12-27):

```bash
chromium --headless=new --user-data-dir=/tmp/mya-profile --remote-debugging-port=9333 \
  --load-extension="$PWD/my-aliexpress" --disable-extensions-except="$PWD/my-aliexpress" about:blank
```

Drive it over the DevTools protocol (Node's built-in `WebSocket` is enough). The
extension ID of an unpacked extension comes from its absolute path: the first 32 hex
digits of its SHA-256, with 0-f mapped to a-p. Open `chrome-extension://<id>/popup.html`
to read or seed `chrome.storage`, for example fake stores in `storeCache` and
`itemStores` to see red and amber chips.
