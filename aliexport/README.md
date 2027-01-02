# <img src="icon.svg" width="36" align="top" alt=""> AliExport

A browser extension that turns an AliExpress item page into a clean data sheet: title,
specifications, variants, product images and the seller's description. It leaves out
prices, coupons, reviews, recommendations and the store's advertising. Print the sheet
or save it as a PDF from the browser's print dialog.

Everything runs locally. The extension reads what the item page already shows and makes
no network requests of its own (the sheet page loads the product images from
AliExpress's image server, as the item page does).

Version 0.1.0. A separate extension from My AliExpress (`../my-aliexpress/`); both can
be installed together.

## Install

Not in the Chrome Web Store. Download or clone this repository, open
`chrome://extensions` (also Edge, Brave, Vivaldi and other Chromium browsers), turn on
**Developer mode**, click **Load unpacked** and choose the `aliexport/extension` folder.

## Use

1. On an item page, click **Data sheet** (bottom left, above the My AliExpress store
   badge) or the toolbar icon.
2. A new tab opens with the sheet. Untick sections you don't want, or click × on any
   image to leave it out.
3. **Print / Save as PDF**, then choose "Save as PDF" as the printer.

## Privacy

- Permissions: `storage` only. The content script runs only on item pages of
  `aliexpress.com`, `aliexpress.us` and `aliexpress.ru`.
- No requests to any server of its own, no identifiers, no analytics.
- Stored in your browser: the data of the last 10 sheets (item ID, URL, title, store
  name, image URLs, specifications, variants, description HTML). Removing the
  extension deletes it.

## Layout

- `extension/`: the extension folder to load or zip.
  - `content.js` / `content.css`: collects the data on item pages, adds the button.
  - `clean.js`: allowlist sanitizer for the seller's description HTML, shared by the
    content script and the sheet page.
  - `background.js`: opens the sheet tab; toolbar icon click.
  - `sheet.html` / `sheet.css` / `sheet.js`: the sheet and its print layout.
  - `icons/`: PNGs rendered from `icon.svg`
    (`rsvg-convert -w N -h N icon.svg -o extension/icons/iconN.png`, N = 16, 32, 48, 128).
- Storage: one `sheet:<itemId>` entry per collected item in `chrome.storage.local`,
  the newest 10 are kept. The sheet tab reads it from `sheet.html?id=<itemId>`, so a
  reload still works.

No build step, no dependencies.

## How the data is found (item page quirks)

- **Title:** `h1[data-pl="product-title"]`. **Store:** the `/store/` link inside
  `[class*="store-detail"]`.
- **Specifications** (`#nav-specification`) show about half the rows until "Mehr
  anzeigen" / "Show more" (`[class*="specification--btn"]`) is clicked. The button
  toggles, so the script clicks it once and clicks again only if the list got shorter.
- **Variants:** `[class*="sku-item--property"]`; the option label is the image's `alt`
  or the text, the selected one has a `sku-item--selected` class.
- **Gallery:** `[class*="slider--img"] img`. URLs carry size suffixes
  (`….jpg_220x220q75.jpg_.avif`, `….jpg?has_lang=1&ver=2_…`); cutting after the first
  image extension gives the full-size file. The gallery also contains every variant's
  picture, which the sheet drops because the variants list shows them.
- **Description** loads only when scrolled into view, into a shadow root inside
  `#product-description`. The script scrolls to `#nav-description`, waits up to 10 s,
  and scrolls back.
- **Description junk:** sellers put store banners and category tiles (often 20+) into
  the description. They are always images wrapped in a link (to `/store/group/…` or
  other items), so linked images are dropped, plus images narrower than 300 px. Seen on
  item 4000049991220: 36 images, 10 kept, all of them the real data sheet.
- **The description is not reachable by URL.** It comes from
  `pdp.aliexpress-media.com/product/description/pc/v2/<locale>/desc.htm?productId=…&key=…&token=…`;
  key and token appear only in the response of the signed `mtop.aliexpress.pdp.pc.query`
  call, not in the page HTML. Reading the rendered DOM is the reliable way.
- **Print:** images taller than one A4 page get cut across pages, so print CSS caps
  description images at 260 mm. The print button switches all images to eager loading
  and waits for them first.

## Testing

Headless Chromium loads the unpacked extension and AliExpress item pages (verified
2027-01-02). Open the item, click `#ax-open` over CDP, wait for the `sheet.html` target,
then use `Page.printToPDF` on it to check the PDF. See `../DEVELOPMENT.md` for the
command line and how the extension ID is derived.

Tested on item 4000049991220 only (German locale, image-only description). Not yet
tested: a description with real text and tables, other locales, items without variants.

## Ideas

- Text from description images: local OCR (Tesseract.js) or a vision model through the
  user's own API key, for a searchable spec table.
