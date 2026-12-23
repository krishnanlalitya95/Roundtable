// Stream parsers for the AI sites' own answer streams, tapped in the page by
// the background worker's fetch/XHR tee (see installStreamTeeInPage in
// background.js) and handed here chunk by chunk from content.js.
//
// Each parser is stateful per run: feed(chunkText) -> { text } with the
// cumulative best-effort answer text so far, or null when nothing readable
// has arrived yet. flush() parses whatever is left buffered at stream end.
// Parsing is best-effort by design: the DOM reply stays the fallback, and a
// parser that finds nothing simply never beats it.
//
// Loaded as a content script before content.js (window.RTStream); also
// require()-able in node for tests via the module.exports guard at the end.
(function (root) {
  "use strict";

  // Which requests carry an answer stream, per provider. The tee in the page
  // keeps its own copy of these hints (it must be self-contained); this copy
  // lets the content script double-check what it was handed, and lets tests
  // pin the shapes down. Keep the two in step.
  const STREAM_HINTS = {
    // POST /backend-api/conversation (older) or /backend-api/f/conversation,
    // but not the title/prepare side requests on the same prefix.
    chatgpt: (url, method) =>
      method === "POST" &&
      /\/backend-api\/(f\/)?conversation(\/|\?|$)/.test(url) &&
      !/(gen_title|prepare|init|autosave)/.test(url),
    // POST /api/organizations/<id>/chat_conversations/<id>/completion
    claude: (url, method) =>
      method === "POST" && /chat_conversations\/[^/?]+\/completion(\?|$)/.test(url),
    // Gemini's generate call; batchexecute carries other RPCs too, so the
    // generic parser + DOM preference have to absorb the noise.
    gemini: (url, method) =>
      method === "POST" && /(StreamGenerate|batchexecute)/.test(url),
    // Best-effort: muse.ai / meta.ai generate-ish POSTs, minus the
    // housekeeping endpoints that would only add noise.
    muse: (url, method) =>
      method === "POST" &&
      /(generate|chat|completion|message|stream)/i.test(url) &&
      !/(auth|login|logout|settings|upload|feedback|telemetry|analytics|\/log\b|presence|typing)/i.test(url),
  };

  function isStreamUrl(provider, url, method) {
    const hint = STREAM_HINTS[provider];
    if (!hint || typeof url !== "string") return false;
    try {
      return !!hint(url, String(method || "GET").toUpperCase());
    } catch (e) {
      return false;
    }
  }

  // Split an SSE buffer into complete events' data payloads, keeping the
  // incomplete tail buffered for the next chunk.
  function sseEvents(buffer) {
    const events = [];
    const parts = buffer.split(/\r?\n\r?\n/);
    const rest = parts.pop();
    for (const part of parts) {
      const data = [];
      for (const line of part.split(/\r?\n/)) {
        if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (data.length) events.push(data.join("\n"));
    }
    return { events, rest };
  }

  // A parser whose feed/flush share one event handler. `handle(payload)`
  // updates state; `current()` returns the best text so far ("" for none).
  function sseParser(handle, current) {
    let buffer = "";
    const out = () => {
      const text = current();
      return text ? { text } : null;
    };
    return {
      feed(chunk) {
        if (typeof chunk !== "string" || !chunk) return out();
        buffer += chunk;
        // A runaway buffer means the shape isn't SSE after all; keep only
        // the tail so memory stays bounded and later events can still land.
        if (buffer.length > 2 * 1024 * 1024) buffer = buffer.slice(-512 * 1024);
        const split = sseEvents(buffer);
        buffer = split.rest;
        for (const ev of split.events) handle(ev);
        return out();
      },
      flush() {
        if (buffer.trim()) {
          const split = sseEvents(buffer + "\n\n");
          for (const ev of split.events) handle(ev);
          buffer = "";
        }
        return out();
      },
      text: current,
    };
  }

  function partsText(message) {
    const parts = message && message.content && message.content.parts;
    if (!Array.isArray(parts)) return "";
    return parts.filter((p) => typeof p === "string").join("");
  }

  // ChatGPT: SSE where message.content.parts holds cumulative text (older
  // shape, sometimes nested under a delta's v), and newer delta events append
  // with { v: "..." } aimed at the content parts. Handle both, keep longest.
  function chatgptParser() {
    let best = "";
    let appended = "";
    const consider = (text) => {
      if (typeof text === "string" && text.length > best.length) best = text;
    };
    return sseParser(
      (ev) => {
        if (ev === "[DONE]") return;
        let j;
        try {
          j = JSON.parse(ev);
        } catch (e) {
          return;
        }
        if (!j || typeof j !== "object") return;
        const message = j.message || (j.v && typeof j.v === "object" ? j.v.message : null);
        // Never let the echoed user turn pose as the answer.
        if (message && !(message.author && message.author.role === "user")) {
          consider(partsText(message));
        }
        if (typeof j.v === "string" && (!j.p || /content\/parts/.test(j.p))) {
          appended += j.v;
          consider(appended);
        }
      },
      () => best
    );
  }

  // Claude: SSE content_block_delta events append delta.text; the older
  // shape sends { completion: "..." } cumulatively. Thinking deltas
  // (delta.thinking) are not answer text and are left out.
  function claudeParser() {
    let text = "";
    return sseParser(
      (ev) => {
        let j;
        try {
          j = JSON.parse(ev);
        } catch (e) {
          return;
        }
        if (!j || typeof j !== "object") return;
        if (j.delta && typeof j.delta.text === "string") text += j.delta.text;
        else if (
          j.type === "content_block_start" &&
          j.content_block &&
          j.content_block.type === "text" &&
          typeof j.content_block.text === "string" &&
          j.content_block.text.length > text.length
        ) {
          text = j.content_block.text;
        } else if (typeof j.completion === "string" && j.completion.length > text.length) {
          text = j.completion;
        }
      },
      () => text
    );
  }

  // Gemini / Muse: no stable documented shape. Best-effort: pull long JSON
  // string values that look like prose and keep the longest, which on these
  // sites is usually the cumulative answer. Raw chunks still go through
  // mediaUrls() in the caller, and the DOM reply wins whenever it's longer.
  function genericParser() {
    let best = "";
    const consider = (chunk) => {
      const strings = chunk.match(/"((?:[^"\\]|\\.){40,})"/g) || [];
      for (const s of strings) {
        let v;
        try {
          v = JSON.parse(s);
        } catch (e) {
          continue;
        }
        if (
          typeof v === "string" &&
          v.length > best.length &&
          /[a-z]{3,} [a-z]{3,}/i.test(v) &&
          !/^https?:/i.test(v) &&
          // Reject payload plumbing: mostly punctuation/escapes, no prose.
          (v.match(/[a-z]/gi) || []).length > v.length * 0.4
        ) {
          best = v;
        }
      }
    };
    return {
      feed(chunk) {
        if (typeof chunk === "string" && chunk) {
          try {
            consider(chunk);
          } catch (e) {}
        }
        return best ? { text: best } : null;
      },
      flush() {
        return best ? { text: best } : null;
      },
      text: () => best,
    };
  }

  function makeParser(provider) {
    if (provider === "chatgpt") return chatgptParser();
    if (provider === "claude") return claudeParser();
    return genericParser();
  }

  // Media URLs inside a raw stream chunk: file-extension URLs anywhere, plus
  // the AI sites' media CDNs, whose URLs often carry no extension at all
  // (files.oaiusercontent.com/file-…?se=…). Icon/avatar/logo URLs are
  // plumbing, not reply media, and are dropped.
  const MEDIA_RE =
    /https?:\/\/[^\s"'\\<>]+?\.(?:png|jpe?g|webp|gif|mp4|webm|mov)(?:\?[^\s"'\\<>]*)?/gi;
  const MEDIA_HOST_RE =
    /https?:\/\/(?:[a-z0-9-]+\.)*(?:oaiusercontent\.com|googleusercontent\.com|fbcdn\.net|googlevideo\.com)\/[^\s"'\\<>]+/gi;

  function mediaUrls(text) {
    if (typeof text !== "string" || !text) return [];
    // Stream payloads escape URLs JSON-style: \/ and &.
    const plain = text.replace(/\\\//g, "/").replace(/\\u0026/gi, "&");
    const found = (plain.match(MEDIA_RE) || []).concat(plain.match(MEDIA_HOST_RE) || []);
    const out = [];
    const seen = new Set();
    for (let url of found) {
      url = url.replace(/[)\]}>,;.]+$/, "");
      if (/(favicon|icon|logo|avatar|sprite|emoji)/i.test(url)) continue;
      if (!seen.has(url)) {
        seen.add(url);
        out.push(url);
      }
    }
    return out;
  }

  // Pure completion decision for one polling tick. The caller tracks how
  // long the best text/media signature has been unchanged (stableMs; any
  // change resets it, so a genuinely streaming long answer never trips
  // this). Generating signals are positive evidence only, and even a
  // positive signal cannot hold a stable, complete-looking answer hostage
  // forever: hidden tabs keep stale stop buttons/spinners in the DOM, and
  // a hung stream never ends. Those finish as "stable-cap" with a warning.
  function completionDecision(o) {
    o = o || {};
    const stableMs = Math.max(0, o.stableMs || 0);
    if (!o.hasContent) return { finish: false, reason: "empty" };
    if (o.finishedSign && stableMs >= 1000 && !o.streamActive)
      return { finish: true, reason: "finished" };
    if (o.streamEnded && stableMs >= 2000)
      return { finish: true, reason: "stream" };
    if (!o.generating && !o.streamActive) {
      const need = o.wantsMedia && o.hasMedia ? 4000 : o.sawGenerating ? 3000 : 8000;
      if (stableMs >= need) return { finish: true, reason: "stable" };
      return { finish: false, reason: "settling" };
    }
    const cap = o.strongGenerating || o.streamActive ? 30000 : 15000;
    if (stableMs >= cap) return { finish: true, reason: "stable-cap", warning: true };
    return { finish: false, reason: "generating" };
  }

  const api = { makeParser, mediaUrls, isStreamUrl, completionDecision };
  root.RTStream = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
