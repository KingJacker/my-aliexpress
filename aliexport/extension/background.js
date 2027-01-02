// AliExport: opens sheet.html next to the item tab, and lets the
// toolbar icon start collecting on an item page.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== "open-sheet" || !/^\d+$/.test(String(msg.id))) return;
  const tab = sender.tab || {};
  chrome.tabs.create({
    url: chrome.runtime.getURL("sheet.html?id=" + msg.id),
    index: typeof tab.index === "number" ? tab.index + 1 : undefined,
    openerTabId: tab.id,
  });
});

chrome.action.onClicked.addListener((tab) => {
  // No content script outside item pages: the message then fails quietly.
  chrome.tabs.sendMessage(tab.id, { type: "collect" }).catch(() => {});
});
