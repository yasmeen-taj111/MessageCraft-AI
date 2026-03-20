// ================================================================
// content.js — MessageCraft AI v6.2
//
// WhatsApp Web fix (definitive):
// WhatsApp renders messages in span elements inside a div[data-testid]
// structure. Text selection via mouse works but selection is lost when
// user moves focus to open the extension popup.
//
// Solution: on every selectionchange + mouseup, we capture AND store
// the selection text in a module-level variable. When the popup queries
// GET_SELECTION we return the STORED text, not a live read (which would
// be empty because focus moved to the popup).
// ================================================================
(function () {
  "use strict";

  if (window._mcLoaded) return;
  window._mcLoaded = true;

  // ── Persistent store — survives focus loss ──
  let _storedText = "";   // last meaningful selection on this page
  let _timer = null;

  // ── Capture from all sources ──
  function captureSelection() {
    // 1. Standard window selection (works for all sites incl. WhatsApp)
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const t = sel.toString().trim();
      if (t.length > 1) return t;
    }
    // 2. Active input / textarea
    const ae = document.activeElement;
    if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) {
      const s = ae.selectionStart ?? 0;
      const e = ae.selectionEnd ?? 0;
      if (e > s) return ae.value.slice(s, e).trim();
    }
    return "";
  }

  // ── On any selection event, capture and store ──
  function onSelectionEvent() {
    clearTimeout(_timer);
    _timer = setTimeout(() => {
      const text = captureSelection();
      if (text && text.length > 1) {
        _storedText = text;
        // Also push to background so context-menu path works
        try {
          chrome.runtime.sendMessage({ type: "SELECTION_UPDATED", text });
        } catch (_) { /* extension reloaded */ }
      }
    }, 80);
  }

  // ── Listen on every relevant event ──
  document.addEventListener("selectionchange", onSelectionEvent);
  document.addEventListener("mouseup", onSelectionEvent);
  document.addEventListener("keyup", onSelectionEvent);
  document.addEventListener("touchend", onSelectionEvent);

  // ── Also capture on mousedown of the extension icon area ──
  // When user releases mouse after selecting text, store it immediately
  document.addEventListener("mousedown", () => {
    // If there's a current selection when a new click starts, preserve it
    const sel = window.getSelection();
    if (sel && sel.toString().trim().length > 1) {
      _storedText = sel.toString().trim();
    }
  });

  // ── Patch same-origin iframes ──
  function patchIframe(iframe) {
    try {
      const doc = iframe.contentDocument;
      if (!doc || doc.__mcP) return;
      doc.__mcP = true;
      doc.addEventListener("selectionchange", onSelectionEvent);
      doc.addEventListener("mouseup", onSelectionEvent);
    } catch (_) { }
  }
  document.querySelectorAll("iframe").forEach(patchIframe);
  new MutationObserver(muts => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.tagName === "IFRAME") patchIframe(n);
      n.querySelectorAll?.("iframe").forEach(patchIframe);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ── Message listener ──
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

    if (msg.type === "GET_SELECTION") {
      // Return stored text (survives focus loss when popup opens)
      const live = captureSelection();
      const text = live || _storedText;
      sendResponse({ text });
      // Don't clear _storedText here — popup may query multiple times
      return true;
    }

    if (msg.type === "REPLACE_SELECTION") {
      doReplace(msg.newText);
      _storedText = "";
      sendResponse({ success: true });
      return true;
    }
  });

  // ── Text replacement ──
  function doReplace(newText) {
    const ae = document.activeElement;

    if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) {
      const s = ae.selectionStart ?? 0;
      const e = ae.selectionEnd ?? 0;
      const proto = ae.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      const nv = ae.value.slice(0, s) + newText + ae.value.slice(e);
      if (setter) setter.call(ae, nv); else ae.value = nv;
      ae.setSelectionRange(s, s + newText.length);
      ae.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: newText }));
      ae.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    // contenteditable (WhatsApp, Gmail, LinkedIn, Notion…)
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(newText);
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      const parent = node.parentElement;
      if (parent) {
        parent.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: newText }));
        parent.dispatchEvent(new Event("change", { bubbles: true }));
        parent.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "End", keyCode: 35 }));
      }
    }
  }

  console.log("[MessageCraft AI v6.2] content script ready");
})();