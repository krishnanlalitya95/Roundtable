// Stream parsers for the AI sites' own answer streams, tapped in the page by
// the background worker's fetch/XHR tee (see installStreamTeeInPage in
// background.js) and handed here chunk by chunk from content.js.
//
// Each parser is stateful per run: feed(chunkText) -> { text, citations }
// with the cumulative best-effort answer text and source links so far, or
// null when nothing readable has arrived yet. flush() parses whatever is
// left buffered at stream end; parser.citations() returns the sources seen.
// Parsing is best-effort by design: the DOM reply stays the fallback, and a
// parser that finds nothing simply never beats it.
//
// This file also holds the pure helpers shared by content/background:
// HTML->markdown conversion over a node-like tree, formatting-aware
// best-text choice, and citation extraction/cleaning. They use only
// nodeType/tagName/childNodes/getAttribute, so node tests can fake a DOM.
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

  // ---------- Citations ----------
  // A citation is { url, title }: https only, deduped by normalised URL
  // (tracking parameters, fragment and a leading www. don't make a new
  // source), capped so a link-heavy reply can't flood the card.
  const MAX_CITATIONS = 12;
  // Hosts that serve reply media or provider plumbing, never sources.
  const CITATION_HOST_BLOCK =
    /(^|\.)(googleusercontent\.com|oaiusercontent\.com|fbcdn\.net|googlevideo\.com|gstatic\.com|googleapis\.com|anthropic\.com|meta\.ai|muse\.ai|chatgpt\.com|claude\.ai)$/i;
  const CITATION_FILE_EXT =
    /\.(png|jpe?g|webp|gif|svg|ico|mp4|webm|mov|mp3|wav|zip|tar|gz|pdf|docx?|xlsx?|pptx?|csv|bin|exe|dmg)$/i;
  const PROVIDER_HOSTS = {
    chatgpt: "chatgpt.com",
    claude: "claude.ai",
    gemini: "gemini.google.com",
    muse: "muse.ai",
  };

  function citationUrl(raw, providerHost) {
    if (typeof raw !== "string") return null;
    let u;
    try {
      u = new URL(raw.trim());
    } catch (e) {
      return null;
    }
    // Google's redirect wrapper: the source is its q target.
    if (/(^|\.)google\.[a-z.]+$/i.test(u.hostname) && u.pathname === "/url") {
      const target = u.searchParams.get("q") || u.searchParams.get("url");
      if (target) return citationUrl(target, providerHost);
      return null;
    }
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    if (!host.includes(".") || host === "localhost") return null;
    if (providerHost && (host === providerHost || host.endsWith("." + providerHost))) return null;
    if (CITATION_HOST_BLOCK.test(host)) return null;
    if (/bard-robins|media_gen_templates|img_effect/i.test(u.pathname)) return null;
    if (host === "gemini.google.com" || host === "accounts.google.com") return null;
    if (CITATION_FILE_EXT.test(u.pathname)) return null;
    u.hash = "";
    for (const key of Array.from(u.searchParams.keys())) {
      if (/^(utm_|fbclid$|gclid$|dclid$|msclkid$|mc_cid$|mc_eid$|igshid$|ref_src$)/i.test(key))
        u.searchParams.delete(key);
    }
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
    return u;
  }
  const citationKey = (u) =>
    u.hostname.replace(/^www\./, "") + u.pathname + (u.search ? "?" + u.searchParams.toString() : "");
  function citationTitle(raw, u) {
    let title = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
    title = title.replace(/^["'“”]+|["'“”]+$/g, "").trim();
    // A bare number ("1"), the URL itself, or UI words aren't a title.
    if (
      !title ||
      title.length < 3 ||
      /^[\d\s.[\]()]+$/.test(title) ||
      /^https?:\/\//i.test(title) ||
      /^(copy|share|open|source|sources|link|download|view|more)$/i.test(title)
    )
      title = u.hostname.replace(/^www\./, "");
    return title.slice(0, 160);
  }
  // Merge any number of citation lists (or bare URL strings) into one
  // cleaned, deduped list. opts: { providerHost } or { provider }.
  function mergeCitations() {
    const lists = Array.from(arguments);
    let opts = {};
    if (lists.length && lists[lists.length - 1] && !Array.isArray(lists[lists.length - 1]) &&
        typeof lists[lists.length - 1] === "object" && !lists[lists.length - 1].url)
      opts = lists.pop();
    const providerHost = opts.providerHost || PROVIDER_HOSTS[opts.provider] || "";
    const byKey = new Map();
    for (const list of lists) {
      for (const item of Array.isArray(list) ? list : [list]) {
        if (!item) continue;
        const rawUrl = typeof item === "string" ? item : item.url || item.href;
        const u = citationUrl(rawUrl, providerHost);
        if (!u) continue;
        const key = citationKey(u);
        const title = citationTitle(typeof item === "string" ? "" : item.title || item.name, u);
        const prev = byKey.get(key);
        if (!prev) {
          if (byKey.size >= MAX_CITATIONS) continue;
          byKey.set(key, { url: u.toString(), title });
        } else if (prev.title === u.hostname.replace(/^www\./, "") && title !== prev.title) {
          prev.title = title; // a real title beats the hostname placeholder
        }
      }
    }
    return Array.from(byKey.values());
  }

  // Source-looking URLs in raw stream text (Gemini/Muse have no stable
  // citation shape). Stricter than structured extraction: provider and
  // Google plumbing hosts are out, and a bare homepage path is plumbing
  // far more often than it is a source.
  function citationsFromText(text, opts) {
    if (typeof text !== "string" || !text) return [];
    const plain = text.replace(/\\\//g, "/").replace(/\\u0026/gi, "&");
    const out = [];
    for (const match of plain.matchAll(/https:\/\/[^\s"'\\<>)\]}]+/g)) {
      const raw = match[0];
      // A URL running to the very end of a chunk may be split across
      // chunks; the caller rescans with an overlap tail, so skip it for
      // now rather than collecting a truncated source.
      if (opts && opts.requireTerminated && match.index + raw.length >= plain.length) continue;
      const cleaned = raw.replace(/[.,;:!?]+$/, "");
      const u = citationUrl(cleaned, (opts && opts.providerHost) || PROVIDER_HOSTS[opts && opts.provider] || "");
      if (!u) continue;
      if (/(^|\.)google\.[a-z.]+$/i.test(u.hostname)) continue;
      if (u.pathname === "/" && !u.search) continue;
      out.push({ url: u.toString(), title: "" });
    }
    return mergeCitations(out, opts || {});
  }

  // Citations inside a parsed stream payload: ChatGPT annotations /
  // content_references / message metadata, Claude citation deltas and
  // web-search result blocks, and any {url,title} under a source-ish key.
  // The echoed user turn is never a source.
  function citationsFromValue(value, opts) {
    const found = [];
    const seen = new Set();
    let budget = 6000;
    const sourceish = /citation|annotation|content_?reference|reference|sources?|search_?result|web_?search|grounding/i;
    const walk = (v, keyHint, depth) => {
      if (!v || depth > 9 || budget-- <= 0) return;
      if (typeof v === "string") {
        if (sourceish.test(keyHint || "")) found.push(...citationsFromText(v, opts || {}));
        return;
      }
      if (typeof v !== "object" || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v)) {
        for (const item of v) walk(item, keyHint, depth + 1);
        return;
      }
      if ((v.author && v.author.role === "user") || v.role === "user") return;
      const url = v.url || v.href || v.link || v.source_url || v.sourceUrl;
      const type = typeof v.type === "string" ? v.type : "";
      const title = v.title || v.name || v.document_title || v.source_title || v.page_title;
      if (
        typeof url === "string" &&
        (sourceish.test(keyHint || "") || sourceish.test(type) || (typeof title === "string" && title.trim()))
      ) {
        found.push({ url, title: typeof title === "string" ? title : "" });
      }
      for (const [key, child] of Object.entries(v)) {
        if (key === "author") continue;
        walk(child, key, depth + 1);
      }
    };
    walk(value, "", 0);
    return mergeCitations(found, opts || {});
  }


  // ---------- Protocol junk guard ----------
  // Gemini's batchexecute (and Muse's payloads) double-encode: the longest
  // JSON string in a chunk is often an inner protocol blob —
  // `]]],["style",null,null,[[["<uuid>",["@creator"],"https://www.gstatic.com/
  // bard-robins/media_gen_templates/...webp"]],... "img_effect",...]` — which
  // is letter-dense enough to pass a naive prose check and, being long, beat
  // the real caption/DOM read and rendered raw in the card (image mode,
  // 2026-12-23). Junk is recognised by plumbing markers and by JSON density:
  // repeated nulls, quoted-comma fragments, nested array brackets, UUIDs.
  // Real prose/markdown — even code-heavy answers — does not look like this:
  // code has no `",null,"` runs and no template-creator markers.
  const PROTOCOL_MARKERS =
    /media_gen_templates|bard-robins|img_effect|media[_-]?gen[_-]?templates/i;
  function isProtocolJunk(text) {
    if (typeof text !== "string" || !text) return false;
    if (PROTOCOL_MARKERS.test(text)) return true;
    const len = text.length;
    const count = (re) => (text.match(re) || []).length;
    const nulls = count(/,null(?=[,\]])/g) + count(/\[null(?=[,\]])/g);
    const quotedCommas = count(/"\s*,\s*"/g);
    const nestBrackets = count(/\[\[|\]\]/g);
    const uuids = count(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi);
    const jsonPunct = count(/[\[\]{}"]/g);
    if (nulls >= 3) return true;
    if (uuids >= 2 && (nulls >= 1 || nestBrackets >= 2 || quotedCommas >= 2)) return true;
    if (quotedCommas >= 4 && nestBrackets >= 2) return true;
    if (nestBrackets >= 4 && (nulls >= 1 || quotedCommas >= 2)) return true;
    // Starts like an array fragment and stays punctuation-dense.
    if (/^\s*[\]}]/.test(text) && jsonPunct / len > 0.06) return true;
    if (len > 200 && jsonPunct / len > 0.12 && quotedCommas >= 3) return true;
    return false;
  }
  // Plausible answer prose for the generic (Gemini/Muse) parser. In media
  // modes the stream text is only a caption — the preview is primary — so
  // the bar is stricter: short-ish, sentence-like, no URL/UUID plumbing.
  function isPlausibleProse(text, opts) {
    if (typeof text !== "string" || !text.trim()) return false;
    if (isProtocolJunk(text)) return false;
    if (/^https?:/i.test(text.trim())) return false;
    const letters = (text.match(/[a-z]/gi) || []).length;
    const mediaMode = !!(opts && opts.mediaMode);
    if (letters <= text.length * (mediaMode ? 0.55 : 0.4)) return false;
    if (!/[a-z]{3,} [a-z]{3,}/i.test(text)) return false;
    if (mediaMode) {
      if (text.length > 1200) return false;
      if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text)) return false;
      if ((text.match(/https?:\/\//g) || []).length > 1) return false;
      if ((text.match(/[\[\]{}"]/g) || []).length / text.length > 0.04) return false;
    }
    return true;
  }

  // ---------- Best text: formatting beats flattening ----------
  // How much markdown structure a text carries. A flattened DOM read
  // (innerText) scores ~0; a stream/DOM markdown answer scores per
  // heading, bold run, list item, link, fence, quote and table.
  function formatScore(text) {
    if (!text) return 0;
    let score = 0;
    for (const line of text.split("\n")) {
      if (/^#{1,6}\s/.test(line)) score += 4;
      else if (/^\s*([-*+]|\d+[.)])\s+\S/.test(line)) score += 2;
      else if (/^>\s/.test(line)) score += 2;
      else if (/^\|.*\|\s*$/.test(line)) score += 2;
      else if (/^```/.test(line)) score += 4;
    }
    score += Math.min(12, (text.match(/\*\*[^*\n]+\*\*/g) || []).length * 2);
    score += Math.min(8, (text.match(/\[[^\]\n]+\]\(https:\/\/[^)\s]+\)/g) || []).length * 2);
    score += Math.min(6, (text.match(/`[^`\n]+`/g) || []).length);
    score += Math.min(6, (text.match(/~~[^~\n]+~~/g) || []).length * 2);
    return Math.min(score, 60);
  }
  // Pick the better of two reads of (roughly) the same answer. A
  // markdown-rich text is never passed over for a flattened one of similar
  // length: rich wins at >=85% of the flattened length. Beyond that,
  // length decides, with a small formatting bonus (capped at 10% of the
  // length, so a much shorter rich text can't beat a complete flat one).
  function betterText(a, b) {
    a = a || "";
    b = b || "";
    // Protocol junk is not a read of the answer at all: it never beats
    // DOM text, a caption, or even empty.
    if (isProtocolJunk(a)) a = "";
    if (isProtocolJunk(b)) b = "";
    if (!a) return b;
    if (!b || a === b) return a;
    const sa = formatScore(a);
    const sb = formatScore(b);
    const richA = sa >= 4;
    const richB = sb >= 4;
    if (richA && !richB && a.length >= b.length * 0.85) return a;
    if (richB && !richA && b.length >= a.length * 0.85) return b;
    const eff = (t, s) => t.length + Math.min(s * 3, t.length * 0.1);
    return eff(b, sb) > eff(a, sa) ? b : a;
  }

  // ---------- HTML -> markdown over a node-like tree ----------
  // Walks childNodes directly (never innerText), so a hidden/background
  // tab with content-visibility skipping still yields the full formatted
  // answer. opts: { shouldSkip(el), baseUrl } — content.js passes its
  // NOT_ANSWER selector check as shouldSkip.
  const MD_SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "SVG", "BUTTON", "INPUT", "TEXTAREA",
    "SELECT", "IFRAME", "IMG", "VIDEO", "AUDIO", "CANVAS", "NAV",
    "DETAILS", "DIALOG", "FORM",
  ]);
  const nodeTag = (node) => ((node && node.tagName) || "").toUpperCase();
  const nodeChildren = (node) => Array.from((node && node.childNodes) || []);
  function nodeAttr(node, name) {
    try {
      if (node && node.getAttribute) {
        const v = node.getAttribute(name);
        if (v != null) return v;
      }
    } catch (e) {}
    if (name === "href" && node && typeof node.href === "string") return node.href;
    if (name === "class" && node && typeof node.className === "string") return node.className;
    return null;
  }
  function mdShouldSkip(node, opts) {
    const tag = nodeTag(node);
    if (MD_SKIP_TAGS.has(tag)) return true;
    if (nodeAttr(node, "aria-hidden") === "true") return true;
    if (nodeAttr(node, "hidden") != null) return true;
    if ((nodeAttr(node, "role") || "").toLowerCase() === "button") return true;
    const cls = (nodeAttr(node, "class") || "") + " " + (nodeAttr(node, "id") || "");
    if (/(thinking|reasoning|sr-only|visually-hidden|screen-reader|cdk-visually-hidden)/i.test(cls)) return true;
    if (opts && opts.shouldSkip) {
      try {
        if (opts.shouldSkip(node)) return true;
      } catch (e) {}
    }
    return false;
  }
  // Raw descendant text (code, titles), honouring the same skips so a
  // Copy button inside a code block never lands in the fence.
  function nodeText(node, opts) {
    if (!node) return "";
    if (node.nodeType === 3) return node.nodeValue || "";
    if (node.nodeType !== 1) return "";
    if (mdShouldSkip(node, opts)) return "";
    return nodeChildren(node).map((c) => nodeText(c, opts)).join("");
  }
  const escapeMdText = (s) =>
    s.replace(/\\/g, "\\\\").replace(/\*/g, "\\*").replace(/`/g, "\\`")
      .replace(/\[/g, "\\[").replace(/\]/g, "\\]").replace(/~~/g, "\\~\\~");
  const collapseWs = (s) => s.replace(/\s+/g, " ");
  const block = (s) => (s && s.trim() ? "\n\n" + s.trim() + "\n\n" : "");
  // ** bold ** doesn't render; keep edge spaces outside the markers.
  function wrapInline(marker, inner) {
    if (!inner || !inner.trim()) return inner || "";
    const lead = /^\s/.test(inner) ? " " : "";
    const trail = /\s$/.test(inner) ? " " : "";
    return lead + marker + inner.trim() + marker + trail;
  }

  function mdChildren(node, opts) {
    return nodeChildren(node).map((c) => mdNode(c, opts)).join("");
  }
  function mdInline(node, opts) {
    return collapseWs(mdChildren(node, opts)).trim();
  }
  function mdList(node, opts) {
    const ordered = nodeTag(node) === "OL";
    let n = parseInt(nodeAttr(node, "start"), 10);
    if (!Number.isFinite(n)) n = 1;
    const lines = [];
    for (const child of nodeChildren(node)) {
      if (child.nodeType === 3) {
        if ((child.nodeValue || "").trim()) lines.push(escapeMdText(collapseWs(child.nodeValue).trim()));
        continue;
      }
      if (child.nodeType !== 1 || mdShouldSkip(child, opts)) continue;
      if (nodeTag(child) !== "LI") {
        const t = mdNode(child, opts).trim();
        if (t) lines.push(...t.split("\n"));
        continue;
      }
      const value = parseInt(nodeAttr(child, "value"), 10);
      if (ordered && Number.isFinite(value)) n = value;
      const marker = ordered ? n + ". " : "- ";
      if (ordered) n += 1;
      const indent = " ".repeat(marker.length);
      const rest = [];
      const nested = [];
      for (const part of nodeChildren(child)) {
        const t = nodeTag(part);
        if (t === "UL" || t === "OL") nested.push(mdList(part, opts));
        else rest.push(mdNode(part, opts));
      }
      const restLines = rest.join("").trim().split("\n");
      if (restLines.length === 1 && !restLines[0].trim()) {
        lines.push(marker.trim());
      } else {
        lines.push(marker + restLines[0].trim());
        for (const line of restLines.slice(1)) lines.push(line.trim() ? indent + line.trim() : "");
      }
      for (const sub of nested)
        for (const line of sub.split("\n")) lines.push(line.trim() ? indent + line : "");
    }
    return lines.join("\n");
  }
  function mdTable(node, opts) {
    const rows = [];
    const collect = (el) => {
      for (const child of nodeChildren(el)) {
        if (child.nodeType !== 1 || mdShouldSkip(child, opts)) continue;
        const t = nodeTag(child);
        if (t === "TABLE") continue; // nested table: not this one's rows
        if (t === "TR") {
          const cells = nodeChildren(child)
            .filter((c) => c.nodeType === 1 && (nodeTag(c) === "TD" || nodeTag(c) === "TH"))
            .map((c) => ({
              text: collapseWs(mdChildren(c, opts)).trim().replace(/\|/g, "\\|"),
              align: (nodeAttr(c, "align") || "").toLowerCase(),
            }));
          if (cells.length) rows.push(cells);
        } else collect(child);
      }
    };
    collect(node);
    if (!rows.length) return "";
    const cols = Math.max(...rows.map((r) => r.length));
    const pad = (r) => Array.from({ length: cols }, (_, i) => (r[i] ? r[i].text : ""));
    const sep = Array.from({ length: cols }, (_, i) => {
      const align = rows[0][i] && rows[0][i].align;
      return align === "center" ? ":---:" : align === "right" ? "---:" : "---";
    });
    const line = (cells) => "| " + cells.join(" | ") + " |";
    return [line(pad(rows[0])), line(sep), ...rows.slice(1).map((r) => line(pad(r)))].join("\n");
  }
  function mdPre(node, opts) {
    // The code element is often wrapped (ChatGPT: pre > div > header + code);
    // take the first descendant code so the header label stays out of the fence.
    let codeChild = null;
    const findCode = (el) => {
      for (const child of nodeChildren(el)) {
        if (codeChild || child.nodeType !== 1 || mdShouldSkip(child, opts)) continue;
        if (nodeTag(child) === "CODE") codeChild = child;
        else if (nodeTag(child) !== "PRE") findCode(child);
      }
    };
    findCode(node);
    const cls = (nodeAttr(node, "class") || "") + " " + (codeChild ? nodeAttr(codeChild, "class") || "" : "");
    const langMatch = cls.match(/(?:language|lang)-([a-z0-9+#-]+)/i);
    const lang = (nodeAttr(node, "data-language") || (langMatch && langMatch[1]) || "").toLowerCase();
    const raw = nodeText(codeChild || node, opts).replace(/\r\n?/g, "\n").replace(/^\n+/, "").replace(/\n+$/, "");
    if (!raw.trim()) return "";
    const longest = Math.max(0, ...(raw.match(/`+/g) || []).map((s) => s.length));
    const fence = "`".repeat(Math.max(3, longest + 1));
    return fence + lang + "\n" + raw + "\n" + fence;
  }
  function mdLink(node, opts) {
    const inner = mdInline(node, opts);
    let href = nodeAttr(node, "href") || "";
    let url = null;
    try {
      url = new URL(href, (opts && opts.baseUrl) || undefined);
    } catch (e) {}
    if (!url || url.protocol !== "https:") return inner;
    const clean = url.toString().replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
    const text = inner || collapseWs(nodeAttr(node, "aria-label") || nodeAttr(node, "title") || "").trim();
    if (!text || text === clean) return clean;
    return "[" + text + "](" + clean + ")";
  }
  function mdNode(node, opts) {
    if (!node) return "";
    if (node.nodeType === 3) return escapeMdText(collapseWs(node.nodeValue || ""));
    if (node.nodeType !== 1) return "";
    if (mdShouldSkip(node, opts)) return "";
    const tag = nodeTag(node);
    if (tag === "BR") return "\n";
    if (tag === "HR") return block("---");
    if (/^H[1-6]$/.test(tag)) {
      const text = mdInline(node, opts);
      return text ? block("#".repeat(Number(tag[1])) + " " + text) : "";
    }
    if (tag === "PRE") return block(mdPre(node, opts));
    if (tag === "UL" || tag === "OL") return block(mdList(node, opts));
    if (tag === "TABLE") return block(mdTable(node, opts));
    if (tag === "BLOCKQUOTE") {
      const inner = mdChildren(node, opts).trim().replace(/\n{3,}/g, "\n\n");
      if (!inner) return "";
      return block(inner.split("\n").map((l) => (l.trim() ? "> " + l : ">")).join("\n"));
    }
    if (tag === "STRONG" || tag === "B") return wrapInline("**", mdChildren(node, opts));
    if (tag === "EM" || tag === "I") return wrapInline("*", mdChildren(node, opts));
    if (tag === "S" || tag === "DEL" || tag === "STRIKE") return wrapInline("~~", mdChildren(node, opts));
    if (tag === "CODE") {
      const raw = collapseWs(nodeText(node, opts)).trim();
      if (!raw) return "";
      return raw.includes("`") ? "`` " + raw + " ``" : "`" + raw + "`";
    }
    if (tag === "A") return mdLink(node, opts);
    if (tag === "LI") return block("- " + mdChildren(node, opts).trim());
    if (["P", "DIV", "SECTION", "ARTICLE", "FIGURE", "FIGCAPTION", "HEADER", "FOOTER", "MAIN", "ASIDE", "ADDRESS"].includes(tag))
      return block(mdChildren(node, opts));
    return mdChildren(node, opts);
  }
  function htmlToMarkdown(root, opts) {
    if (!root) return "";
    opts = opts || {};
    // The root itself is the reply: render it even if it would be skipped
    // as a child (e.g. it carries a thinking-ish class from the site).
    let raw;
    const tag = nodeTag(root);
    if (tag === "UL" || tag === "OL" || tag === "PRE" || tag === "TABLE" || /^H[1-6]$/.test(tag))
      raw = mdNode(root, { ...opts, shouldSkip: null });
    else raw = mdChildren(root, opts);
    // Tidy blank lines outside code fences; fence contents stay verbatim.
    const out = [];
    let inFence = false;
    let blanks = 0;
    for (const line of raw.replace(/\r\n?/g, "\n").split("\n")) {
      if (/^```/.test(line.trim())) inFence = !inFence;
      if (!inFence && !line.trim()) {
        blanks += 1;
        if (blanks <= 1 && out.length) out.push("");
        continue;
      }
      blanks = 0;
      out.push(inFence || /^```/.test(line.trim()) ? line : line.replace(/\s+$/, ""));
    }
    return out.join("\n").trim();
  }

  // External source links inside a reply turn: https, not the provider's
  // own host, not media/file downloads, title from link text or labels.
  // Source chips often sit in button-like cards, so unlike the markdown
  // walk this does not skip buttons — only thinking/screen-reader chrome
  // (opts.shouldSkip, if given, should be that narrower check).
  function citationsFromNode(root, opts) {
    opts = opts || {};
    const found = [];
    const walk = (node) => {
      if (!node || node.nodeType !== 1) return;
      const tag = nodeTag(node);
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "SVG" || tag === "NAV") return;
      const cls = (nodeAttr(node, "class") || "") + " " + (nodeAttr(node, "id") || "");
      if (/(thinking|reasoning|sr-only|visually-hidden|screen-reader)/i.test(cls)) return;
      if (nodeAttr(node, "aria-hidden") === "true") return;
      if (opts.shouldSkip) {
        try {
          if (opts.shouldSkip(node)) return;
        } catch (e) {}
      }
      if (tag === "A" && nodeAttr(node, "download") == null) {
        let href = nodeAttr(node, "href") || "";
        try {
          href = new URL(href, opts.baseUrl || undefined).toString();
        } catch (e) {}
        const text = collapseWs(nodeText(node, null)).trim();
        const label = collapseWs(nodeAttr(node, "aria-label") || nodeAttr(node, "title") || "").trim();
        found.push({ url: href, title: text.length >= 3 && !/^[\d\s.[\]()]+$/.test(text) ? text : label });
      }
      for (const child of nodeChildren(node)) walk(child);
    };
    walk(root);
    return mergeCitations(found, opts);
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
  // updates state; `current()` returns the best text so far ("" for none);
  // `citations()` returns the source links seen so far.
  function sseParser(handle, current, citations) {
    let buffer = "";
    const out = () => {
      const text = current();
      const cites = citations ? citations() : [];
      return text || cites.length ? { text, citations: cites } : null;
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
      citations: citations || (() => []),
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
    let cites = [];
    const consider = (text) => {
      if (typeof text === "string" && text.length > best.length && !isProtocolJunk(text)) best = text;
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
        // Annotations / content_references / metadata sources ride along
        // in the same events (citationsFromValue skips the user turn).
        const found = citationsFromValue(j, { provider: "chatgpt" });
        if (found.length) cites = mergeCitations(cites, found, { provider: "chatgpt" });
      },
      () => best,
      () => cites
    );
  }

  // Claude: SSE content_block_delta events append delta.text; the older
  // shape sends { completion: "..." } cumulatively. Thinking deltas
  // (delta.thinking) are not answer text and are left out.
  function claudeParser() {
    let text = "";
    let cites = [];
    return sseParser(
      (ev) => {
        let j;
        try {
          j = JSON.parse(ev);
        } catch (e) {
          return;
        }
        if (!j || typeof j !== "object") return;
        if (j.delta && typeof j.delta.text === "string" && !isProtocolJunk(j.delta.text)) text += j.delta.text;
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
        // Citation deltas (delta.citation), citations on text blocks, and
        // web_search_tool_result blocks all carry url+title sources.
        const found = citationsFromValue(j, { provider: "claude" });
        if (found.length) cites = mergeCitations(cites, found, { provider: "claude" });
      },
      () => text,
      () => cites
    );
  }

  // Gemini / Muse: no stable documented shape. Best-effort: pull long JSON
  // string values that look like prose and keep the longest, which on these
  // sites is usually the cumulative answer. Raw chunks still go through
  // mediaUrls() in the caller, and the DOM reply wins whenever it's longer.
  function genericParser(provider, opts) {
    const mediaMode = !!(opts && opts.mediaMode);
    let best = "";
    let cites = [];
    let tail = "";
    const considerValue = (v, depth) => {
      if (depth > 4) return;
      if (Array.isArray(v)) {
        for (const item of v) considerValue(item, depth + 1);
        return;
      }
      if (v && typeof v === "object") {
        for (const item of Object.values(v)) considerValue(item, depth + 1);
        return;
      }
      if (typeof v !== "string") return;
      const trimmed = v.trim();
      // Double-encoded payload: the string is itself JSON (Gemini's inner
      // batchexecute array). Unwrap and judge the fields inside — the real
      // answer/caption is one of them; the blob itself never is.
      if (/^[\[{]/.test(trimmed) || isProtocolJunk(v)) {
        try {
          considerValue(JSON.parse(trimmed), depth + 1);
          return;
        } catch (e) {
          // Fragment of an inner payload: salvage only complete quoted
          // prose fields inside it, never the fragment as a whole.
          if (isProtocolJunk(v)) {
            for (const m of v.matchAll(/"((?:[^"\\]|\\.){40,})"/g)) {
              try {
                considerValue(JSON.parse(m[0]), depth + 1);
              } catch (e2) {}
            }
            return;
          }
        }
      }
      if (v.length > best.length && isPlausibleProse(v, { mediaMode })) best = v;
    };
    const consider = (chunk) => {
      const strings = chunk.match(/"((?:[^"\\]|\\.){20,})"/g) || [];
      for (const str of strings) {
        let v;
        try {
          v = JSON.parse(str);
        } catch (e) {
          continue;
        }
        // Short strings only matter as media captions; chat answers that
        // short are read from the DOM just as well.
        if (typeof v === "string" && v.length < 40 && !mediaMode) continue;
        considerValue(v, 0);
      }
    };
    const scanCitations = (chunk, final) => {
      // Keep an overlap tail so a source URL split across chunks is still
      // seen whole; dedupe absorbs the repeats.
      const found = citationsFromText(tail + chunk, { provider, requireTerminated: !final });
      tail = (tail + chunk).slice(-600);
      if (found.length) cites = mergeCitations(cites, found, { provider });
    };
    const out = () => (best || cites.length ? { text: best, citations: cites } : null);
    return {
      feed(chunk) {
        if (typeof chunk === "string" && chunk) {
          try {
            consider(chunk);
            scanCitations(chunk);
          } catch (e) {}
        }
        return out();
      },
      flush() {
        try {
          scanCitations("", true);
        } catch (e) {}
        return out();
      },
      text: () => best,
      citations: () => cites,
    };
  }

  function makeParser(provider, opts) {
    if (provider === "chatgpt") return chatgptParser();
    if (provider === "claude") return claudeParser();
    return genericParser(provider, opts);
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
      // Gemini image-template/creator artwork (gstatic bard-robins) rides
      // along in the payload; it is not the generated image.
      if (/gstatic\.com|bard-robins|media_gen_templates|img_effect/i.test(url)) continue;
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

  const api = {
    makeParser,
    mediaUrls,
    isStreamUrl,
    completionDecision,
    betterText,
    formatScore,
    isProtocolJunk,
    isPlausibleProse,
    htmlToMarkdown,
    mergeCitations,
    citationsFromNode,
    citationsFromValue,
    citationsFromText,
  };
  root.RTStream = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
