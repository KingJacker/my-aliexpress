# <img src="assets/icon.svg" width="36" align="top" alt=""> My AliExpress

A small browser extension that makes AliExpress less annoying. Everything runs locally on
the page: no servers, no tracking, no affiliate links, no analytics.

Many AliExpress helper extensions earn money by rewriting your links into affiliate links
or by collecting the pages you visit. This one does neither: it has one permission
(`storage`, for your settings) and makes no network requests of its own.

## Features

- **Hide paid ads in search results.** Sponsored results carry an `aem_p4p_detail` marker
  in their link even when the page shows no "Ad" label. Hide them, mark them, or show them.
- **Sort by real order count.** Re-sorts the loaded search results by how often each item
  was ordered. Item links carry the exact count (for example 12,713); bundle cards only
  show a rounded number ("10K+ sold"), shown with a ≈.
- **Order count on every card**, so you can compare at a glance.
- **Store rating on items you already opened.** Search cards of items whose page you
  opened before get a small chip ("✕ Seen · 89% · 120"), so you can skip items you
  already ruled out because of a bad store. Optionally hide those items: red stores only,
  or red and amber. The search bar shows how many were hidden.
- **"Just this item" on bundle deals.** Bundle cards open a "pick more items" page; this
  link goes straight to the single item's normal page.
- **Store trust badge on item pages.** A round icon in the bottom-left corner: green ✓,
  amber ! or red ✕. Click it for the details.
- **Store ratings in the shopping cart.** Each cart item gets a chip with its store's
  rating, so you can see which items might be better bought from another shop.

<img src="docs/popup.png" width="320" align="right" alt="Settings popup">

All features can be switched on or off in the toolbar popup, which also shows how many
stores are remembered and can clear them. On search pages a small bar
in the bottom-left corner switches sorting and ad mode.

## Install

The extension is not in the Chrome Web Store. Install it from a release:

1. Download `my-aliexpress-<version>.zip` from the
   [latest release](../../releases/latest) and unzip it.
2. Open `chrome://extensions` (also works in Edge, Brave, Vivaldi, Helium and other
   Chromium browsers).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the unzipped `my-aliexpress` folder.

To update, replace the folder with the new version and click the reload icon on the
extension card. Your settings are kept.

Firefox is not supported yet.

## How the store rating works

The rating is a simple rule of thumb from the numbers AliExpress shows on the item page:

| Check | Green | Amber | Red |
|---|---|---|---|
| Positive feedback | 96% or more | 93% to 96% | below 93% |
| Followers | 300 or more | below 300 (new or small store) | |

The overall verdict is the worst of the checks. The thresholds are in `judgeStore` in
[`my-aliexpress/content.js`](my-aliexpress/content.js) if you want different ones.

The cart page does not show store numbers. So the extension remembers each store's
numbers (in your browser only) whenever you open one of its item pages, and the cart
shows what it knows. A store you have not visited yet shows a grey "?" until you open
one of its items.

Search cards don't show which store sells an item. So the extension also remembers which
store each opened item belongs to, and search cards show a chip only for items you have
opened. Other items from the same store stay unmarked until you open one of them.

## Limits

- AliExpress changes its page layout often. When a feature stops showing up, the page
  structure probably changed; please open an issue with the page URL.
- Sorting only re-orders the results already loaded on the page. It can't fix what
  AliExpress's search returns.
- Tested on the desktop site in German (verified 2026-12-27). Other languages should work but are
  less tested.

## Privacy

- Permissions: `storage` only. Content scripts run only on `aliexpress.com`,
  `aliexpress.us` and `aliexpress.ru`.
- No requests to any server, no identifiers, no analytics.
- Stored in your browser: your settings, the remembered store numbers (store ID, name,
  positive feedback, followers, date) and, for each item page you opened, its item ID,
  store ID and date (up to 5,000 items). "Clear" in the popup deletes the store numbers
  and the item list; removing the extension deletes everything.

## AliExport: product data sheets

This repository also holds a second, separate extension:
[AliExport](aliexport/). On an item page it builds a clean data sheet (specifications,
variants, product images and the seller's description, without prices, reviews or
recommendations) that you can print or save as a PDF. See [aliexport/README.md](aliexport/README.md)
for how to install and use it.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for how to work on it, how releases are made, and
the AliExpress page quirks that break things quietly.

## License

[MIT](LICENSE)
