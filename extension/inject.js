// Built by make-inject.sh from providers.js, stream.js, project-home.js and content.js. Don't edit by hand.
(() => {
// Page selectors for each AI site.
// These sites change their markup often. If sending, attaching files, picking a
// tool or reading past chats stops working on one site, the fix is usually here:
// update the selector lists (first match wins) and reload the extension.
const AIRT_PROVIDERS = {
  chatgpt: {
    name: "ChatGPT",
    host: "chatgpt.com",
    home: "https://chatgpt.com/",
    input: ["#prompt-textarea", "div.ProseMirror[contenteditable='true']", "form textarea", "[contenteditable='true']"],
    send: ["button[data-testid='send-button']", "#composer-submit-button", "button[aria-label*='Send' i]"],
    stop: ["button[data-testid='stop-button']", "button[aria-label*='Stop' i]"],
    // Dec 21 page: the reply is [data-response-body]; older pages used author-role marks.
    responses: ["[data-response-body]", "[data-message-author-role='assistant'] .markdown", "[data-message-author-role='assistant']"],
    // A finished turn is marked complete; older pages showed the reply's button row.
    done: ["[data-talvt-turn-state='complete']", "button[data-testid='copy-turn-action-button']", "button[data-testid*='good-response' i]"],
    streaming: "[data-talvt-turn-state]:not([data-talvt-turn-state='complete'])",
    // Signed out, ChatGPT still shows a guest chat box, so look for its Log in button instead.
    // The button has no stable id, so it's found by its exact words.
    signedOut: ["button[data-testid='login-button']", "a[data-testid='login-button']", "a[href*='/auth/login']"],
    signedOutLabels: ["Log in", "Sign up for free"],
    // Whole assistant turn, used to find generated images and files.
    responseTurns: ["[data-response-body]", "[data-message-author-role='assistant']", "article[data-testid^='conversation-turn']"],
    modelButton: [
      "button[data-testid='model-switcher-dropdown-button']",
      "button[aria-label*='Model selector' i]",
      "button[aria-label*='model' i][aria-haspopup]"
    ],
    // Files: ChatGPT keeps a hidden file input in the composer.
    fileInput: ["form input[type='file']:not([accept^='image'])", "input[type='file'][multiple]", "input[type='file']"],
    attachOrder: ["input", "paste", "drop"],
    uploading: ["[data-testid*='upload' i] [role='progressbar']", "[aria-label*='Uploading' i]", "circle[stroke-dasharray]"],
    // Tools menu behind the "+" button in the composer.
    // Dec 21: the "+" is labelled "Add files and more"; its menu holds plain buttons.
    toolsButton: [
      "button[aria-label='Add files and more']",
      "button[aria-label*='Add files' i]",
      "button[data-testid='composer-plus-btn']",
      "button[aria-label*='Add photos' i]",
      "button[aria-label*='tools' i]"
    ],
    tools: { image: ["Create image", "Generate image", "Create images", "Images", "Image"], build: ["Canvas"] },
    capabilities: { chat: "yes", build: "yes", image: "yes", video: "no", gif: "code" },
    userTurns: ["[data-message-author-role='user']", "article[data-testid^='conversation-turn'] [data-message-author-role='user']"],
    mediaPending: ["[aria-busy='true']", "[data-testid*='image' i][class*='loading' i]", "[class*='skeleton' i]"],
    // Once a tool is on, the composer shows it as a chip with a remove button.
    toolOn: { image: ["button[aria-label='Remove Create image']", "button[aria-label^='Remove'][aria-label*='image' i]"], build: ["button[aria-label^='Remove Canvas']"] },
    // Tool chips that change what kind of answer comes back, and the Roundtable mode each one
    // belongs to. Before every send, any that don't match the mode are switched off.
    // Files ChatGPT made show as cards with a Download button (checked Dec 21: PDF, CSV,
    // Word, Excel, PowerPoint and HTML). Pressing it hands Roundtable the file.
    fileSteps: [{ each: "button[aria-label='Download file'], button[aria-label='Download image'], button[aria-label^='Download image' i], a[download][href*='oaiusercontent']" }],
    toolChips: [
      { sel: "button[aria-label='Remove Create image']", modes: ["image"] },
      { sel: "button[aria-label^='Remove Canvas']", modes: ["build"] },
      { sel: "button[aria-label^='Remove Deep research']", modes: [] },
      { sel: "button[aria-label^='Remove Agent']", modes: [] }
    ],
    // Connected apps: Settings > Plugins. ChatGPT opens settings as a dialog over the chat.
    connectors: {
      url: "https://chatgpt.com/#settings/Plugins",
      manage: "https://chatgpt.com/#settings/Plugins",
      steps: [["Settings"], ["Plugins", "Apps", "Connectors", "Apps & Connectors"]],
      scope: ["[role='dialog']", "main"],
      dialogHeading: "^(plugins|apps|connectors|apps & connectors)$",
      connectedSection: ["your (apps|plugins|connectors)", "^connected", "installed"],
      availableSection: ["discover", "available", "browse", "all (apps|plugins|connectors)"],
      listedMeans: "listed"
    },
    history: {
      listUrl: "https://chatgpt.com/",
      links: ["nav a[href^='/c/']", "a[href^='/c/']", "a[href*='/c/']"],
      pattern: "^/(?:g/[^/]+/)?c/[A-Za-z0-9-]+",
      scroll: ["nav .overflow-y-auto", "nav [class*='overflow-y']", "nav"]
    },
    turns: [{ sel: "[data-message-author-role]", roleAttr: "data-message-author-role" }]
  },
  claude: {
    name: "Claude",
    host: "claude.ai",
    home: "https://claude.ai/new",
    input: ["div.ProseMirror[contenteditable='true']", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button[aria-label='Send message']", "button[aria-label*='Send' i]"],
    stop: ["button[aria-label*='Stop' i]"],
    responses: [".font-claude-response", "[data-is-streaming] .font-claude-message", "[data-is-streaming]"],
    responseTurns: ["[data-is-streaming]", ".font-claude-response"],
    streaming: "[data-is-streaming='true']",
    done: ["button[data-testid='action-bar-copy']", "button[data-testid='action-bar-retry']"],
    signedOut: ["a[href='/login']", "a[href^='/login?']"],
    signedOutPath: "^/(login|signup|logout)",
    modelButton: [
      "button[data-testid='model-selector-dropdown']",
      "button[aria-label*='model' i][aria-haspopup]"
    ],
    fileInput: ["input[data-testid='file-upload']", "input[type='file'][multiple]", "input[type='file']"],
    attachOrder: ["input", "paste", "drop"],
    uploading: ["[data-testid*='file-thumbnail'] [role='progressbar']", "[aria-label*='Uploading' i]", "[data-testid*='uploading' i]"],
    // Files Claude made: its file cards and artifacts have Download buttons or links.
    // Built from Claude's usual page; Claude's site couldn't be opened to check it (Dec 21).
    fileSteps: [{ each: "a[href*='/download-file'], a[href*='/files/'][download], button[aria-label^='Download' i]" }],
    // Claude makes artifacts on its own when asked to build, so no tool switch is needed.
    toolsButton: [],
    tools: {},
    capabilities: { chat: "yes", build: "yes", image: "no", video: "no", gif: "code" },
    userTurns: ["[data-testid='user-message']"],
    mediaPending: ["[aria-busy='true']", "[class*='skeleton' i]"],
    // Connectors: claude.ai/customize/connectors/yours lists the ones you've added.
    connectors: {
      url: "https://claude.ai/customize/connectors/yours",
      manage: "https://claude.ai/customize/connectors",
      steps: [],
      scope: ["main"],
      connectedSection: ["your connectors", "^connected", "added by you"],
      availableSection: ["discover", "available", "browse", "directory"],
      listedMeans: "on"
    },
    history: {
      listUrl: "https://claude.ai/recents",
      links: ["a[href^='/chat/']", "a[href*='/chat/']"],
      pattern: "^/chat/[A-Za-z0-9-]+",
      scroll: ["main .overflow-y-auto", "main [class*='overflow-y']", "main"]
    },
    turns: [
      { sel: "[data-testid='user-message']", role: "user" },
      { sel: ".font-claude-response", role: "assistant" }
    ]
  },
  gemini: {
    name: "Gemini",
    host: "gemini.google.com",
    home: "https://gemini.google.com/app",
    input: ["rich-textarea .ql-editor", ".ql-editor[contenteditable='true']", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button.send-button", "button[aria-label*='Send' i]"],
    stop: ["button[aria-label*='Stop' i]", "button.send-button.stop"],
    responses: ["model-response message-content .markdown", "model-response .markdown", "model-response"],
    // Good, Bad, Redo and Copy appear under a reply once it's finished.
    done: ["message-actions copy-button", "message-actions button[aria-label='Copy']", "message-actions regenerate-button"],
    signedOut: ["a[href*='accounts.google.com/ServiceLogin']", "a[href*='accounts.google.com/v3/signin']"],
    signedOutLabels: ["Sign in"],
    responseTurns: ["model-response"],
    modelButton: [
      "button[data-test-id='bard-mode-menu-button']",
      "[data-test-id='bard-mode-menu-button'] button",
      "button[aria-label*='mode' i][aria-haspopup]"
    ],
    // Gemini only creates its file input when you click Upload, which opens the
    // system file picker, so files are pasted or dropped into the box instead.
    fileInput: [],
    attachOrder: ["paste", "drop"],
    uploading: ["uploader-file-preview [role='progressbar']", "mat-progress-spinner", "[aria-label*='Uploading' i]"],
    // Dec 21: "Upload & tools" opens a menu with Create image, Create video and more.
    toolsButton: ["button[aria-label='Upload & tools']", "toolbox-drawer button", "button[aria-label*='Tools' i]", "button[data-test-id*='toolbox' i]"],
    tools: { image: ["Create image", "Generate image", "Create images", "Images", "Image"], video: ["Create video", "Generate video", "Create videos", "Videos", "Video"], gif: ["Create video", "Generate video", "Videos"], build: ["Canvas"] },
    capabilities: { chat: "yes", build: "yes", image: "yes", video: "plan", gif: "video" },
    userTurns: ["user-query"],
    mediaPending: ["[aria-busy='true']", "mat-progress-spinner", "[class*='skeleton' i]", "[class*='generating' i]", "[data-test-id*='generating' i]"],
    toolOn: { image: ["button[aria-label='Deselect Images']"], video: ["button[aria-label='Deselect Videos']"], gif: ["button[aria-label='Deselect Videos']"], build: ["button[aria-label='Deselect Canvas']"] },
    toolChips: [
      { sel: "button[aria-label='Deselect Images']", modes: ["image"] },
      { sel: "button[aria-label='Deselect Videos']", modes: ["video", "gif"] },
      { sel: "button[aria-label='Deselect Canvas']", modes: ["build"] },
      // Any other tool Gemini shows as a chip (Deep Research, Music and the like).
      { sel: "button[aria-label^='Deselect']", modes: [] }
    ],
    fileSteps: [{ each: "button[aria-label^='Download' i], a[download][href*='googleusercontent'], button[data-test-id*='download' i]" }],
    // "Create video" also lives in the sidebar.
    sideTools: { video: ["Create video"], gif: ["Create video"] },
    // Connected Apps: Customize > Connectors in the sidebar; gemini.google.com/apps lists them all.
    connectors: {
      url: "https://gemini.google.com/apps",
      manage: "https://gemini.google.com/apps",
      steps: [["Customize"], ["Connectors"]],
      scope: ["main"],
      panelHeading: "^(connectors|connected apps|apps)$",
      connectedSection: ["your connectors", "^connected", "connected apps"],
      availableSection: ["discover", "available", "browse", "all connectors"],
      listedMeans: "listed"
    },
    history: {
      listUrl: "https://gemini.google.com/app",
      links: ["a[data-test-id='conversation']", "conversations-list a[href*='/app/']", "a[href^='/app/']"],
      pattern: "^/(?:u/\\d+/)?app/[A-Za-z0-9]+",
      scroll: ["conversations-list", "infinite-scroller", "side-navigation-content", "bard-sidenav"]
    },
    turns: [
      { sel: "user-query", role: "user" },
      { sel: "model-response", role: "assistant" }
    ]
  },
  // Meta's Muse, read on its live page on Dec 21. Messages sit in a role="log" list,
  // each marked data-message-role (user or assistant). One answer can come as
  // several assistant messages in a row (the words, then a picture), so the reply
  // is every assistant message after your last one.
  muse: {
    name: "Muse",
    host: "muse.ai",
    home: "https://muse.ai/",
    input: ["textarea", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button[aria-label*='Send' i]", "button[type='submit']", "button[data-testid*='send' i]"],
    stop: ["button[aria-label*='Stop' i]"],
    responses: ["[data-message-role='assistant']", "[data-message-author-role='assistant']", "[data-role='assistant']"],
    responseTurns: ["[data-message-role='assistant']"],
    replyGroup: { item: "[data-message-role]", user: "[data-message-role='user']", assistant: "[data-message-role='assistant']" },
    // While Muse writes, the list shows "Muse is responding".
    busyText: "is responding",
    busyScope: ["[role='log'][aria-label='Chat messages']", "[role='log']", "main"],
    // A finished message shows its React button.
    done: ["button[aria-label='React']", "button[aria-label='Share']"],
    // A made video shows as a still picture until the pointer is over it; then the
    // player loads (checked Dec 21). Its label carries the file name.
    videoWrap: ["[data-hatch-video-wrapper]", "[data-testid*='presentation-video']"],
    // Files Muse made are cards; right-clicking one gives Reply, Copy and Download (Dec 21).
    fileSteps: [{ each: "[data-testid^='hatch-chat-file-card-']", context: true, then: [{ item: "Download" }] }],
    signedOutText: "Log in or create an account",
    modelButton: ["button[aria-label*='model' i][aria-haspopup]"],
    fileInput: ["input[type='file']"],
    attachOrder: ["input", "paste", "drop"],
    uploading: ["[role='progressbar']"],
    // Muse has no image or video button: it makes them when asked in words, which
    // Roundtable does for these modes. ("Attach file", the "+", opens a file picker.)
    toolsButton: [],
    tools: {},
    capabilities: { chat: "yes", build: "words", image: "words", video: "words", gif: "words" },
    userTurns: ["[data-message-role='user']"],
    mediaPending: ["[aria-busy='true']", "[class*='skeleton' i]", "[data-testid*='generating' i]"],
    // Meta documents Muse's connectors (Settings > Connectors) only in its phone app.
    // This tries the same labels on the website, which may not have them.
    connectors: {
      url: "https://muse.ai/",
      manage: "https://muse.ai/",
      steps: [],
      scope: [],
      notReadable: true,
      listedMeans: "listed"
    },
    history: {
      listUrl: "https://muse.ai/",
      links: ["nav a[href*='/chat/']", "a[href*='/chat/']", "nav a[href*='/c/']", "a[href*='/conversation']"],
      pattern: "^/(?:chat|c|conversation|conversations)/[A-Za-z0-9_-]+",
      scroll: ["nav", "aside"]
    },
    turns: [
      { sel: "[data-message-role]", roleAttr: "data-message-role" },
      { sel: "[data-message-author-role]", roleAttr: "data-message-author-role" },
      { sel: "[data-role]", roleAttr: "data-role" }
    ]
  }
};

const AIRT_MENU_ITEMS = ["[role='menuitemradio']", "[role='menuitemcheckbox']", "[role='menuitem']", "[role='option']", "mat-option", "button.mat-mdc-menu-item"];

// Where generated pictures and files may be stored, so the extension can copy
// them into Roundtable.
const AIRT_MEDIA_HOSTS = [/\.googleusercontent\.com$/, /\.googlevideo\.com$/, /^storage\.googleapis\.com$/, /\.oaiusercontent\.com$/, /^chatgpt\.com$/, /\.chatgpt\.com$/, /\.fbcdn\.net$/, /^muse\.ai$/, /\.muse\.ai$/, /^meta\.ai$/, /\.meta\.ai$/, /^claude\.ai$/, /\.claude\.ai$/, /\.anthropic\.com$/];

function airtProviderForHost(host) {
  for (const [id, p] of Object.entries(AIRT_PROVIDERS)) {
    if (host === p.host || host.endsWith("." + p.host)) return id;
  }
  return null;
}

// Provider project containers (Dec 2026 research): ChatGPT + Claude have true
// named projects; Gemini Gems were removed for personal accounts (Skills
// replaced them — standing instructions, no chat container, invoked per chat);
// Muse has no deterministic project container. Label-first selectors only.
AIRT_PROVIDERS.chatgpt.project = {
  kind: "project",
  listUrl: "https://chatgpt.com/",
  linkPattern: "^/g/g-p-[A-Za-z0-9-]+(/project)?$",
  createLabels: ["New project"],
  nameHints: ["project name", "name"],
  submitLabels: ["Create project", "Create"],
  memoryLabels: ["Project-only memory"],
  instructionsLabels: ["Project settings", "Instructions"],
  saveLabels: ["Save", "Done"],
};
AIRT_PROVIDERS.claude.project = {
  kind: "project",
  listUrl: "https://claude.ai/projects",
  linkPattern: "^/project/[A-Za-z0-9-]+$",
  createLabels: ["New Project", "New project"],
  nameHints: ["what are you working on", "project name", "name"],
  descHints: ["what are you trying to achieve", "description"],
  submitLabels: ["Create project", "Create"],
  instructionsLabels: ["Set project instructions", "Add instructions", "Instructions"],
  saveLabels: ["Save instructions", "Save"],
};
AIRT_PROVIDERS.gemini.project = {
  kind: "skill",
  listUrl: "https://gemini.google.com/customize/skills",
  linkPattern: "^/(u/\\d+/)?gem/[A-Za-z0-9-]+$",
  createLabels: ["Create"],
  createManualLabels: ["Create manually", "Manual"],
  nameHints: ["name"],
  descHints: ["description"],
  submitLabels: ["Create", "Save"],
  invoke: "roundtable",
};
AIRT_PROVIDERS.muse.project = { kind: "none" };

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

// Provider project home: pure decisions, shared by background + content and
// unit-tested without a browser. DOM work lives in content.js; every step
// there is optional and timed, and any failure degrades to a plain chat —
// answering is never blocked by project setup.
const RTProjectHome = (() => {
  // What to do before a run, given the toggle, whether this starts a new
  // provider chat, the provider's container kind, and any cached/manual URL.
  function decide({ enabled, newChat, kind, cachedUrl, homeUrl } = {}) {
    if (!enabled) return { action: "skip", reason: "off" };
    if (!newChat) return { action: "skip", reason: "continuing" };
    if (homeUrl) return { action: "open-cached", url: homeUrl, source: "start-link" };
    if (!kind || kind === "none") return { action: "plain", reason: "no project container on this AI" };
    if (cachedUrl) return { action: "open-cached", url: cachedUrl, source: "cache" };
    return { action: "find-or-create" };
  }

  // Normalise whatever the page reported into project/plain. Anything
  // unrecognised, missing or timed out is plain — never an error.
  function classify(result) {
    if (result && result.status === "project")
      return {
        status: "project",
        url: typeof result.url === "string" ? result.url : "",
        invoke: typeof result.invoke === "string" ? result.invoke : "",
        label: typeof result.label === "string" ? result.label : "Roundtable project",
      };
    return {
      status: "plain",
      url: "",
      invoke: "",
      label: "plain chat (project unavailable)",
      reason: result && typeof result.reason === "string" ? result.reason : "project unavailable",
    };
  }

  return { decide, classify };
})();
if (typeof module !== "undefined" && module.exports) module.exports = RTProjectHome;

// Runs inside chatgpt.com, claude.ai, gemini.google.com and muse.ai.
// It only acts when the extension's own background worker asks it to.
(() => {
  // After the extension is removed, reloaded or updated, a copy left in an open tab loses
  // its link to Chrome's extension API. Such a copy does nothing and stays quiet; the tab
  // gets a working copy the next time it loads or Roundtable needs it.
  const linked = () => {
    try {
      return !!(globalThis.chrome && chrome.runtime && chrome.runtime.id && chrome.runtime.onMessage);
    } catch (e) {
      return false;
    }
  };
  if (!linked()) return;
  // A copy left behind by an earlier version of the extension can't talk to it any
  // more, so only skip loading when the copy already here is still alive.
  if (window.__airtAlive && window.__airtAlive()) return;
  window.__airtAlive = linked;

  const providerId = airtProviderForHost(location.hostname);
  if (!providerId) return;
  const P = AIRT_PROVIDERS[providerId];
  let busy = false;

  // The run in flight, if any: its stop flag, and the answer text/media the
  // page's own stream has yielded so far. The background worker taps that
  // stream in the page (fetch/XHR tee) and it posts chunks here; they are
  // only listened to while a run is active, and the DOM reply remains the
  // fallback whenever the stream says less.
  let activeRun = null;
  const streamApi = () => (typeof RTStream !== "undefined" ? RTStream : null);
  const squashText = (v) => (v || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  // Formatting-aware best-of (RTStream.betterText): a markdown-rich read is
  // never passed over for a flattened one of similar length. Length-only
  // is the fallback if stream.js somehow didn't load.
  const betterText = (a, b) => {
    const api = streamApi();
    if (api && api.betterText) return api.betterText(a, b);
    return (b || "").length > (a || "").length ? b : a || "";
  };
  // Stream + DOM source links for a run, cleaned/deduped/capped.
  function citationsFor(run, includeDom) {
    const api = streamApi();
    if (!api || !api.mergeCitations) return [];
    let dom = [];
    if (includeDom) {
      try {
        dom = replyCitations();
      } catch (e) {}
    }
    return api.mergeCitations((run && run.stream.citations) || [], dom, { provider: providerId });
  }

  function reportStreamProgress(run) {
    const st = run.stream;
    st.reportTimer = null;
    // No writing progress before the baseline is taken (freshFn set): a
    // side request during model/tool setup must not pose as the answer.
    if (run.terminal || run.stopped || !run.freshFn || !st.text || st.text === st.lastReported) return;
    const dom = run.freshFn && run.freshFn() ? lastResponseText() : "";
    // Only report the stream read when it actually beats the DOM read
    // (formatting counts, not just length).
    if (betterText(dom, st.text) !== st.text) return;
    st.lastReported = st.text;
    st.lastReportAt = Date.now();
    report("progress", { jobId: run.jobId, status: "writing", text: st.text, citations: citationsFor(run, !!dom), warning: run.warnFn ? run.warnFn() : undefined });
  }
  function considerStreamText(run, text) {
    const st = run.stream;
    // Protocol junk (Gemini batchexecute blobs in image mode) is never
    // progress, not even transiently.
    const api = streamApi();
    if (api && api.isProtocolJunk && api.isProtocolJunk(text)) return;
    if (!text || text === st.text || betterText(st.text, text) !== text) return;
    // The stream can echo the prompt back (user turn, generic payloads);
    // that is never the answer.
    if (squashText(text) === squashText(run.prompt)) return;
    st.text = text;
    // Writing progress from the stream, throttled: at most every 250ms,
    // with a trailing report so the latest text still lands promptly.
    const wait = 250 - (Date.now() - st.lastReportAt);
    if (wait <= 0) reportStreamProgress(run);
    else if (!st.reportTimer) st.reportTimer = setTimeout(() => reportStreamProgress(run), wait);
  }
  function onStreamMessage(ev) {
    try {
      const run = activeRun;
      if (!run || run.terminal) return;
      if (ev.source !== window || ev.origin !== location.origin) return;
      const d = ev.data;
      if (!d || d.__rtStream !== true) return;
      const api = streamApi();
      if (!api) return;
      if (d.url && !api.isStreamUrl(providerId, d.url, "POST")) return;
      const st = run.stream;
      const id = d.id || d.url || "stream";
      if (d.kind === "start") {
        st.sawStart = true;
        st.ended = false;
        st.active += 1;
        if (!st.parsers.has(id)) st.parsers.set(id, api.makeParser(providerId, { mediaMode: run.mode === "image" || run.mode === "video" || run.mode === "gif" }));
      } else if (d.kind === "chunk" && typeof d.text === "string") {
        let parser = st.parsers.get(id);
        if (!parser) {
          parser = api.makeParser(providerId, { mediaMode: run.mode === "image" || run.mode === "video" || run.mode === "gif" });
          st.parsers.set(id, parser);
          st.sawStart = true;
        }
        const res = parser.feed(d.text);
        for (const url of api.mediaUrls(d.text)) st.media.add(url);
        if (res && res.citations && res.citations.length && api.mergeCitations)
          st.citations = api.mergeCitations(st.citations || [], res.citations, { provider: providerId });
        if (res && res.text) considerStreamText(run, res.text);
      } else if (d.kind === "end" || d.kind === "error") {
        const parser = st.parsers.get(id);
        if (parser && parser.flush) {
          const res = parser.flush();
          if (res && res.citations && res.citations.length && api.mergeCitations)
            st.citations = api.mergeCitations(st.citations || [], res.citations, { provider: providerId });
          if (res && res.text) considerStreamText(run, res.text);
        }
        st.active = Math.max(0, st.active - 1);
        if (st.sawStart && st.active === 0) st.ended = true;
      }
    } catch (e) {
      /* a stream hiccup must never break the run; the DOM fallback stands */
    }
  }
  window.addEventListener("message", onStreamMessage);

  // Stream-found media, merged into the DOM-collected list for packMedia.
  function mergedRawMedia(run, raw) {
    const out = (raw || []).slice();
    if (!run) return out;
    const known = new Set(out.flatMap((m) => [m.url, m.poster]).filter(Boolean));
    for (const url of run.stream.media) {
      if (known.has(url) || out.length >= 12) continue;
      const kind = /\.(mp4|webm|mov)(\?|$)/i.test(url) ? "video" : /\.gif(\?|$)/i.test(url) ? "gif" : "image";
      out.push({ kind, url, alt: "" });
      known.add(url);
    }
    return out;
  }

  // Chrome slows timers in tabs that sit in the background (to about once a
  // minute after five minutes), which made replies take many minutes or never
  // come back. So waits are timed by the extension's background worker, whose
  // answer reaches this tab straight away, with a plain timer as the fallback.
  const sleep = (ms) =>
    new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          resolve();
        }
      };
      try {
        chrome.runtime.sendMessage({ type: "sleep", ms }, () => {
          void chrome.runtime.lastError;
          finish();
        });
      } catch (e) {
        setTimeout(finish, ms);
        return;
      }
      setTimeout(finish, ms + 1500);
    });

  function visible(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function first(selectors, { mustBeVisible = true } = {}) {
    for (const s of selectors || []) {
      let all = [];
      try {
        all = Array.from(document.querySelectorAll(s));
      } catch (e) {
        continue;
      }
      const hit = mustBeVisible ? all.find(visible) : all[0];
      if (hit) return hit;
    }
    return null;
  }

  function allOf(selectors) {
    for (const s of selectors || []) {
      try {
        const all = document.querySelectorAll(s);
        if (all.length) return Array.from(all);
      } catch (e) {}
    }
    return [];
  }

  // Union of every selector (not first-match wins): sites mix old and new
  // markup, and the reply may only match a later selector. Nested matches
  // collapse to the outermost element, in page order.
  function unionOf(selectors, root) {
    const found = [];
    for (const s of selectors || []) {
      try {
        (root || document).querySelectorAll(s).forEach((el) => !found.includes(el) && found.push(el));
      } catch (e) {}
    }
    const outer = found.filter((a) => !found.some((b) => b !== a && b.contains(a)));
    outer.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return outer;
  }

  function responses() {
    return unionOf(P.responses);
  }

  function turnCount() {
    return unionOf(P.responseTurns).length;
  }

  function userTurns() {
    return unionOf(P.userTurns || []);
  }
  const squash = (v) => (v || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  // Does this user turn echo the prompt we sent? (Sites may trim long prompts,
  // so check the start and the end.)
  function echoesPrompt(el, prompt) {
    if (!el || !prompt) return false;
    const text = squash(el.innerText || el.textContent || "");
    const whole = squash(prompt);
    if (!text || !whole) return false;
    return text.includes(whole.slice(0, 60)) || text.includes(whole.slice(-60)) || whole.includes(text.slice(0, 60));
  }

  let currentPrompt = "";

  // Fallback for sites without known reply markup: the text that appears on
  // the page after the last copy of the message we sent.
  function textAfterPrompt() {
    if (!currentPrompt) return "";
    const main = document.querySelector("main") || document.body;
    const page = main.innerText || main.textContent || "";
    const probe = currentPrompt.trim().split("\n").pop().slice(-60);
    const at = probe ? page.lastIndexOf(probe) : -1;
    if (at < 0) return "";
    const composer = first(P.input);
    let tail = page.slice(at + probe.length).trim();
    const draft = composer ? (composer.innerText || composer.value || "").trim() : "";
    if (draft && tail.endsWith(draft)) tail = tail.slice(0, -draft.length).trim();
    return tail;
  }

  // Parts of a reply that aren't the answer: thinking or search steps, buttons,
  // and labels meant for screen readers.
  const NOT_ANSWER = [
    "button",
    "details",
    "[role='button']",
    "[aria-hidden='true']",
    ".sr-only",
    "[class*='thinking' i]",
    "[data-testid*='thinking' i]",
    "[data-testid*='reasoning' i]",
    "[class*='reasoning' i]",
    "model-thoughts",
    "thinking-overlay",
    "[data-test-id*='thought' i]",
    // Screen-reader labels such as Gemini's "Gemini said".
    ".cdk-visually-hidden",
    "[class*='visually-hidden' i]",
    "[class*='screen-reader' i]",
  ];
  const UI_LINES = /^(copy|edit|retry|redo|share|good response|bad response|show thinking|hide thinking|thinking…?|thought for .*|searched( the web)?.*|sources|(gemini|chatgpt|claude|muse|you) said)$/i;
  // In a background tab the AI sites skip rendering off-screen turns
  // (content-visibility), so innerText comes back empty or partial until
  // the tab is opened — which is why replies only appeared after opening
  // the ChatGPT tab. Read the DOM text directly as the fallback.
  function domText(el) {
    const parts = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    let lastBlock = null;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.closest("script,style")) continue;
      const block = parent.closest("p,li,h1,h2,h3,h4,pre,blockquote,tr");
      if (block && block !== lastBlock && parts.length) parts.push("\n");
      lastBlock = block;
      const v = node.nodeValue;
      if (v && v.trim()) parts.push(v.trim());
    }
    return parts.join(" ").replace(/ *\n */g, "\n").trim();
  }
  const matchesNotAnswer = (el) => {
    for (const sel of NOT_ANSWER) {
      try {
        if (el.matches && el.matches(sel)) return true;
      } catch (e) {}
    }
    return false;
  };
  const trimUiLines = (text) => {
    const lines = (text || "").split("\n");
    while (lines.length && (!lines[0].trim() || UI_LINES.test(lines[0].trim()))) lines.shift();
    while (lines.length && (!lines[lines.length - 1].trim() || UI_LINES.test(lines[lines.length - 1].trim()))) lines.pop();
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  };
  function answerText(el) {
    if (!el) return "";
    // Plain fallback: rendered text, or a DOM text walk when the tab is
    // hidden and innerText comes back empty/partial (see domText).
    const rendered = el.innerText || "";
    const plainDom = domText(el);
    let plain = plainDom.length > rendered.trim().length * 1.4 ? plainDom : rendered;
    for (const sel of NOT_ANSWER) {
      let parts = [];
      try {
        parts = Array.from(el.querySelectorAll(sel));
      } catch (e) {
        continue;
      }
      for (const part of parts) {
        const t = (part.innerText || part.textContent || "").trim();
        if (t && t.length < plain.length) plain = plain.replace(t, "");
      }
    }
    plain = trimUiLines(plain);
    // Markdown from the DOM tree: headings, bold, lists, tables, code and
    // links survive, in hidden tabs too. The plain read stays the
    // fallback when conversion is empty or drastically shorter
    // (betterText's 85% rule: a much longer plain read wins).
    const api = streamApi();
    if (api && api.htmlToMarkdown) {
      try {
        const md = trimUiLines(
          api.htmlToMarkdown(el, { shouldSkip: matchesNotAnswer, baseUrl: location.href })
        );
        if (md) return betterText(plain, md);
      } catch (e) {
        /* conversion hiccup: the plain read stands */
      }
    }
    return plain;
  }
  // Source links in the latest reply turn(s). The whole turn container is
  // searched, not just the text element: sources panels/chips often sit
  // below the answer text. Thinking/screen-reader chrome is skipped, but
  // button-like source cards are not.
  const CITATION_SKIP = NOT_ANSWER.filter((s) => s !== "button" && s !== "[role='button']" && s !== "details");
  function replyCitations() {
    const api = streamApi();
    if (!api || !api.citationsFromNode) return [];
    const parts = replyParts();
    const boxes = parts.length ? parts.map(turnContainer).filter(Boolean) : [];
    let out = [];
    for (const box of boxes) {
      out = api.mergeCitations(
        out,
        api.citationsFromNode(box, {
          provider: providerId,
          baseUrl: location.href,
          shouldSkip: (el) => {
            for (const sel of CITATION_SKIP) {
              try {
                if (el.matches && el.matches(sel)) return true;
              } catch (e) {}
            }
            return false;
          },
        }),
        { provider: providerId }
      );
    }
    return out;
  }

  // The latest reply as a list of elements. Usually one; on sites that send one answer
  // as several messages (Muse: the words, then the picture), every reply message after
  // your last one.
  function replyParts() {
    if (P.replyGroup) {
      const items = allOf([P.replyGroup.item]);
      let lastUser = -1;
      items.forEach((el, i) => {
        if (el.matches(P.replyGroup.user)) lastUser = i;
      });
      return items.slice(lastUser + 1).filter((el) => el.matches(P.replyGroup.assistant));
    }
    const all = responses();
    if (!all.length) return [];
    const users = userTurns();
    if (users.length) {
      const lastUser = users[users.length - 1];
      const after = all.filter((el) => lastUser.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      // No reply after the latest user message yet: say so, don't hand back
      // the previous answer as if it were new.
      return after.length ? [after[after.length - 1]] : [];
    }
    return [all[all.length - 1]];
  }
  function lastResponseText() {
    const parts = replyParts();
    if (!parts.length) return P.textFallback ? textAfterPrompt() : "";
    return parts.map(answerText).filter(Boolean).join("\n\n");
  }
  function lastResponseEl() {
    const parts = replyParts();
    return parts.length ? parts[parts.length - 1] : null;
  }

  function responseCount() {
    const n = responses().length;
    return n || (P.textFallback && textAfterPrompt() ? 1 : 0);
  }

  // Positive generating evidence only. Media-pending placeholders count
  // only when media was actually asked for: in a chat answer, broad
  // selectors like [class*='generating'] match stale turn markup forever
  // and used to pin finished answers at "Writing..." indefinitely.
  function generatingSignal(expectMedia) {
    if (expectMedia && mediaPending()) return { active: true, strong: false, media: true };
    if (P.streaming) {
      // Only the last turn counts: an old incomplete turn left in the page
      // must not make every later reply look like it's still streaming.
      const users = userTurns();
      const lastUser = users.length ? users[users.length - 1] : null;
      const hits = Array.from(document.querySelectorAll(P.streaming));
      const last = lastResponseEl();
      const relevant = hits.filter((el) => !lastUser || (lastUser.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) || (last && (el.contains(last) || last.contains(el))));
      if (relevant.length) return { active: true, strong: true };
    }
    if (P.busyText) {
      // Look only at the end of the message list, where the "is responding" line sits.
      const scope = first(P.busyScope || ["main"]);
      const tail = scope ? (scope.innerText || scope.textContent || "").slice(-400).toLowerCase() : "";
      if (tail.includes(P.busyText.toLowerCase())) return { active: true, strong: false };
    }
    if (first(P.stop)) return { active: true, strong: true };
    return { active: false, strong: false };
  }
  function isGenerating(expectMedia) {
    return generatingSignal(expectMedia).active;
  }

  // Signed out: a Log in button or page, not just a missing chat box, because
  // ChatGPT shows a guest chat box to people who aren't signed in.
  function signedOut() {
    if (P.signedOutPath && new RegExp(P.signedOutPath).test(location.pathname)) return true;
    if (first(P.signedOut || [])) return true;
    if (P.signedOutLabels && P.signedOutLabels.length) {
      const want = P.signedOutLabels.map((l) => l.toLowerCase());
      // Only chrome around the chat (header/nav), never chat content itself:
      // an answer containing a "Log in" button must not read as signed out.
      const roots = Array.from(document.querySelectorAll("header, nav, aside, [role='banner'], [role='navigation']"));
      const scopes = roots.length ? roots : [document.body];
      for (const root of scopes) {
        for (const el of root.querySelectorAll("button, a, [role='button']")) {
          if (root === document.body && el.closest("main")) continue;
          const label = (el.innerText || el.getAttribute("aria-label") || "").trim().toLowerCase();
          if (want.includes(label) && visible(el)) return true;
        }
      }
    }
    if (P.signedOutText && !first(P.input)) {
      const text = ((document.querySelector("main") || document.body).innerText || "").slice(0, 4000);
      if (text.includes(P.signedOutText)) return true;
    }
    return false;
  }

  // The reply's own buttons (Copy, Redo and the like) appear when it's finished.
  // They sit near the reply, not always inside it, so look further up, but
  // never in a block that holds another reply.
  // The whole turn around a reply: climb until the ancestor holds the reply's
  // done-actions (Copy/Redo…) without also holding another reply. Media and
  // file cards often sit in this container, outside the text element itself.
  function turnContainer(el) {
    if (!el) return null;
    let node = el;
    for (let i = 0; i < 16 && node && node !== document.body && node.tagName !== "MAIN"; i++, node = node.parentElement) {
      if (unionOf(P.responses, node).length > 1) break;
      if ((P.done || []).some((s) => { try { return Array.from(node.querySelectorAll(s)).some((el) => visible(el) || document.hidden); } catch (e) { return false; } })) return node;
    }
    // No done-actions found: stay with the known turn element, not a huge
    // ancestor that might hold the sidebar or the composer's attachments.
    for (const sel of P.responseTurns || []) {
      try {
        const hit = el.closest(sel);
        if (hit) return hit;
      } catch (e) {}
    }
    return el;
  }

  function replyFinished(el) {
    if (!el || !(P.done && P.done.length)) return false;
    const box = turnContainer(el);
    if (!box) return false;
    return (P.done || []).some((s) => {
      try {
        return Array.from(box.querySelectorAll(s)).some((el) => visible(el) || document.hidden);
      } catch (e) {
        return false;
      }
    });
  }

  // A picture/video still being made: progress, skeleton, aria-busy, or a
  // "creating/generating…" placeholder inside the last turn.
  function mediaPending() {
    const box = lastTurn();
    if (!box) return false;
    for (const s of P.mediaPending || ["[aria-busy='true']"]) {
      try {
        if (Array.from(box.querySelectorAll(s)).some((el) => visible(el) || document.hidden)) return true;
      } catch (e) {}
    }
    const lines = (box.innerText || box.textContent || "").split("\n").map((t) => t.trim()).filter(Boolean);
    return lines.some((t) => t.length < 90 && /^(creating|generating|rendering|making|drawing|working on).*(image|picture|video|gif|artwork)[.…]*$/i.test(t));
  }

  async function waitFor(fn, timeoutMs, stepMs = 250) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end && !(activeRun && activeRun.stopped)) {
      const v = fn();
      if (v) return v;
      await sleep(stepMs);
    }
    return null;
  }

  function report(type, data) {
    try {
      const sent = chrome.runtime.sendMessage({ type, provider: providerId, chatUrl: location.href, ...data });
      // Nobody answers these, and Chrome counts an unanswered message as an error.
      if (sent && sent.catch) sent.catch(() => {});
    } catch (e) {
      /* extension reloaded; nothing to do */
    }
  }

  function pressEscape() {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true }));
  }

  function openMenuItems() {
    const items = [];
    for (const s of AIRT_MENU_ITEMS) document.querySelectorAll(s).forEach((el) => visible(el) && items.push(el));
    // Menus that use plain buttons inside a popup layer.
    document
      .querySelectorAll("[role='menu'] button, [role='listbox'] button, .cdk-overlay-container button, [data-radix-popper-content-wrapper] button, [data-radix-popper-content-wrapper] [role='button']")
      .forEach((el) => visible(el) && !items.includes(el) && items.push(el));
    return items;
  }

  function bestMatch(items, labels) {
    const textOf = (el) => (el.innerText || el.getAttribute("aria-label") || "").trim().toLowerCase();
    for (const label of labels) {
      const want = label.trim().toLowerCase();
      const exact = items.find((el) => textOf(el) === want);
      if (exact) return exact;
      const starts = items
        .filter((el) => textOf(el).startsWith(want))
        .sort((a, b) => textOf(a).length - textOf(b).length);
      if (starts.length) return starts[0];
      const hits = items.filter((el) => textOf(el).includes(want)).sort((a, b) => textOf(a).length - textOf(b).length);
      if (hits.length) return hits[0];
    }
    return null;
  }

  async function selectModel(label) {
    const want = label.trim().toLowerCase();
    const button = await waitFor(() => first(P.modelButton), 4000);
    if (!button) return "Couldn’t find the model menu, so the current model was used.";
    if ((button.innerText || "").toLowerCase().includes(want)) return null;
    button.click();
    await sleep(700);
    const match = bestMatch(openMenuItems(), [label.trim()]);
    if (!match) {
      pressEscape();
      return `No “${label}” option in the model menu, so the current model was used.`;
    }
    match.click();
    await sleep(600);
    return null;
  }

  // ---------- Modes: turn on the site's own image, video or canvas tool ----------

  const MODE_WORD = { image: "image", video: "video", gif: "GIF", build: "Canvas" };

  const toolIsOn = (mode) => !!first((P.toolOn && P.toolOn[mode]) || []);

  // Tool chips showing in the composer right now, each with the modes it belongs to.
  function toolChipsOn() {
    const out = [];
    for (const c of P.toolChips || []) {
      let els = [];
      try {
        els = Array.from(document.querySelectorAll(c.sel)).filter(visible);
      } catch (e) {}
      els.forEach((el) => !out.some((o) => o.el === el) && out.push({ el, modes: c.modes || [] }));
    }
    return out;
  }

  // Before each send: switch off every tool left on that doesn't fit this mode (an image
  // tool left on from the last request would turn a PDF request into a picture).
  async function clearOtherTools(mode) {
    for (let round = 0; round < 4; round++) {
      const wrong = toolChipsOn().filter((c) => !c.modes.includes(mode));
      if (!wrong.length) return true;
      wrong[0].el.click();
      await sleep(500);
    }
    return !toolChipsOn().some((c) => !c.modes.includes(mode));
  }

  // Returns { status: "on" | "words-only" | "failed", reason } so the run can
  // say honestly whether the site's own tool was switched on.
  function planUpsell() {
    const dialogs = Array.from(document.querySelectorAll("[role='dialog'], [role='alertdialog'], .cdk-overlay-container, [data-radix-popper-content-wrapper]")).filter(visible);
    return dialogs.some((d) => /google ai (pro|ultra|plan)|upgrade|subscribe|get veo|try veo|ai premium/i.test(d.innerText || ""));
  }

  async function selectTool(mode) {
    const labels = (P.tools && P.tools[mode]) || [];
    const cap = (P.capabilities || {})[mode];
    if (!labels.length) return { status: "words-only", reason: cap === "code" ? "made with code/files" : "no tool button on this site" };
    if (toolIsOn(mode)) return { status: "on" };
    const toolsButton = first(P.toolsButton);
    if (toolsButton) {
      const before = new Set(Array.from(document.querySelectorAll("button, [role='button'], [role^='menuitem']")).filter(visible));
      toolsButton.click();
      await sleep(700);
      const appeared = Array.from(document.querySelectorAll("button, [role='button'], [role^='menuitem']")).filter((el) => visible(el) && !before.has(el));
      const items = openMenuItems();
      appeared.forEach((el) => !items.includes(el) && items.push(el));
      const match = bestMatch(items, labels);
      if (match) {
        match.click();
        await waitFor(() => !(P.toolOn && P.toolOn[mode]) || toolIsOn(mode), 3000, 200);
        await sleep(300);
        if ((mode === "video" || mode === "gif") && planUpsell())
          throw new Error(P.name + " video needs a Google AI plan on this account, so nothing was sent there.");
        if (P.toolOn && P.toolOn[mode] && !toolIsOn(mode)) return { status: "failed", reason: "the tool chip never appeared" };
        return { status: "on" };
      }
      pressEscape();
      await sleep(200);
    }
    const side = (P.sideTools && P.sideTools[mode]) || [];
    if (side.length) {
      const candidates = Array.from(document.querySelectorAll("a, button, [role='button']")).filter(visible);
      const match = bestMatch(candidates, side);
      if (match) {
        match.click();
        await sleep(1500);
        if ((mode === "video" || mode === "gif") && planUpsell())
          throw new Error(P.name + " video needs a Google AI plan on this account, so nothing was sent there.");
        return { status: "on" };
      }
    }
    return { status: "failed", reason: "couldn’t find the " + (MODE_WORD[mode] || mode) + " tool in the menu" };
  }

  // ---------- Attachments ----------

  async function toFile(f) {
    const blob = await (await fetch(f.data)).blob();
    return new File([blob], f.name || "file", { type: f.type || blob.type || "application/octet-stream", lastModified: Date.now() });
  }

  function composerBox(input) {
    return input.closest("form") || input.closest("fieldset") || input.closest("[class*='composer' i]") || input.parentElement?.parentElement?.parentElement || document.body;
  }

  function snapshot(box) {
    return {
      nodes: box.querySelectorAll("*").length,
      imgs: box.querySelectorAll("img").length,
      text: box.innerText || "",
    };
  }

  function attached(box, before, names) {
    const now = snapshot(box);
    if (names.some((n) => n && now.text.includes(n) && !before.text.includes(n))) return true;
    if (now.imgs > before.imgs) return true;
    if (now.nodes - before.nodes >= 4) return true;
    return (P.uploading || []).some((sel) => {
      try {
        return Array.from(box.querySelectorAll(sel)).some(visible);
      } catch (e) {
        return false;
      }
    });
  }

  function dispatchFiles(method, files, input, box) {
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    if (method === "input") {
      const fileInput = first(P.fileInput, { mustBeVisible: false });
      if (!fileInput) return false;
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event("input", { bubbles: true }));
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    if (method === "paste") {
      input.focus();
      input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      return true;
    }
    if (method === "drop") {
      // One target only: dispatching on input and box (both bubbling) can
      // attach the same files twice.
      for (const type of ["dragenter", "dragover", "drop"]) {
        box.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
      }
      return true;
    }
    return false;
  }

  function attachedUploading(box) {
    return (P.uploading || []).some((sel) => {
      try {
        return Array.from(box.querySelectorAll(sel)).some(visible);
      } catch (e) {
        return false;
      }
    });
  }

  async function attachFiles(list) {
    const files = [];
    for (const f of list) files.push(await toFile(f));
    const input = await waitFor(() => first(P.input), 15000);
    if (!input) throw new Error("Couldn’t find the message box. Are you signed in on this site?");
    const box = composerBox(input);
    const names = files.map((f) => f.name);
    for (const method of P.attachOrder || ["input", "paste", "drop"]) {
      if (activeRun && activeRun.stopped) throw new Error("Stopped.");
      const before = snapshot(box);
      let ok = false;
      try {
        ok = dispatchFiles(method, files, input, box);
      } catch (e) {
        ok = false;
      }
      if (!ok) continue;
      // Give a slow preview time to appear before trying the next method,
      // or the same files get attached again by paste/drop.
      const seen = await waitFor(() => attached(box, before, names), 10000, 250);
      if (activeRun && activeRun.stopped) throw new Error("Stopped.");
      if (!seen) continue;
      // Wait for uploads to finish before sending; never send mid-upload.
      await sleep(800);
      const uploaded = await waitFor(() => !attachedUploading(box), 120000, 500);
      if (!uploaded) throw new Error(`Your files were still uploading on ${P.name} after two minutes, so nothing was sent there.`);
      await sleep(600);
      return null;
    }
    throw new Error(`Couldn’t attach your file${files.length > 1 ? "s" : ""} on ${P.name}, so nothing was sent there.`);
  }

  // ---------- Typing and sending ----------

  async function typePrompt(text) {
    const input = await waitFor(() => first(P.input), 15000);
    if (activeRun && activeRun.stopped) throw new Error("Stopped.");
    if (!input) throw new Error("Couldn’t find the message box. Are you signed in on this site?");
    input.focus();

    if (input.tagName === "TEXTAREA") {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await sleep(200);
      if ((input.value || "").trim() !== text.trim()) {
        // The page reset it: type it the plain way and check again.
        input.focus();
        document.execCommand("selectAll", false);
        document.execCommand("insertText", false, text);
        await sleep(200);
      }
      if (!(input.value || "").trim()) throw new Error("Couldn’t type into the message box.");
      return input;
    }

    // Clear anything already typed, then paste (keeps line breaks in rich editors).
    // Attachments sit outside the text editor, so clearing the text leaves them.
    document.execCommand("selectAll", false);
    document.execCommand("delete", false);
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    input.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    await sleep(300);

    const squash = (v) => (v || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const probe = squash(text).slice(0, 40);
    if (probe && !squash(input.innerText).includes(probe)) {
      // Paste didn't take: clear first so a partial paste can't duplicate it.
      document.execCommand("selectAll", false);
      document.execCommand("delete", false);
      document.execCommand("insertText", false, text);
      await sleep(200);
    }
    if (!(input.innerText || "").trim()) throw new Error("Couldn’t type into the message box.");
    return input;
  }

  async function clickSend(input, waitMs, verify) {
    const sent = () => {
      const left = (input.innerText || input.value || "").trim();
      return !left || (verify && verify());
    };
    const button = await waitFor(() => {
      const b = first(P.send);
      return b && !b.disabled && b.getAttribute("aria-disabled") !== "true" ? b : null;
    }, waitMs || 5000);
    // A stop pressed while waiting for the send button must not send.
    if (activeRun && activeRun.stopped) throw new Error("Stopped.");
    if (button) button.click();
    else input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
    // Confirm it actually sent instead of waiting minutes for a reply to a
    // message that never left the box.
    if (await waitFor(sent, 5000, 250)) return;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true }));
    if (await waitFor(sent, 5000, 250)) return;
    throw new Error(`Roundtable couldn’t send the message on ${P.name}. Open the tab and check the message box.`);
  }

  // ---------- Pictures, videos and files in a reply ----------

  function bytesToDataUrl(buf, type) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return "data:" + (type || "application/octet-stream") + ";base64," + btoa(bin);
  }

  const MAX_MEDIA_BYTES = 12 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

  async function grab(url, max = MAX_MEDIA_BYTES) {
    if (!url) return null;
    if (url.startsWith("data:")) return url.length < max * 1.4 ? url : null;
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 30000);
      let res;
      try {
        res = await fetch(url, { credentials: "include", signal: ctl.signal });
      } finally {
        clearTimeout(timer);
      }
      if (res.ok) {
        if (Number(res.headers.get("content-length") || 0) > max) return null;
        const blob = await res.blob();
        if (blob.size > max) return null;
        return bytesToDataUrl(await blob.arrayBuffer(), blob.type);
      }
    } catch (e) {}
    // Cross-site picture: ask the extension, which may read the hosts listed in providers.js.
    try {
      const res = await Promise.race([
        chrome.runtime.sendMessage({ type: "fetchMedia", url }),
        new Promise((r) => setTimeout(() => r(null), 35000)),
      ]);
      return res && res.data ? res.data : null;
    } catch (e) {
      return null;
    }
  }

  // Some sites (Gemini) show pictures from a short-lived in-page address that can't
  // be downloaded. The picture on screen is still the full image, so copy it.
  function copyDrawn(img) {
    if (!img) return null;
    if (img.tagName === "CANVAS") {
      try {
        const png = img.toDataURL("image/png");
        const data = png.length < MAX_MEDIA_BYTES * 1.37 ? png : img.toDataURL("image/jpeg", 0.92);
        return data.length < MAX_MEDIA_BYTES * 1.37 ? data : null;
      } catch (e) {
        return null;
      }
    }
    if (!img.complete || !img.naturalWidth) return null;
    try {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      const png = c.toDataURL("image/png");
      const data = png.length < MAX_MEDIA_BYTES * 1.37 ? png : c.toDataURL("image/jpeg", 0.92);
      return data.length < MAX_MEDIA_BYTES * 1.37 ? data : null;
    } catch (e) {
      return null; // drawn from another site without permission
    }
  }

  function lastTurn() {
    const parts = replyParts();
    if (parts.length) return turnContainer(parts[parts.length - 1]);
    const turns = unionOf(P.responseTurns);
    if (turns.length) return turns[turns.length - 1];
    const r = responses();
    return r.length ? r[r.length - 1] : null;
  }

  // Pictures and files in the latest reply, searching the whole turn
  // container of every part (media often sits outside the text element).
  function replyMedia() {
    const parts = replyParts();
    const boxes = parts.length ? parts.map(turnContainer).filter(Boolean) : [lastTurn()].filter(Boolean);
    const seen = new Set();
    return boxes
      .flatMap(mediaIn)
      .filter((m, i) => {
        const key = m.url || m.poster || m.kind + ":" + (m.alt || "") + ":" + i;
        return !seen.has(key) && seen.add(key);
      });
  }

  // Query inside shadow DOM too (bounded), where some players/cards live.
  function queryDeep(root, selector) {
    const out = [];
    const queue = [root];
    let visited = 0;
    while (queue.length && visited < 4000) {
      const node = queue.shift();
      visited += 1;
      try {
        node.querySelectorAll(selector).forEach((el) => !out.includes(el) && out.push(el));
        node.querySelectorAll("*").forEach((el) => el.shadowRoot && queue.push(el.shadowRoot));
      } catch (e) {}
    }
    return out;
  }
  function bestSrc(img) {
    const srcset = img.getAttribute("srcset") || img.getAttribute("data-srcset") || "";
    let best = "";
    let bestW = -1;
    for (const part of srcset.split(",")) {
      const bits = part.trim().split(/\s+/);
      const w = parseInt((bits[1] || "").replace(/[^0-9]/g, ""), 10) || 0;
      if (bits[0] && w >= bestW) { bestW = w; best = bits[0]; }
    }
    return img.currentSrc || best || img.getAttribute("data-src") || img.src || "";
  }

  // A file name in a label such as "Open animated video kitten-dancing.mp4".
  const nameIn = (label) => ((label || "").match(/[\w .()\-]+\.[A-Za-z0-9]{2,5}\b/) || [""])[0].trim();

  function mediaIn(turn) {
    if (!turn) return [];
    const found = [];
    const seen = new Set();
    const wraps = [];
    for (const sel of P.videoWrap || []) {
      try {
        queryDeep(turn, sel).forEach((w) => !wraps.some((x) => x.contains(w) || w.contains(x)) && wraps.push(w));
      } catch (e) {}
    }
    wraps.forEach((w, wi) => {
      const v = queryDeep(w, "video")[0] || w.querySelector("video");
      const src = v ? v.currentSrc || v.src || (v.querySelector("source") || {}).src || "" : "";
      const poster = v ? v.poster || "" : "";
      const key = src || poster || "wrap:" + wi;
      if (seen.has(key)) return;
      seen.add(key);
      found.push({ kind: "video", url: src, poster, alt: nameIn(w.getAttribute("aria-label")) || "video.mp4", wrap: w, video: v || null });
    });
    queryDeep(turn, "img").forEach((img) => {
      if (wraps.some((w) => w.contains(img))) return;
      const src = bestSrc(img);
      if (!src || seen.has(src) || src.startsWith("data:image/svg")) return;
      const w = img.naturalWidth || img.width || 0;
      const h = img.naturalHeight || img.height || 0;
      const iconish = /(favicon|icon|logo|avatar|sprite|emoji)/i.test(src) || /(icon|logo|avatar)/i.test(img.alt || "");
      // A fresh reply's picture may not have loaded its size yet: only drop
      // small images that also look like icons/avatars.
      if (w && h && w < 120 && h < 120 && iconish) return;
      if (!w && !h && iconish) return;
      seen.add(src);
      found.push({ kind: /\.gif(\?|$)/i.test(src) ? "gif" : "image", url: src, alt: img.alt || "", img });
    });
    queryDeep(turn, "canvas").forEach((c, ci) => {
      if ((c.width || 0) < 120 && (c.height || 0) < 120) return;
      const key = "canvas:" + ci + ":" + c.width + "x" + c.height;
      if (seen.has(key)) return;
      seen.add(key);
      found.push({ kind: "image", url: "", alt: "picture.png", img: c });
    });
    queryDeep(turn, "video").forEach((v, vi) => {
      if (wraps.some((w) => w.contains(v))) return;
      const src = v.currentSrc || v.src || v.getAttribute("data-src") || (v.querySelector("source") || {}).src || "";
      const poster = v.poster || "";
      const key = src || poster || "video:" + vi;
      if (seen.has(key)) return;
      seen.add(key);
      found.push({ kind: "video", url: src, poster, alt: "", video: v });
    });
    queryDeep(turn, "a[href]").forEach((a) => {
      const href = a.href;
      if (!href || seen.has(href)) return;
      if (a.hasAttribute("download") || /\.(gif|mp4|webm|mov|png|jpe?g|webp|zip|pdf)(\?|$)/i.test(href)) {
        seen.add(href);
        const m = href.match(/\.(gif|mp4|webm|mov)(\?|$)/i);
        found.push({ kind: m ? (m[1].toLowerCase() === "gif" ? "gif" : "video") : "file", url: href, alt: (a.innerText || "").trim().slice(0, 80) });
      }
    });
    return found;
  }

  // Points at a video's still picture so the site loads the player, then reads its address.
  async function wakeVideo(wrap) {
    try {
      wrap.scrollIntoView({ block: "center" });
    } catch (e) {}
    for (const t of ["pointerover", "pointerenter", "mouseover", "mouseenter"]) {
      const Ev = t.startsWith("pointer") && typeof PointerEvent !== "undefined" ? PointerEvent : MouseEvent;
      wrap.dispatchEvent(new Ev(t, { bubbles: t.endsWith("over"), pointerType: "mouse" }));
    }
    const v = await waitFor(() => {
      const el = wrap.querySelector("video");
      return el && (el.currentSrc || el.src) ? el : null;
    }, 8000, 250);
    for (const t of ["pointerout", "pointerleave", "mouseout", "mouseleave"]) wrap.dispatchEvent(new MouseEvent(t, { bubbles: t.endsWith("out") }));
    return v ? v.currentSrc || v.src : "";
  }

  // ---------- Files the AI made ----------

  const EXT_FOR_LANG = { python: "py", py: "py", javascript: "js", js: "js", typescript: "ts", ts: "ts", html: "html", css: "css", json: "json", csv: "csv", markdown: "md", md: "md", bash: "sh", shell: "sh", sh: "sh", sql: "sql", xml: "xml", yaml: "yml", yml: "yml", java: "java", c: "c", cpp: "cpp", go: "go", rust: "rs", ruby: "rb", php: "php", swift: "swift", kotlin: "kt", text: "txt", plaintext: "txt", svg: "svg", jsx: "jsx", tsx: "tsx" };
  const MIME_FOR_EXT = { py: "text/x-python", js: "text/javascript", ts: "text/plain", html: "text/html", css: "text/css", json: "application/json", csv: "text/csv", md: "text/markdown", sh: "text/x-sh", sql: "text/plain", xml: "text/xml", yml: "text/yaml", svg: "image/svg+xml", txt: "text/plain" };

  // Presses each file's own Download control; the page's download is caught (see
  // catchDownloads in background.js) and comes back here instead of to the Downloads folder.
  async function collectFiles(parts) {
    const steps = P.fileSteps || [];
    if (!steps.length || !parts.length) return { files: [], warning: "" };
    const got = [];
    const onMsg = (ev) => {
      // Only this page's own window posts these (the catcher runs in it).
      if ((ev.source && ev.source !== window) || !ev.data || !ev.data.__roundtableFile) return;
      got.push(ev.data);
    };
    window.addEventListener("message", onMsg);
    const armed = await new Promise((ok) => {
      try {
        chrome.runtime.sendMessage({ type: "catchDownloads", on: true }, (r) => {
          void chrome.runtime.lastError;
          ok(!!r);
        });
      } catch (e) {
        ok(false);
      }
    });
    let missed = 0;
    try {
      if (!armed) return { files: [], warning: "Roundtable couldn’t collect files from " + P.name + " this time." };
      for (const step of steps) {
        const targets = [];
        for (const part of parts) {
          try {
            queryDeep(part, step.each).forEach((el) => visible(el) && !targets.includes(el) && targets.push(el));
          } catch (e) {}
        }
        for (const el of targets.slice(0, 8)) {
          const before = got.length;
          if (el.tagName === "A" && /^https:/.test(el.href) && !el.hasAttribute("download")) {
            const data = await grab(el.href, MAX_VIDEO_BYTES);
            if (data) got.push({ name: nameIn(el.innerText || el.getAttribute("aria-label")) || "", data });
            continue;
          }
          if (step.context) {
            try {
              el.scrollIntoView({ block: "center" });
            } catch (e) {}
            await sleep(250);
            const r = el.getBoundingClientRect();
            el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: (r.x || r.left || 0) + 10, clientY: (r.y || r.top || 0) + 10, button: 2 }));
            await sleep(600);
          } else {
            el.click();
            await sleep(900);
          }
          for (const t of step.then || []) {
            if (t.click) {
              const all = Array.from(document.querySelectorAll(t.click)).filter(visible);
              const b = t.last ? all[all.length - 1] : all[0];
              if (b) b.click();
              await sleep(700);
            } else if (t.item) {
              const want = t.item.toLowerCase();
              const m = openMenuItems().find((x) => (x.innerText || "").trim().toLowerCase() === want);
              if (m) m.click();
              await sleep(300);
            }
          }
          const arrived = await waitFor(() => got.length > before, 8000, 200);
          if (!arrived) missed += 1;
          if (step.context) pressEscape();
          if (step.close) {
            const c = Array.from(document.querySelectorAll(step.close)).filter(visible).pop();
            if (c) c.click();
            else pressEscape();
            await sleep(400);
          }
        }
      }
    } finally {
      try {
        chrome.runtime.sendMessage({ type: "catchDownloads", on: false }, () => void chrome.runtime.lastError);
      } catch (e) {}
      window.removeEventListener("message", onMsg);
    }
    let total = 0;
    const files = [];
    for (const f of got) {
      if (typeof f.data !== "string" || !/^data:[\w.+-]+\/[\w.+-]*[;,]/.test(f.data)) continue;
      if (files.length >= 8 || total + f.data.length > 48 * 1024 * 1024) {
        missed += 1;
        continue;
      }
      total += f.data.length;
      files.push({ kind: "file", name: f.name || "file", data: f.data });
    }
    return {
      files,
      warning: missed ? missed + " file" + (missed > 1 ? "s" : "") + " couldn’t be copied into Roundtable. Open the chat on " + P.name + " to download " + (missed > 1 ? "them" : "it") + "." : "",
    };
  }

  // When files were asked for and the site can only show code (Gemini, Muse code blocks),
  // each code block comes to Roundtable as a file too, named after a file the request named.
  function codeFiles(parts, prompt) {
    const asked = (prompt || "").match(/[\w-]+\.(?:py|js|ts|html|css|json|csv|md|sh|sql|xml|yml|yaml|txt|svg|jsx|tsx)\b/gi) || [];
    if (!asked.length && !/\b(file|download)s?\b/i.test(prompt || "")) return [];
    const out = [];
    const used = new Set();
    parts.forEach((part) =>
      part.querySelectorAll("pre, code-block").forEach((block) => {
        if (block.closest("code-block") && block.tagName === "PRE") return; // counted with its code-block
        const code = block.querySelector("code") || block;
        const text = (code.innerText || code.textContent || "").replace(/\n$/, "");
        if (!text.trim()) return;
        const langAttr = ((code.className || "").match(/language-([\w+-]+)/) || [])[1] || "";
        const head = ((block.innerText || "").split("\n")[0] || "").trim().toLowerCase();
        const lang = (langAttr || (EXT_FOR_LANG[head] ? head : "")).toLowerCase();
        const ext = EXT_FOR_LANG[lang] || "txt";
        const named = asked.find((n) => !used.has(n) && n.toLowerCase().endsWith("." + ext));
        const name = named || "snippet-" + (out.length + 1) + "." + ext;
        if (named) used.add(named);
        if (text.length > 1024 * 1024) return;
        const body = named || lang ? text.replace(new RegExp("^" + head + "\\n"), "") : text;
        const b64 = btoa(unescape(encodeURIComponent(body)));
        out.push({ kind: "file", name, data: "data:" + (MIME_FOR_EXT[ext] || "text/plain") + ";base64," + b64 });
      }),
    );
    return out.slice(0, 8);
  }

  async function packMedia(list) {
    const out = [];
    let images = 0;
    let videos = 0;
    let total = 0;
    let droppedData = 0;
    let lost = 0;
    if (list.length > 12) droppedData += list.length - 12;
    // Bring the reply into view so lazy media actually loads before copying.
    try { const t = lastTurn(); if (t) t.scrollIntoView({ block: "end" }); } catch (e) {}
    for (const m of list.slice(0, 12)) {
      const item = { kind: m.kind, name: m.alt || "", url: /^https:\/\//.test(m.url || "") ? m.url : "" };
      if ((m.kind === "image" || m.kind === "gif") && images < 6) {
        if (m.img && m.img.tagName === "IMG" && !m.img.complete)
          await waitFor(() => m.img.complete && m.img.naturalWidth, 5000, 200);
        const data = (await grab(m.url)) || copyDrawn(m.img);
        if (data && total + data.length <= 48 * 1024 * 1024) {
          item.data = data;
          total += data.length;
          images += 1;
        } else if (data) droppedData += 1;
      }
      if (m.kind === "video" && videos < 2) {
        if (!m.url && m.wrap) m.url = await wakeVideo(m.wrap);
        if (!item.url && /^https:\/\//.test(m.url || "")) item.url = m.url;
        if (m.video && m.video.readyState < 1) await waitFor(() => m.video.readyState >= 1, 5000, 200);
        const data = await grab(m.url, MAX_VIDEO_BYTES);
        if (data && total + data.length <= 48 * 1024 * 1024) {
          item.data = data;
          total += data.length;
          videos += 1;
        } else if (data) droppedData += 1;
        // Poster as a fallback picture when the video itself can't be copied.
        if (!item.data && !item.url && m.poster) {
          const posterData = await grab(m.poster);
          if (posterData && total + posterData.length <= 48 * 1024 * 1024) {
            item.kind = "image";
            item.name = item.name || "video-poster.jpg";
            item.data = posterData;
            total += posterData.length;
          } else if (/^https:\/\//.test(m.poster)) {
            item.kind = "image";
            item.url = m.poster;
          }
        }
      }
      if (item.url || item.data) out.push(item);
      else lost += 1;
    }
    const warnings = [];
    if (droppedData) warnings.push("Some pictures or videos were too large to copy into Roundtable; open the chat on " + P.name + " for them.");
    if (lost) warnings.push(lost + " picture" + (lost > 1 ? "s" : "") + "/video" + (lost > 1 ? "s" : "") + " in the reply couldn’t be copied or linked. Open the chat on " + P.name + " to see " + (lost > 1 ? "them" : "it") + ".");
    if (warnings.length) out.warning = warnings.join(" ");
    return out;
  }

  // ---------- Sending a message ----------

  async function run({ jobId, prompt, model, mode, files, projectInvoke }) {
    if (busy) {
      report("error", { jobId, error: `${P.name} is still answering the last message.` });
      return;
    }
    busy = true;
    const warnings = [];
    const warn = () => (warnings.length ? warnings.join(" ") : undefined);
    let partialText = "";
    let stopResolve = null;
    activeRun = {
      jobId,
      prompt,
      mode: mode || "chat",
      stopped: false,
      terminal: false,
      warnFn: warn,
      freshFn: null,
      stopPromise: new Promise((r) => (stopResolve = r)),
      stopResolve,
      stream: { parsers: new Map(), text: "", citations: [], media: new Set(), active: 0, sawStart: false, ended: false, lastReportAt: 0, lastReported: "", reportTimer: null },
    };
    const runState = activeRun;
    const throwIfStopped = () => {
      if (runState.stopped) throw new Error("Stopped.");
    };
    // Terminal "stopped": partial text (best of stream/DOM) and whatever
    // media is already in the reply, packed — file collection is skipped.
    const reportStopped = async (packedMedia) => {
      if (runState.terminal) return;
      let media = packedMedia;
      if (!media) {
        let raw = [];
        try {
          raw = runState.freshFn && runState.freshFn() ? replyMedia() : [];
        } catch (e) {}
        raw = mergedRawMedia(runState, raw);
        media = raw.length ? await packMedia(raw).catch(() => []) : [];
        if (media.warning) warnings.push(media.warning);
      }
      if (runState.terminal) return;
      runState.terminal = true;
      let domText = "";
      try {
        domText = runState.freshFn && runState.freshFn() ? lastResponseText() : "";
      } catch (e) {}
      report("stopped", { jobId, text: betterText(betterText(domText, partialText), runState.stream.text), citations: citationsFor(runState, !!(runState.freshFn && runState.freshFn())), warning: warn(), media, chatUrl: location.href });
    };
    // Tells Roundtable every 20 seconds that this tab is still working, so it can
    // tell a slow answer from one that was lost.
    const beat = setInterval(() => {
      if (!linked()) clearInterval(beat);
      else if (!runState.terminal && !runState.stopped) report("progress", { jobId, beat: true });
    }, 20000);
    try {
      report("progress", { jobId, status: "starting", text: "" });

      // Wait for the page to be ready (signed-in composer present).
      await waitFor(() => first(P.input) || signedOut(), 20000);
      throwIfStopped();
      if (signedOut()) throw new Error(`You’re signed out of ${P.name}. Sign in on ${P.host} in this browser, then send again.`);

      if (model && model.toLowerCase() !== "auto") {
        const w = await selectModel(model);
        if (w) warnings.push(w);
      }
      // Match the site's tools to this request's mode, every time.
      throwIfStopped();
      const cleared = await clearOtherTools(mode || "chat");
      if (!cleared) throw new Error(`${P.name} still has another tool switched on, so nothing was sent. Switch it off on ${P.host} and send again.`);
      let toolStatus = null;
      if (mode && mode !== "chat") {
        toolStatus = await selectTool(mode);
        await waitFor(() => first(P.input), 10000);
        if (toolStatus.status === "failed")
          warnings.push(`Couldn’t switch on ${P.name}’s ${MODE_WORD[mode] || mode} tool (${toolStatus.reason}), so the request was made in words instead.`);
      }
      throwIfStopped();
      if (Array.isArray(files) && files.length) {
        report("progress", { jobId, status: "attaching", text: "", warning: warn() });
        await attachFiles(files);
      }
      throwIfStopped();

      currentPrompt = "";
      // Baseline on the conversation as it stands: replies, turns, the last
      // user message, and the last reply's exact signature.
      const countBefore = responses().length;
      const turnsBefore = turnCount();
      const textBefore = lastResponseText();
      const elBefore = lastResponseEl();
      const usersBefore = userTurns();
      const userCountBefore = usersBefore.length;
      const lastUserBefore = usersBefore.length ? usersBefore[usersBefore.length - 1] : null;
      const mediaSig = (list) => list.map((m) => m.kind + ":" + (m.url || m.poster || m.alt || "")).join(",");
      const sigBefore = textBefore + "|" + mediaSig(replyMedia());
      let sentAt = 0;
      const userEcho = () => {
        const users = userTurns();
        if (!users.length) return false;
        const last = users[users.length - 1];
        return (users.length > userCountBefore || last !== lastUserBefore) && echoesPrompt(last, prompt);
      };
      // Fresh = a new reply element/count, a reply after the echoed prompt, or
      // the same element's text/media changing after send (virtualised lists
      // reuse elements, which used to make finished answers look stale).
      const isFresh = () => {
        if (responseCount() > countBefore || turnCount() > turnsBefore) return true;
        const el = lastResponseEl();
        if (el && el !== elBefore) return true;
        if (userEcho() && replyParts().length) return true;
        if (sentAt && el) {
          const sig = lastResponseText() + "|" + mediaSig(replyMedia());
          if (sig !== sigBefore && sig !== "|") return true;
        }
        return false;
      };

      runState.freshFn = isFresh;
      throwIfStopped();
      if (projectInvoke) {
        const invoked = await invokeProjectSkill(projectInvoke);
        if (!invoked) report("progress", { jobId, status: "starting", text: "", projectHome: { status: "plain", label: "plain chat (project unavailable)", reason: "skill didn't invoke" } });
        throwIfStopped();
      }
      const input = await typePrompt(prompt);
      sentAt = Date.now();
      await clickSend(input, files && files.length ? 60000 : 5000, () => isFresh() || userEcho() || isGenerating());
      currentPrompt = prompt;
      report("progress", { jobId, status: "sent", text: "", warning: warn(), toolStatus: toolStatus ? toolStatus.status : undefined });
      throwIfStopped();

      const mediaMode = mode === "image" || mode === "video" || mode === "gif";
      const started = await waitFor(
        () => isFresh() || userEcho() || (lastResponseText() && lastResponseText() !== textBefore) || isGenerating(),
        files && files.length ? 180000 : mediaMode ? (mode === "image" ? 180000 : 300000) : 90000,
        500
      );
      throwIfStopped();
      if (!started) throw new Error("No reply appeared in time.");

      const slowMedia = mode === "video" || mode === "gif";
      const wantsMedia = slowMedia || mode === "image";
      let lastSig = "";
      let lastText = "";
      let stableSince = Date.now();
      let emptyTicks = 0;
      let sawGenerating = false;
      let mediaGraceUntil = 0;
      let tick = 0;
      const mediaGraceMs = mode === "image" ? 90000 : 300000;
      const deadline = Date.now() + (slowMedia ? 20 : 15) * 60 * 1000;
      let exitReason = "deadline";
      while (Date.now() < deadline && !runState.stopped) {
        await Promise.race([sleep(1000), runState.stopPromise]);
        if (runState.stopped) break;
        tick += 1;
        if (tick % 10 === 0) { try { const b = lastTurn(); if (b) b.scrollIntoView({ block: "end" }); } catch (e) {} }
        const gen = generatingSignal(wantsMedia);
        const generating = gen.active;
        if (generating) { sawGenerating = true; if (!gen.media) mediaGraceUntil = 0; }
        const fresh = isFresh();
        // Best of DOM and stream: the stream usually leads, the DOM is
        // formatted and catches what the parser missed.
        const t = betterText(fresh ? lastResponseText() : "", runState.stream.text);
        const media = fresh ? replyMedia() : [];
        // Sources count towards stability too: a sources panel landing
        // after the text settles must not be cut off.
        const cites = citationsFor(runState, fresh);
        const sig = t + "|" + media.length + "|" + mediaSig(media) + "|" + cites.map((c) => c.url).join(",");
        if (sig !== lastSig) {
          lastSig = sig;
          stableSince = Date.now();
          if (t !== lastText) {
            lastText = t;
            partialText = t;
            report("progress", { jobId, status: "writing", text: t, citations: cites, warning: warn() });
          }
          continue;
        }
        if (!t && !media.length && !runState.stream.media.size) {
          emptyTicks += 1;
          const emptyNeed = wantsMedia ? Math.max(slowMedia ? 300 : 180, mediaGraceMs / 1000) : generating ? 300 : 180;
          if (emptyTicks >= emptyNeed) {
            exitReason = "empty";
            break;
          }
          continue;
        }
        emptyTicks = 0;
        // Completion is decided on stable time, never gated outright by a
        // generating signal: stale stop/spinner markup in a hidden tab
        // must not pin a finished answer at "Writing..." (see
        // RTStream.completionDecision). Any text/media change above reset
        // stableSince, so live streaming is never truncated.
        const decide = streamApi() && streamApi().completionDecision;
        const verdict = decide ? decide({
          hasContent: !!(t || media.length || runState.stream.media.size),
          stableMs: Date.now() - stableSince,
          generating, strongGenerating: gen.strong,
          streamEnded: runState.stream.ended, streamActive: runState.stream.active > 0,
          finishedSign: replyFinished(lastResponseEl()),
          wantsMedia, hasMedia: media.length > 0, sawGenerating,
        }) : { finish: false };
        if (verdict.finish) {
          // Words done is not media done: in image/video/GIF mode, keep
          // waiting for the media itself for a grace period after the site
          // stops generating, instead of returning text-only.
          if (wantsMedia && !media.length) {
            if (!mediaGraceUntil) mediaGraceUntil = Date.now() + mediaGraceMs;
            if (Date.now() < mediaGraceUntil) continue;
          }
          if (verdict.warning) warnings.push(P.name + " still looked busy, but the answer had stopped changing, so Roundtable took it as finished. Open the chat there to check.");
          exitReason = verdict.reason;
          break;
        }
      }

      if (runState.stopped) {
        await reportStopped();
        return;
      }
      // Only a fresh reply counts: never attach the previous answer's
      // pictures/files to a failed or empty one. Stream text captured during
      // this run counts as fresh even if the DOM reply never rendered.
      const freshFinal = isFresh() || !!runState.stream.text;
      lastText = betterText(betterText(isFresh() ? lastResponseText() : "", lastText), runState.stream.text);
      partialText = lastText;
      if (!freshFinal && !lastText) throw new Error(`No reply appeared on ${P.name}. Open the chat there to check what happened.`);
      if (exitReason === "empty" && !lastText && !replyMedia().length)
        throw new Error(`${P.name} didn’t reply. It may have hit a limit or an error; open the chat there to check.`);
      if (exitReason === "deadline") warnings.push(`Roundtable stopped waiting on ${P.name}; this may be incomplete. Open the chat there to check.`);
      const raw = mergedRawMedia(runState, isFresh() ? replyMedia() : []);
      if (wantsMedia && !raw.length) warnings.push(`No ${MODE_WORD[mode] || "file"} came back yet. Open the chat on ${P.name} to check.`);
      const media = raw.length ? await packMedia(raw) : [];
      if (media.warning) warnings.push(media.warning);
      if (runState.stopped) {
        await reportStopped(media);
        return;
      }
      // Files the AI made (PDF, Word, sheets, code files…), fetched from the
      // whole turn container, the way the site saves them.
      const parts = isFresh() ? (replyParts().length ? replyParts().map(turnContainer).filter(Boolean) : [lastTurn()].filter(Boolean)) : [];
      const collected = parts.length ? await collectFiles(parts) : { files: [], warning: "" };
      if (collected.warning) warnings.push(collected.warning);
      // Media can appear while files are collected (or only after scrolling):
      // scan again and merge anything new.
      if (isFresh()) {
        const known = new Set(raw.map((m) => m.url || m.poster).filter(Boolean));
        const extra = replyMedia().filter((m) => !(m.url && known.has(m.url)) && !(m.poster && known.has(m.poster)));
        if (extra.length) {
          const packedExtra = await packMedia(extra);
          if (packedExtra.warning) warnings.push(packedExtra.warning);
          for (const item of packedExtra) if (!media.some((m) => m.url && m.url === item.url)) media.push(item);
        }
      }
      const fromCode = collected.files.length ? [] : codeFiles(parts, prompt);
      const seenNames = new Set(media.map((m) => m.name));
      for (const f of collected.files.concat(fromCode)) if (!seenNames.has(f.name)) media.push(f);
      if (runState.stopped) {
        await reportStopped(media);
        return;
      }
      runState.terminal = true;
      report("done", { jobId, text: lastText, citations: citationsFor(runState, isFresh()), warning: warn(), media, chatUrl: location.href });
    } catch (e) {
      if (runState.stopped) {
        await reportStopped().catch(() => {});
      } else if (!runState.terminal) {
        runState.terminal = true;
        report("error", { jobId, error: e.message || String(e), citations: citationsFor(runState, !!(runState.freshFn && runState.freshFn())), chatUrl: location.href });
      }
    } finally {
      clearInterval(beat);
      if (runState.stream.reportTimer) clearTimeout(runState.stream.reportTimer);
      busy = false;
      if (activeRun === runState) activeRun = null;
    }
  }

  // ---------- Recovery after tab reload/navigation mid-answer ----------
  // The page reloaded (or the site navigated to the new chat address) while
  // answering, killing the original run loop. Re-read this chat: find our
  // prompt's turn, take the reply after it, wait for generating to settle,
  // and report done/stopped/error exactly like a normal run. Partial
  // streamed text from before the reload is the floor, never lost.
  //
  // Fetch-again (fetch: true) is the same re-read asked for explicitly:
  // the background worker opened/reused the chat tab, and this only reads
  // the latest reply matching the prompt — it never types or sends it.
  // With no prompt (a history chat), the latest assistant reply is taken.
  async function recoverRun({ jobId, prompt, mode, partialText, partialCitations, fetch: isFetch }) {
    const _api = streamApi();
    if (_api && _api.isProtocolJunk && _api.isProtocolJunk(partialText)) partialText = "";
    if (busy) return; // original run survived (SPA navigation); it owns the job
    busy = true;
    const warnings = [];
    const warn = () => (warnings.length ? warnings.join(" ") : undefined);
    let stopResolve = null;
    const hasReply = () => replyParts().length > 0 && !!(lastResponseText() || replyMedia().length);
    const matched = () => {
      const users = userTurns();
      const last = users.length ? users[users.length - 1] : null;
      if (prompt && last && echoesPrompt(last, prompt)) return true;
      const text = lastResponseText();
      if (partialText && text && squash(text).includes(squash(partialText).slice(0, 80))) return true;
      // Fetch-again in the chat the background worker opened: the latest
      // assistant reply is the one asked for, prompt echo or not (the
      // echo can differ when context was prepended). No prompt at all
      // (history) likewise means the latest reply.
      if ((isFetch || !prompt) && hasReply()) return true;
      return false;
    };
    activeRun = {
      jobId, prompt, mode: mode || "chat", stopped: false, terminal: false, warnFn: warn,
      freshFn: () => matched() && replyParts().length > 0,
      stopPromise: new Promise((r) => (stopResolve = r)), stopResolve,
      stream: { parsers: new Map(), text: partialText || "", citations: Array.isArray(partialCitations) ? partialCitations : [], media: new Set(), active: 0, sawStart: false, ended: false, lastReportAt: 0, lastReported: "", reportTimer: null },
    };
    const runState = activeRun;
    currentPrompt = prompt || "";
    const beat = setInterval(() => {
      if (!linked()) clearInterval(beat);
      else if (!runState.terminal && !runState.stopped) report("progress", { jobId, beat: true });
    }, 20000);
    const best = () => betterText(betterText(matched() ? lastResponseText() : "", partialText || ""), runState.stream.text);
    try {
      report("progress", { jobId, status: isFetch || partialText ? "writing" : "sent", text: partialText || "", citations: citationsFor(runState, false) });
      // Give the reloaded page time to render the chat and our turn.
      const found = await waitFor(() => matched() || signedOut(), 90000, 500);
      if (runState.stopped) throw new Error("Stopped.");
      if (!found || !matched()) {
        if (signedOut())
          throw new Error("You’re signed out of " + P.name + ". Sign in on " + P.host + " in this browser, then " + (isFetch ? "fetch again." : "send again."));
        if (partialText) {
          runState.terminal = true;
          report("done", { jobId, text: partialText, citations: citationsFor(runState, false), media: [], warning: "The " + P.name + " tab reloaded while answering, so this may be incomplete. Open the chat there to check.", chatUrl: location.href });
          return;
        }
        throw new Error(
          isFetch
            ? "Roundtable couldn’t find that reply on " + P.name + ". Open the chat there to check it finished, then fetch again."
            : "The " + P.name + " tab reloaded while it was answering, and Roundtable couldn’t find the reply after retrying. Open the chat there to see it."
        );
      }
      const wantsMedia = mode === "image" || mode === "video" || mode === "gif";
      const deadline = Date.now() + (mode === "video" || mode === "gif" ? 20 : 12) * 60 * 1000;
      let lastSig = "", stableSince = Date.now(), emptyTicks = 0, sawGenerating = false;
      while (Date.now() < deadline && !runState.stopped) {
        await Promise.race([sleep(1000), runState.stopPromise]);
        if (runState.stopped) break;
        const gen = generatingSignal(wantsMedia);
        const generating = gen.active;
        if (generating) sawGenerating = true;
        const t = best();
        const media = matched() ? replyMedia() : [];
        const cites = citationsFor(runState, matched());
        const sig = t + "|" + media.length + "|" + cites.map((c) => c.url).join(",");
        if (sig !== lastSig) {
          lastSig = sig; stableSince = Date.now();
          if (t) report("progress", { jobId, status: "writing", text: t, citations: cites, warning: warn() });
          continue;
        }
        if (!t && !media.length) {
          emptyTicks += 1;
          if (emptyTicks >= (wantsMedia ? 180 : generating ? 180 : 90)) break;
          continue;
        }
        emptyTicks = 0;
        const decide = streamApi() && streamApi().completionDecision;
        const verdict = decide ? decide({
          hasContent: !!(t || media.length),
          stableMs: Date.now() - stableSince,
          generating, strongGenerating: gen.strong,
          streamEnded: runState.stream.ended, streamActive: runState.stream.active > 0,
          finishedSign: replyFinished(lastResponseEl()),
          wantsMedia, hasMedia: media.length > 0, sawGenerating,
        }) : { finish: false };
        if (verdict.finish) {
          if (verdict.warning) warnings.push(P.name + " still looked busy, but the answer had stopped changing, so Roundtable took it as finished. Open the chat there to check.");
          break;
        }
      }
      const text = best();
      const raw = mergedRawMedia(runState, matched() ? replyMedia() : []);
      const media = raw.length ? await packMedia(raw).catch(() => []) : [];
      if (media.warning) warnings.push(media.warning);
      // Fetch-again also collects files the AI made (the reload-recovery
      // path leaves them, as before, to avoid surprise downloads).
      if (isFetch && !runState.stopped && matched()) {
        const parts = replyParts().length ? replyParts().map(turnContainer).filter(Boolean) : [lastTurn()].filter(Boolean);
        const collected = parts.length ? await collectFiles(parts).catch(() => ({ files: [], warning: "" })) : { files: [], warning: "" };
        if (collected.warning) warnings.push(collected.warning);
        const fromCode = collected.files.length ? [] : codeFiles(parts, prompt);
        const seenNames = new Set(media.map((m) => m.name));
        for (const f of collected.files.concat(fromCode)) if (!seenNames.has(f.name)) media.push(f);
      }
      if (runState.stopped) {
        runState.terminal = true;
        report("stopped", { jobId, text, citations: citationsFor(runState, matched()), warning: warn(), media, chatUrl: location.href });
        return;
      }
      if (!text && !media.length)
        throw new Error(
          isFetch
            ? "Roundtable couldn’t find that reply on " + P.name + ". Open the chat there to check it finished, then fetch again."
            : "The " + P.name + " tab reloaded while it was answering, and no reply came back. Open the chat there to see it."
        );
      runState.terminal = true;
      report("done", { jobId, text, citations: citationsFor(runState, matched()), warning: warn(), media, chatUrl: location.href });
    } catch (e) {
      if (!runState.terminal) {
        runState.terminal = true;
        if (runState.stopped) report("stopped", { jobId, text: best(), citations: citationsFor(runState, matched()), warning: warn(), media: [], chatUrl: location.href });
        else report("error", { jobId, error: e.message || String(e), citations: citationsFor(runState, matched()), chatUrl: location.href });
      }
    } finally {
      clearInterval(beat);
      if (runState.stream.reportTimer) clearTimeout(runState.stream.reportTimer);
      busy = false;
      if (activeRun === runState) activeRun = null;
    }
  }

  // ---------- Provider project home (best effort, never blocks) ----------
  // New chats start inside a "Roundtable" project where the AI supports one
  // (ChatGPT/Claude projects; Gemini skill invoked per chat; Muse plain).
  // Every step is label-based and timed; any failure returns plain and the
  // background falls back to a normal new chat.
  function fieldValue(el) {
    return ((el && (el.value != null ? el.value : el.innerText)) || "").trim();
  }
  function setField(el, value) {
    if (!el) return false;
    try {
      el.focus();
      if (el.tagName === "TEXTAREA" || el.tagName === "INPUT") {
        const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        document.execCommand("selectAll", false);
        document.execCommand("insertText", false, value);
      }
      return fieldValue(el).length > 0;
    } catch (e) {
      return false;
    }
  }
  function findField(hints, root) {
    const els = Array.from((root || document).querySelectorAll("input, textarea, [contenteditable='true']")).filter(visible);
    const score = (el) => {
      const hay = [el.getAttribute("placeholder"), el.getAttribute("aria-label"), el.getAttribute("name"), el.id]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      let labelText = "";
      try {
        const lab = el.closest("label") || (el.id && document.querySelector("label[for='" + CSS.escape(el.id) + "']"));
        if (lab) labelText = (lab.innerText || "").toLowerCase();
      } catch (e) {}
      const all = hay + " " + labelText;
      let best = -1;
      (hints || []).forEach((h, i) => {
        if (all.includes(h)) best = Math.max(best, 100 - i * 10);
      });
      return best;
    };
    return els.map((el) => [score(el), el]).filter(([n]) => n >= 0).sort((a, b) => b[0] - a[0]).map(([, el]) => el)[0] || null;
  }
  function dialogRoot() {
    return first(["[role='dialog']", "[role='alertdialog']", ".cdk-overlay-container"], { mustBeVisible: true }) || document;
  }
  async function setProjectInstructions(cfg, brief) {
    if (!brief || !cfg.instructionsLabels) return false;
    try {
      if (!clickByText(cfg.instructionsLabels)) return false;
      await sleep(700);
      // ChatGPT: Project settings opens a panel; Instructions may be a row inside.
      clickByText(["Instructions"]);
      await sleep(500);
      const field = await waitFor(
        () => findField(["instructions", "custom instructions", "how should"], dialogRoot()) || first(["textarea"], { mustBeVisible: true }),
        3000,
        250
      );
      if (!field) { pressEscape(); return false; }
      const cur = fieldValue(field);
      if (cur && !cur.includes("Roundtable personal workspace")) { pressEscape(); return false; }
      if (!setField(field, brief)) { pressEscape(); return false; }
      await sleep(300);
      clickByText(cfg.saveLabels || ["Save"]);
      await sleep(600);
      pressEscape();
      return true;
    } catch (e) {
      return false;
    }
  }
  async function ensureProjectHome(msg) {
    const cfg = P.project || { kind: "none" };
    const plain = (reason) => ({ status: "plain", reason });
    try {
      if (signedOut()) return plain("signed out");
      if (cfg.kind === "none") return plain("no project container on this AI");
      const brief = String(msg.brief || "").slice(0, 900);
      const cached = String(msg.cachedUrl || "");
      const pattern = cfg.linkPattern ? new RegExp(cfg.linkPattern) : null;
      const onProject = () => pattern && pattern.test(location.pathname) && !!first(P.input);
      if (onProject()) {
        if (msg.setInstructions) await setProjectInstructions(cfg, brief);
        return { status: "project", url: location.href, label: "Roundtable project" };
      }
      if (cached && location.href.split(/[?#]/)[0] === cached.split(/[?#]/)[0] && first(P.input))
        return { status: "project", url: location.href, label: "Roundtable project", invoke: cfg.invoke || "" };
      // Existing Roundtable project link in the sidebar/list (href pattern +
      // name, never name alone — a chat could share the title).
      if (pattern) {
        const links = Array.from(document.querySelectorAll("a[href]")).filter(visible);
        const hit = links.find((a) => {
          try {
            const u = new URL(a.getAttribute("href"), location.origin);
            return u.host === location.host && pattern.test(u.pathname) && /roundtable/i.test(a.innerText || a.getAttribute("aria-label") || "");
          } catch (e) { return false; }
        });
        if (hit) {
          hit.click();
          const ok = await waitFor(() => onProject() || (first(P.input) && /roundtable/i.test(document.body.innerText.slice(0, 4000))), 6000, 300);
          if (ok) {
            if (msg.setInstructions) await setProjectInstructions(cfg, brief);
            return { status: "project", url: location.href, label: "Roundtable project" };
          }
          return plain("project link didn't open a composer");
        }
      }
      // Gemini skill already created? Its name shows on the skills page.
      if (cfg.kind === "skill" && /\/customize\/skills/.test(location.pathname)) {
        const body = document.body.innerText || "";
        if (/\broundtable\b/i.test(body)) return { status: "project", url: location.href, label: "Roundtable skill", invoke: cfg.invoke };
      }
      // Need the list page first (Claude /projects, Gemini skills).
      if (cfg.listUrl && location.href.split(/[?#]/)[0] !== cfg.listUrl && providerId !== "chatgpt")
        return { status: "navigate", url: cfg.listUrl };
      // Create flow.
      if (providerId === "chatgpt") {
        // Hover-reveal + next to Projects: nudge, then look for the label.
        const row = Array.from(document.querySelectorAll("a, button, [role='button'], div")).filter(visible)
          .find((el) => (el.innerText || "").trim() === "Projects");
        if (row) row.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        await sleep(400);
      }
      if (!clickByText(cfg.createLabels || [])) return plain("no create-project button found");
      await sleep(800);
      if (cfg.createManualLabels) {
        clickByText(cfg.createManualLabels);
        await sleep(800);
      }
      const root = dialogRoot();
      const nameField = await waitFor(() => findField(cfg.nameHints, root) || first(["input[type='text']", "input:not([type])"], { mustBeVisible: true }), 5000, 250);
      if (!nameField) { pressEscape(); return plain("create dialog had no name field"); }
      setField(nameField, cfg.kind === "skill" ? "roundtable" : "Roundtable");
      const descField = cfg.descHints ? findField(cfg.descHints, root) : null;
      if (descField && descField !== nameField)
        setField(descField, cfg.kind === "skill" ? "Use for Roundtable questions. " + brief.slice(0, 300) : brief.slice(0, 500));
      if (cfg.kind === "skill") {
        const inst = findField(["instructions"], root);
        if (inst && inst !== nameField && inst !== descField) setField(inst, brief);
      }
      if (cfg.memoryLabels) clickByText(cfg.memoryLabels);
      await sleep(300);
      if (!clickByText(cfg.submitLabels || ["Create"])) { pressEscape(); return plain("no create/save button found"); }
      const landed = await waitFor(
        () => onProject() || (cfg.kind === "skill" && /\broundtable\b/i.test(document.body.innerText || "")) || null,
        8000,
        400
      );
      if (!landed) return plain("project creation didn't land");
      if (cfg.kind === "skill") return { status: "project", url: location.href, label: "Roundtable skill", invoke: cfg.invoke };
      await setProjectInstructions(cfg, brief);
      const ready = await waitFor(() => first(P.input), 6000, 300);
      if (!ready) return plain("project opened without a composer");
      return { status: "project", url: location.href, label: "Roundtable project" };
    } catch (e) {
      return plain(e.message || String(e));
    }
  }
  // Gemini skill invocation: type /roundtable, pick the suggestion. Failure
  // is honest plain-chat: clear the box and let the prompt send normally.
  async function invokeProjectSkill(name) {
    try {
      const input = await typePrompt("/" + name);
      const hit = await waitFor(() => {
        const items = Array.from(document.querySelectorAll("[role='option'], [role='menuitem'], button, [role='button']")).filter(visible);
        return items.find((el) => new RegExp("\\b" + name + "\\b", "i").test(el.innerText || el.getAttribute("aria-label") || "")) || null;
      }, 4000, 250);
      if (!hit) {
        input.focus();
        document.execCommand("selectAll", false);
        document.execCommand("delete", false);
        return false;
      }
      hit.click();
      await sleep(600);
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------- Past chats ----------

  function historyLinks() {
    const H = P.history || {};
    const re = new RegExp(H.pattern || "^$");
    const out = [];
    const seen = new Set();
    for (const s of H.links || []) {
      let nodes = [];
      try {
        nodes = document.querySelectorAll(s);
      } catch (e) {
        continue;
      }
      nodes.forEach((a) => {
        let url;
        try {
          url = new URL(a.getAttribute("href"), location.origin);
        } catch (e) {
          return;
        }
        if (url.host !== location.host || !re.test(url.pathname)) return;
        const key = url.pathname;
        if (seen.has(key)) return;
        seen.add(key);
        const title = ((a.innerText || "").trim().split("\n")[0] || a.getAttribute("aria-label") || a.title || "Untitled chat").slice(0, 140);
        out.push({ title, url: url.origin + url.pathname });
      });
    }
    return out;
  }

  async function listChats(limit) {
    const max = Math.min(Math.max(limit || 30, 1), 100);
    let items = await waitFor(() => {
      const l = historyLinks();
      return l.length ? l : null;
    }, 8000, 400);
    if (!items) {
      // The sidebar may be closed: try opening it once.
      const opener = first([
        "button[aria-label*='Open sidebar' i]",
        "button[aria-label*='Main menu' i]",
        "button[data-test-id='side-nav-menu-button']",
        "button[aria-label*='Expand' i][aria-label*='menu' i]",
        "button[aria-label*='sidebar' i]"
      ]);
      if (opener) {
        opener.click();
        await sleep(1200);
      }
      items = await waitFor(() => {
        const l = historyLinks();
        return l.length ? l : null;
      }, 8000, 400);
    }
    if (!items) return { items: [], note: `Couldn’t find a list of chats on ${P.name}. Check that you’re signed in.` };
    // Scroll the list to load older chats.
    const scroller = first((P.history && P.history.scroll) || []);
    for (let i = 0; i < 8 && items.length < max && scroller; i++) {
      scroller.scrollTop = scroller.scrollHeight;
      await sleep(900);
      const more = historyLinks();
      if (more.length <= items.length) break;
      items = more;
    }
    return { items: items.slice(0, max) };
  }

  function chatTitle() {
    return (document.title || "")
      .replace(/\s*[-|–]\s*(ChatGPT|Claude|Gemini|Google Gemini|Muse)\s*$/i, "")
      .trim();
  }

  function readTurns() {
    const found = [];
    for (const spec of P.turns || []) {
      let nodes = [];
      try {
        nodes = document.querySelectorAll(spec.sel);
      } catch (e) {
        continue;
      }
      nodes.forEach((el) => {
        let role = spec.role || (spec.roleAttr ? el.getAttribute(spec.roleAttr) : "") || "assistant";
        role = /user|human/i.test(role) ? "user" : "assistant";
        found.push({ el, role });
      });
    }
    // Drop matches nested inside another match, then keep page order.
    const kept = found.filter((a) => !found.some((b) => b !== a && b.el.contains(a.el)));
    kept.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    let total = 0;
    const turns = [];
    for (const k of kept) {
      // Assistant turns keep their formatting as markdown; user turns are
      // plain typed text.
      const text = (k.role === "assistant" ? answerText(k.el) : (k.el.innerText || "").trim()).slice(0, 20000);
      if (!text) continue;
      total += text.length;
      if (total > 200000) break;
      turns.push({ role: k.role, text });
    }
    return turns;
  }

  async function readChat() {
    let turns = await waitFor(() => {
      const t = readTurns();
      return t.length ? t : null;
    }, 20000, 500);
    if (!turns && P.textFallback) {
      const main = document.querySelector("main") || document.body;
      const text = (main.innerText || "").trim().slice(0, 100000);
      if (text) turns = [{ role: "transcript", text }];
    }
    await sleep(800);
    const again = readTurns();
    if (again.length > (turns || []).length) turns = again;
    if (!turns || !turns.length) return { title: chatTitle(), turns: [], url: location.href, note: `Couldn’t read this chat on ${P.name}.` };
    return { title: chatTitle(), turns, url: location.href };
  }


  // ---------- Connectors: read the list on the site's own connectors page ----------
  // Only menu and tab labels from providers.js are clicked here (Settings, Plugins,
  // Connectors). Nothing that connects, adds or removes anything is ever pressed.
  const ON_WORDS = [/^disconnect$/i, /^connected$/i, /^manage$/i, /^configure$/i, /^enabled$/i, /^remove$/i, /^added$/i, /^on$/i];
  const OFF_WORDS = [/^connect$/i, /^add$/i, /^enable$/i, /^install$/i, /^off$/i];
  const GENERIC = /^(connectors?|apps?|plugins?|settings|your connectors|connected apps|connected|discover|available|browse( connectors| apps)?|add( a)? custom connector|custom connectors?|directory|customize|general|account|profile|\+)$/i;
  const BADGE_WORDS = /\b(connected|added|beta|new|popular|featured|official|enabled)\b/gi;
  function labelOf(el) {
    return ((el.innerText || el.getAttribute("aria-label") || "") + "").trim();
  }
  function clickByText(labels) {
    const want = labels.map((l) => l.toLowerCase());
    const els = Array.from(document.querySelectorAll("button, a, [role='tab'], [role='menuitem'], [role='button']")).filter(visible);
    const hit =
      els.find((el) => want.includes(labelOf(el).toLowerCase())) ||
      els.find((el) => want.some((w) => labelOf(el).toLowerCase().startsWith(w + " ")));
    if (hit) {
      hit.click();
      return true;
    }
    return false;
  }
  function isStateWord(t) {
    return ON_WORDS.some((r) => r.test(t)) || OFF_WORDS.some((r) => r.test(t));
  }
  const normName = (n) => (n || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  function cleanName(raw) {
    let name = (raw || "").split("\n")[0].trim();
    name = name.replace(/^(disconnect|connect|manage|configure|remove|add|enable|disable)\s+/i, "");
    name = name.replace(/^more options for\s+/i, "");
    name = name.replace(BADGE_WORDS, "").replace(/\s{2,}/g, " ").trim().replace(/[·•|:-]+$/, "").trim();
    if (!name || name.length < 2 || name.length > 60 || GENERIC.test(name) || isStateWord(name)) return "";
    return name;
  }
  const STATE_RANK = { on: 3, listed: 2, off: 1 };
  function mergeInto(map, name, state) {
    const clean = cleanName(name);
    if (!clean || !state) return;
    const key = normName(clean);
    const prev = map.get(key);
    if (!prev || STATE_RANK[state] > STATE_RANK[prev.state]) map.set(key, { name: clean, state });
  }
  // Which section (Connected vs Discover…) an element sits under, by the
  // nearest heading before it in the page.
  function sectionState(el, cfg) {
    const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, [role='heading']")).filter(visible);
    let best = null;
    for (const h of headings) {
      if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) best = h;
    }
    if (!best) return null;
    const text = labelOf(best).toLowerCase();
    if ((cfg.connectedSection || []).some((pat) => new RegExp(pat, "i").test(text))) return "on";
    if ((cfg.availableSection || []).some((pat) => new RegExp(pat, "i").test(text))) return "off";
    return null;
  }
  function nameNear(control, root) {
    const aria = control.getAttribute("aria-label") || "";
    const fromAria = cleanName(aria);
    if (fromAria && /^(disconnect|connect|more options for|manage|remove)\s+/i.test(aria)) return fromAria;
    let row = control.parentElement;
    for (let i = 0; i < 6 && row && row !== root; i++, row = row.parentElement) {
      const heading = row.querySelector("h1, h2, h3, h4, [role='heading'], strong");
      if (heading) { const n = cleanName(labelOf(heading)); if (n) return n; }
      const img = row.querySelector("img[alt]");
      if (img) { const n = cleanName(img.alt); if (n) return n; }
      const lines = (row.innerText || "").split("\n").map((t) => t.trim()).filter((t) => t && !isStateWord(t));
      if (lines.length) { const n = cleanName(lines[0]); if (n) return n; }
    }
    return "";
  }
  function scrapeConnectors(root, cfg, map) {
    const controls = Array.from(root.querySelectorAll("button, a, [role='switch'], input[type='checkbox'], [role='button']")).filter(visible);
    for (const c of controls) {
      const label = labelOf(c);
      const aria = c.getAttribute("aria-label") || "";
      let state = null;
      let name = "";
      const disc = aria.match(/^disconnect\s+(.+)$/i);
      const more = aria.match(/^more options for\s+(.+)$/i);
      const conn = aria.match(/^(?:connect|add|enable)\s+(.+)$/i);
      if (disc) { state = "on"; name = disc[1]; }
      else if (more) { state = providerId === "gemini" ? "on" : "listed"; name = more[1]; }
      else if (conn) { state = "off"; name = conn[1]; }
      else if (c.matches("[role='switch'], input[type='checkbox']")) state = c.getAttribute("aria-checked") === "true" || c.checked ? "on" : "off";
      else if (ON_WORDS.some((r) => r.test(label))) state = "on";
      else if (OFF_WORDS.some((r) => r.test(label))) state = "off";
      if (!state) continue;
      if (!name) name = nameNear(c, root);
      mergeInto(map, name, state);
    }
  }
  function linkedConnectors(root, cfg, map) {
    for (const a of Array.from(root.querySelectorAll("a[href]")).filter(visible)) {
      const href = a.getAttribute("href") || "";
      if (!/connector|\/apps?\/|plugin/i.test(href)) continue;
      const heading = a.querySelector("h1, h2, h3, h4, [role='heading'], strong");
      const img = a.querySelector("img[alt]");
      const name = cleanName(heading ? labelOf(heading) : img ? img.alt : labelOf(a));
      if (name) mergeInto(map, name, sectionState(a, cfg) || cfg.listedMeans || "listed");
    }
  }
  // Cards: a heading (the app's name) with a logo and/or a state badge/button.
  function cardConnectors(root, cfg, map) {
    const headings = Array.from(root.querySelectorAll("h2, h3, h4, [role='heading']")).filter(visible);
    for (const h of headings) {
      const name = cleanName(labelOf(h));
      if (!name) continue;
      let card = h.parentElement;
      for (let i = 0; i < 5 && card && card !== root; i++, card = card.parentElement) {
        const inner = card.querySelectorAll("h2, h3, h4, [role='heading']").length;
        if (inner > 1) break;
        const text = card.innerText || "";
        const hasImg = !!card.querySelector("img");
        const hasControl = !!card.querySelector("button, a, [role='switch']");
        const badge = /\b(connected|added)\b/i.test(text);
        if (!hasImg && !hasControl && !badge) continue;
        let state = badge ? "on" : sectionState(card, cfg);
        if (!state) {
          const labels = Array.from(card.querySelectorAll("button, a, [role='button']")).map(labelOf);
          if (labels.some((t) => ON_WORDS.some((r) => r.test(t)))) state = "on";
          else if (labels.some((t) => OFF_WORDS.some((r) => r.test(t)))) state = "off";
        }
        mergeInto(map, name, state || cfg.listedMeans || "listed");
        break;
      }
    }
    // Logo-only cards: img alt is the name.
    for (const img of Array.from(root.querySelectorAll("img[alt]")).filter(visible)) {
      const name = cleanName(img.alt);
      if (!name) continue;
      let card = img.parentElement;
      for (let i = 0; i < 4 && card && card !== root; i++, card = card.parentElement) {
        if (/\b(connected|added)\b/i.test(card.innerText || "")) { mergeInto(map, name, "on"); break; }
        if (card.querySelector("button, a")) { mergeInto(map, name, sectionState(card, cfg) || cfg.listedMeans || "listed"); break; }
      }
    }
  }
  function headingScope(pattern) {
    if (!pattern) return null;
    const re = new RegExp(pattern, "i");
    const h = Array.from(document.querySelectorAll("h1, h2, h3, [role='heading']")).filter(visible).find((el) => re.test(labelOf(el).trim()));
    if (!h) return null;
    let node = h.closest("[role='dialog']") || h.parentElement;
    for (let i = 0; i < 6 && node && node !== document.body; i++, node = node.parentElement) {
      if (node.querySelectorAll("button, a").length >= 3) return node;
    }
    return h.parentElement;
  }
  async function readConnectors() {
    const cfg = P.connectors || {};
    if (cfg.notReadable) {
      return { items: [], notReadable: true, signedIn: !signedOut(), scopeFound: false, finalUrl: location.href,
        note: P.name + " doesn’t list connectors on its website, so Roundtable can’t read them here. Check connectors in the " + P.name + " app." };
    }
    await sleep(1200);
    if (providerId === "chatgpt") {
      // Hash route first: only trust it if a Plugins/Apps dialog actually shows.
      if (!headingScope(cfg.dialogHeading)) {
        for (const step of cfg.steps || []) {
          if (await waitFor(() => clickByText(step) || null, 4000, 400)) await sleep(1200);
          if (headingScope(cfg.dialogHeading)) break;
        }
      }
    } else {
      for (const step of cfg.steps || []) {
        if (await waitFor(() => clickByText(step) || null, 3000, 400)) await sleep(1200);
      }
    }
    const out = signedOut();
    const scopeEl = () =>
      headingScope(cfg.dialogHeading) || headingScope(cfg.panelHeading) || first(cfg.scope || ["main"]) || document.querySelector("main");
    if (out) {
      return { items: [], signedIn: false, scopeFound: !!scopeEl(), finalUrl: location.href,
        note: "You’re signed out of " + P.name + " in this browser, so its connectors can’t be read. Sign in on " + P.host + ", then check again." };
    }
    const map = new Map();
    let lastCount = -1;
    let stablePolls = 0;
    const deadline = Date.now() + 15000;
    let scopeFound = false;
    while (Date.now() < deadline) {
      const root = scopeEl();
      scopeFound = !!root;
      if (root) {
        scrapeConnectors(root, cfg, map);
        linkedConnectors(root, cfg, map);
        cardConnectors(root, cfg, map);
        // Scroll stepwise so lazy lists load more cards.
        let scroller = root;
        for (let i = 0; i < 5 && scroller; i++, scroller = scroller.parentElement) {
          if (scroller.scrollHeight > scroller.clientHeight + 40) { scroller.scrollTop += Math.max(300, scroller.clientHeight * 0.8); break; }
        }
        window.scrollBy(0, Math.max(300, window.innerHeight * 0.8));
      }
      if (map.size === lastCount && map.size > 0) {
        stablePolls += 1;
        if (stablePolls >= 3) break;
      } else {
        stablePolls = 0;
        lastCount = map.size;
      }
      if (map.size >= 200) break;
      await sleep(600);
    }
    const items = Array.from(map.values()).slice(0, 200);
    return {
      items,
      signedIn: true,
      scopeFound,
      finalUrl: location.href,
      note: items.length ? "" : "Couldn’t find a list of connectors on " + P.name + ". Open the page with “Manage” to check them there.",
    };
  }

  // ---------- Site check, for the popup's Check button ----------
  // Only looks: it types, clicks and sends nothing.
  async function checkSite() {
    await waitFor(() => first(P.input) || signedOut(), 8000, 400);
    const out = signedOut();
    const items = [{ label: "Signed in", ok: !out, note: out ? `Sign in on ${P.host} in this browser.` : "" }];
    if (out) return { items };
    const box = first(P.input);
    items.push({ label: "Chat box", ok: !!box, note: box ? "" : "The chat box moved or was renamed on the site." });
    if (P.modelButton && P.modelButton.length) {
      const m = first(P.modelButton);
      items.push({ label: "Model picker", ok: !!m, note: m ? "" : "Roundtable will use the site’s current model." });
    }
    if (P.toolsButton && P.toolsButton.length) {
      const t = first(P.toolsButton);
      items.push({ label: "Tools menu", ok: !!t, note: t ? "" : "Image, video and canvas modes may not switch on." });
    }
    const replies = responses();
    if (replies.length) {
      const last = replies[replies.length - 1];
      const text = answerText(last);
      items.push({ label: "Reading replies", ok: !!text || mediaIn(lastTurn()).length > 0, note: text ? "Last reply starts “" + text.replace(/\s+/g, " ").slice(0, 50) + "…”" : "A reply is on the page but Roundtable read no text from it." });
      const pics = mediaIn(lastTurn()).filter((m) => m.kind === "image" || m.kind === "gif");
      if (pics.length) {
        const packed = await packMedia(pics);
        const got = packed.filter((m) => m.data).length;
        items.push({ label: "Copying pictures", ok: got === pics.length, note: got + " of " + pics.length + " copied" });
      }
      if (P.done && P.done.length) {
        const fin = replyFinished(last);
        items.push({ label: "Finished-reply sign", ok: fin, note: fin ? "" : "Roundtable will fall back to waiting for the text to stop changing." });
      }
    } else {
      items.push({ label: "Reading replies", ok: null, note: "Open a chat that has a reply to check this." });
    }
    return { items };
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) return;
    if (msg.type === "ping") {
      // Signed in unless the page shows a sign-in screen. A missing chat box only means the
      // page is still loading or on another screen (settings, a project), not that you're out.
      sendResponse({ ok: true, provider: providerId, signedIn: !signedOut(), hasInput: !!first(P.input), href: location.href });
      return;
    }
    if (msg.type === "check") {
      checkSite().then(
        (data) => sendResponse({ ok: true, data }),
        (e) => sendResponse({ ok: false, error: e.message || String(e) })
      );
      return true;
    }
    if (msg.type === "run") {
      sendResponse({ ok: true });
      run(msg);
      return;
    }
    if (msg.type === "recover") {
      // Ack even when busy: the original run survived navigation and owns it.
      sendResponse({ ok: true, recovering: !busy, busyJobId: busy && activeRun ? activeRun.jobId : null });
      if (!busy) recoverRun(msg);
      return;
    }
    if (msg.type === "fetch") {
      // Fetch-again: re-read the latest reply in this chat. Never types
      // or sends the prompt. Busy means another job owns this tab.
      if (busy) {
        sendResponse({
          ok: false,
          busy: true,
          busyJobId: activeRun ? activeRun.jobId : null,
          error: P.name + " is still answering another message in this tab, so Roundtable can’t fetch this reply yet. Wait for it to finish, then fetch again.",
        });
        return;
      }
      sendResponse({ ok: true, fetching: true });
      recoverRun({ ...msg, fetch: true });
      return;
    }
    if (msg.type === "stop") {
      const runState = activeRun;
      if (runState && runState.jobId === msg.jobId && !runState.terminal) {
        runState.stopped = true;
        // Press the site's own stop button so generation actually ends;
        // the run loop then reports "stopped" with the partial reply.
        try {
          const b = first(P.stop);
          if (b) b.click();
        } catch (e) {}
        if (runState.stopResolve) runState.stopResolve();
        sendResponse({ ok: true, stopped: true });
      } else {
        sendResponse({ ok: false, stopped: false });
      }
      return;
    }
    if (msg.type === "projectHome") {
      ensureProjectHome(msg).then(
        (data) => sendResponse({ ok: true, data }),
        (e) => sendResponse({ ok: true, data: { status: "plain", reason: e.message || String(e) } })
      );
      return true;
    }
    if (msg.type === "connectors") {
      readConnectors().then(
        (data) => sendResponse({ ok: true, data }),
        (e) => sendResponse({ ok: false, error: e.message || String(e) })
      );
      return true;
    }
    if (msg.type === "history") {
      const work = msg.op === "list" ? listChats(msg.limit) : readChat();
      work.then(
        (data) => sendResponse({ ok: true, data }),
        (e) => sendResponse({ ok: false, error: e.message || String(e) })
      );
      return true;
    }
  });
})();
})();
