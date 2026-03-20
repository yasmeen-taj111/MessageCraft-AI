// ================================================================
// background.js — MessageCraft AI v5.0
// Service worker: context menu, selection store, text replacement
// ================================================================

let lastSelectedText = "";
let lastTabId = null;
let lastFrameId = 0;

// ── Context menu: register once ──
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "improve-with-ai",
      title: "✨ Improve with AI",
      contexts: ["selection"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "improve-with-ai" && info.selectionText) {
    lastSelectedText = info.selectionText.trim();
    lastTabId = tab.id;
    lastFrameId = info.frameId ?? 0;
    chrome.action.openPopup().catch(() => { });
  }
});

// ── Message router ──
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  // Popup fetches stored selection
  if (msg.type === "GET_SELECTED_TEXT") {
    sendResponse({ text: lastSelectedText, tabId: lastTabId });
    lastSelectedText = ""; // clear after reading so stale text doesn't persist
    return true;
  }

  // Content script pushes new selection
  if (msg.type === "SELECTION_UPDATED") {
    if (msg.text?.trim()) {
      lastSelectedText = msg.text.trim();
      lastTabId = sender.tab?.id ?? lastTabId;
    }
    // respond quickly — don't block content script
    sendResponse({ ok: true });
    return true;
  }

  // Popup requests text replacement in active tab
  if (msg.type === "REPLACE_TEXT") {
    const targetTab = msg.tabId || lastTabId;
    const targetFrame = lastFrameId || 0;
    if (!targetTab) {
      sendResponse({ success: false, error: "No tab ID." });
      return true;
    }
    chrome.scripting.executeScript({
      target: { tabId: targetTab, frameIds: [targetFrame] },
      func: pageReplace,
      args: [msg.newText],
    })
      .then(() => sendResponse({ success: true }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // async
  }
});

function pageReplace(newText) {
  const ae = document.activeElement;
  if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) {
    const s = ae.selectionStart;
    const e = ae.selectionEnd;
    ae.value = ae.value.slice(0, s) + newText + ae.value.slice(e);
    ae.setSelectionRange(s, s + newText.length);
    ae.dispatchEvent(new Event("input", { bubbles: true }));
    ae.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const r = sel.getRangeAt(0);
    r.deleteContents();
    const tn = document.createTextNode(newText);
    r.insertNode(tn);
    r.setStartAfter(tn);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    tn.parentElement?.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
  }
}