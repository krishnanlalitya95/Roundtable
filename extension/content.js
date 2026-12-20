// Runs inside chatgpt.com, claude.ai and gemini.google.com.
// It only acts when the extension's own background worker asks it to.
(() => {
  if (window.__airtLoaded) return;
  window.__airtLoaded = true;

  const providerId = airtProviderForHost(location.hostname);
  if (!providerId) return;
  const P = AIRT_PROVIDERS[providerId];
  let busy = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function first(selectors, { mustBeVisible = true } = {}) {
    for (const s of selectors) {
      const all = Array.from(document.querySelectorAll(s));
      const hit = mustBeVisible ? all.find(visible) : all[0];
      if (hit) return hit;
    }
    return null;
  }

  function responses() {
    for (const s of P.responses) {
      const all = document.querySelectorAll(s);
      if (all.length) return Array.from(all);
    }
    return [];
  }

  let currentPrompt = "";

  // Fallback for sites without known reply markup: the text that appears on
  // the page after the last copy of the message we sent.
  function textAfterPrompt() {
    if (!currentPrompt) return "";
    const main = document.querySelector("main") || document.body;
    const page = main.innerText || "";
    const probe = currentPrompt.trim().split("\n").pop().slice(-60);
    const at = probe ? page.lastIndexOf(probe) : -1;
    if (at < 0) return "";
    const composer = first(P.input);
    let tail = page.slice(at + probe.length).trim();
    const draft = composer ? (composer.innerText || composer.value || "").trim() : "";
    if (draft && tail.endsWith(draft)) tail = tail.slice(0, -draft.length).trim();
    return tail;
  }

  function lastResponseText() {
    const all = responses();
    if (!all.length) return P.textFallback ? textAfterPrompt() : "";
    return (all[all.length - 1].innerText || "").trim();
  }

  function responseCount() {
    const n = responses().length;
    return n || (P.textFallback && textAfterPrompt() ? 1 : 0);
  }

  function isGenerating() {
    if (P.streaming && document.querySelector(P.streaming)) return true;
    return !!first(P.stop);
  }

  async function waitFor(fn, timeoutMs, stepMs = 250) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(stepMs);
    }
    return null;
  }

  function report(type, data) {
    try {
      chrome.runtime.sendMessage({ type, provider: providerId, ...data });
    } catch (e) {
      /* extension reloaded; nothing to do */
    }
  }

  async function selectModel(label) {
    const want = label.trim().toLowerCase();
    const button = await waitFor(() => first(P.modelButton), 4000);
    if (!button) return "Couldn’t find the model menu, so the current model was used.";
    if ((button.innerText || "").toLowerCase().includes(want)) return null;
    button.click();
    await sleep(700);
    const items = [];
    for (const s of AIRT_MENU_ITEMS) document.querySelectorAll(s).forEach((el) => visible(el) && items.push(el));
    const matches = items
      .filter((el) => (el.innerText || "").toLowerCase().includes(want))
      .sort((a, b) => (a.innerText || "").length - (b.innerText || "").length);
    if (!matches.length) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return `No “${label}” option in the model menu, so the current model was used.`;
    }
    matches[0].click();
    await sleep(600);
    return null;
  }

  async function typePrompt(text) {
    const input = await waitFor(() => first(P.input), 15000);
    if (!input) throw new Error("Couldn’t find the message box. Are you signed in on this site?");
    input.focus();

    if (input.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return input;
    }

    // Clear anything already typed, then paste (keeps line breaks in rich editors).
    document.execCommand("selectAll", false);
    document.execCommand("delete", false);
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    await sleep(300);

    const probe = text.trim().slice(0, 20);
    if (!(input.innerText || "").includes(probe)) {
      document.execCommand("insertText", false, text);
      await sleep(200);
    }
    if (!(input.innerText || "").trim()) throw new Error("Couldn’t type into the message box.");
    return input;
  }

  async function clickSend(input) {
    const button = await waitFor(() => {
      const b = first(P.send);
      return b && !b.disabled && b.getAttribute("aria-disabled") !== "true" ? b : null;
    }, 5000);
    if (button) {
      button.click();
      return;
    }
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
  }

  async function run({ jobId, prompt, model }) {
    if (busy) {
      report("error", { jobId, error: `${P.name} is still answering the last message.` });
      return;
    }
    busy = true;
    try {
      report("progress", { jobId, status: "starting", text: "" });

      // Wait for the page to be ready (signed-in composer present).
      await waitFor(() => first(P.input), 20000);

      let warning = null;
      if (model && model.toLowerCase() !== "auto") warning = await selectModel(model);

      currentPrompt = "";
      const countBefore = responses().length;
      const textBefore = lastResponseText();

      const input = await typePrompt(prompt);
      await clickSend(input);
      currentPrompt = prompt;
      report("progress", { jobId, status: "sent", text: "", warning });

      const started = await waitFor(
        () => responseCount() > countBefore || (lastResponseText() && lastResponseText() !== textBefore) || isGenerating(),
        90000,
        500
      );
      if (!started) throw new Error("No reply appeared after 90 seconds.");

      let lastText = "";
      let stableTicks = 0;
      const deadline = Date.now() + 15 * 60 * 1000;
      while (Date.now() < deadline) {
        await sleep(1000);
        const t = responseCount() > countBefore ? lastResponseText() : "";
        if (t !== lastText) {
          lastText = t;
          stableTicks = 0;
          report("progress", { jobId, status: "writing", text: t, warning });
        } else if (t && !isGenerating()) {
          stableTicks += 1;
          if (stableTicks >= 3) break;
        }
      }
      report("done", { jobId, text: lastText, warning });
    } catch (e) {
      report("error", { jobId, error: e.message || String(e) });
    } finally {
      busy = false;
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return;
    if (msg.type === "ping") {
      sendResponse({ ok: true, provider: providerId, signedIn: !!first(P.input) });
      return;
    }
    if (msg.type === "run") {
      sendResponse({ ok: true });
      run(msg);
    }
  });
})();
