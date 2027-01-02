# Changelog

## 1.2.0 (2026-12-27)

- Store rating chip on search cards of items you opened before ("Seen · 98.6% · 2.6M",
  green, amber or red). Item pages now also remember which store sells the item
  (`itemStores`, up to 5,000 items). Search cards don't name the store, so items never
  opened stay unmarked. New popup switch; "Clear" also clears the item list.
- Option to hide search cards of opened items from risky stores: off (default), red
  only, or red and amber. Works with the chip switched off too. The search bar counts
  the hidden cards.

## 1.1.0 (2026-12-22)

- New icon (shopping bag with a check mark).
- Redesigned settings popup: toggle switches, segmented control for ads, count of
  remembered stores with a "Clear" button, link to the GitHub page.
- Redesigned search toolbar: pill with logo, "Most orders" toggle and an ad-mode
  segmented control.
- Prettier order-count tags, "Just this item" button and "Paid ad" label (marked ads
  return to full color on hover).

## 1.0.0 (2026-12-22)

First release.

- Hide, mark or show paid search ads (detected by the `aem_p4p_detail` link marker).
- Sort loaded search results by order count; show the count on each card.
- "Just this item" link on bundle-deal cards and on the bundle page.
- Floating store trust badge on item pages, expands on click.
- Store rating chips in the shopping cart, from store numbers remembered on item pages.
- Settings popup; floating search toolbar for sort and ad mode.
