importScripts("providers.js");

// jobId -> port of the Roundtable page that started it
const jobs = new Map();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Your published Roundtable. Change it in the extension's settings if the address changes.
const DEFAULT_ORIGINS = ["https://impartial-frictionless-502157.framer.app", "https://theroundtable.framer.ai", "https://www.theroundtable.space", "https://theroundtable.space"];

async function allowedOrigins() {
  const { allowedOrigins = DEFAULT_ORIGINS } = await chrome.storage.sync.get("allowedOrigins");
  return allowedOrigins.map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
}

async function isAllowed(origin) {
  const list = await allowedOrigins();
  // Framer's editor preview is always allowed so you can test while designing.
  if (/^https:\/\/([a-z0-9-]+\.)*framercanvas\.com$/.test(origin) || origin === "https://framer.com") return true;
  // Your published Roundtable addresses are always allowed, even if the saved list leaves them out.
  if (DEFAULT_ORIGINS.includes(origin)) return true;
  // Any other address has to be added in the extension's settings first.
  return list.includes(origin);
}

function waitForComplete(tabId, timeoutMs = 30000) {
  return new Promise((resolve) => {
    const timer = setTimeout(done, timeoutMs);
    function done() {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }
    function listener(id, info) {
      if (id === tabId && info.status === "complete") done();
    }
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then((t) => t.status === "complete" && done()).catch(done);
  });
}

async function ensureTab(providerId, { newChat, homeUrl, chatUrl }) {
  const p = AIRT_PROVIDERS[providerId];
  const home = homeUrl && homeUrl.startsWith("https://" + p.host) ? homeUrl : p.home;
  // A Roundtable project carries on in the same chat on each site when it can.
  const resume = !newChat && chatUrl && sameSite(chatUrl, providerId) ? chatUrl : "";
  const found = await chrome.tabs.query({ url: `https://${p.host}/*` });
  // Prefer a tab that's loaded; Chrome unloads tabs it hasn't used in a while.
  let tab = found.find((t) => !t.discarded && t.status !== "unloaded") || found[0];
  if (tab && (tab.discarded || tab.status === "unloaded") && !newChat && !resume) {
    await chrome.tabs.reload(tab.id).catch(() => {});
    await sleep(500);
    await waitForComplete(tab.id);
    await sleep(2000);
    return tab.id;
  }
  if (!tab) {
    tab = await chrome.tabs.create({ url: resume || home, active: false });
  } else if (newChat) {
    await chrome.tabs.update(tab.id, { url: home });
  } else if (resume && stripUrl(tab.url) !== stripUrl(resume)) {
    await chrome.tabs.update(tab.id, { url: resume });
  } else {
    return tab.id;
  }
  await sleep(500);
  await waitForComplete(tab.id);
  await sleep(2000); // let the app finish loading
  return tab.id;
}

// Keeps Chrome from unloading an AI tab that's waiting in the background.
function keepTab(tabId) {
  chrome.tabs.update(tabId, { autoDiscardable: false }).catch(() => {});
}

// While Roundtable is open, Chrome's Memory Saver mustn't put the AI tabs to sleep:
// a sleeping tab can't take a message, and the AI shows as disconnected.
async function holdAiTabs() {
  for (const id of Object.keys(AIRT_PROVIDERS)) {
    const tabs = await chrome.tabs.query({ url: `https://${AIRT_PROVIDERS[id].host}/*` }).catch(() => []);
    for (const t of tabs) if (t.autoDiscardable !== false) keepTab(t.id);
  }
}

// After an install or update, AI tabs that were already open still run the old helper
// script, which can no longer reach the extension. Put the new one in them.
async function refreshAiTabs() {
  for (const id of Object.keys(AIRT_PROVIDERS)) {
    const tabs = await chrome.tabs.query({ url: `https://${AIRT_PROVIDERS[id].host}/*` }).catch(() => []);
    for (const t of tabs) {
      if (t.discarded || t.status === "unloaded") continue;
      chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["inject.js"] }).catch(() => {});
    }
  }
}

function stripUrl(u) {
  try {
    const x = new URL(u);
    return x.origin + x.pathname.replace(/\/+$/, "");
  } catch (e) {
    return "";
  }
}

async function pingTab(tabId) {
  for (let i = 0; i < 10; i++) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "ping" });
      if (res && res.ok) return res;
    } catch (e) {
      if (i === 1) {
        // Tab was open before the extension was installed or updated: inject now.
        await chrome.scripting
          .executeScript({ target: { tabId }, files: ["inject.js"] })
          .catch(() => {});
      }
    }
    await sleep(700);
  }
  return null;
}

async function ensureContentScript(tabId) {
  const res = await pingTab(tabId);
  if (res) return res;
  // Still no answer: the tab is stuck or was unloaded. Reload it once and try again,
  // so a dropped tab doesn't show up as a disconnected AI.
  await chrome.tabs.reload(tabId).catch(() => {});
  await sleep(500);
  await waitForComplete(tabId);
  await sleep(2500);
  const again = await pingTab(tabId);
  if (again) return again;
  throw new Error("Couldn’t connect to the tab. Reload it and try again.");
}

function send(port, msg) {
  try {
    port.postMessage(msg);
  } catch (e) {
    /* page closed */
  }
}

const MODES = ["chat", "build", "image", "video", "gif"];
const MAX_FILES = 10;
const MAX_FILE_CHARS = 28 * 1024 * 1024; // about 20 MB per file once decoded
const MAX_TOTAL_CHARS = 60 * 1024 * 1024;

// Files arrive from the Roundtable page as data URLs. Keep only well-formed ones.
function cleanFiles(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  let total = 0;
  for (const f of list.slice(0, MAX_FILES)) {
    if (!f || typeof f.data !== "string" || !f.data.startsWith("data:")) continue;
    if (f.data.length > MAX_FILE_CHARS) continue;
    total += f.data.length;
    if (total > MAX_TOTAL_CHARS) break;
    out.push({
      name: String(f.name || "file").slice(0, 200),
      type: String(f.type || "").slice(0, 100),
      data: f.data,
    });
  }
  return out;
}

async function runTarget(port, jobId, prompt, target, files) {
  const { provider } = target;
  if (!AIRT_PROVIDERS[provider]) return;
  const mode = MODES.includes(target.mode) ? target.mode : "chat";
  try {
    send(port, { type: "progress", jobId, provider, status: "opening", text: "" });
    // A new chat for files and generation modes, so tool and attachment state starts clean.
    const tabId = await ensureTab(provider, { ...target, newChat: target.newChat || mode !== "chat" || files.length > 0 });
    keepTab(tabId);
    await ensureContentScript(tabId);
    await chrome.tabs.sendMessage(tabId, { type: "run", jobId, prompt, model: target.model || "Auto", mode, files });
  } catch (e) {
    send(port, { type: "error", jobId, provider, error: e.message || String(e) });
  }
}

// ---------- Past chats: read in a separate background tab, then closed ----------

function sameSite(url, providerId) {
  try {
    const u = new URL(url);
    const p = AIRT_PROVIDERS[providerId];
    return u.protocol === "https:" && (u.host === p.host || u.host.endsWith("." + p.host));
  } catch (e) {
    return false;
  }
}

// Opens an address in a background tab, asks the content script one question, then closes the tab.
async function pageJob(providerId, target, message, what) {
  const p = AIRT_PROVIDERS[providerId];
  if (!sameSite(target, providerId)) throw new Error("That address isn’t on " + p.name + ".");
  const tab = await chrome.tabs.create({ url: target, active: false });
  try {
    await sleep(500);
    await waitForComplete(tab.id);
    await sleep(2500);
    await ensureContentScript(tab.id);
    const res = await Promise.race([
      chrome.tabs.sendMessage(tab.id, message).catch((e) => {
        throw e;
      }),
      new Promise((_, rej) => setTimeout(() => rej(new Error(p.name + " took too long to answer.")), 60000)),
    ]);
    if (!res || !res.ok) throw new Error((res && res.error) || "Couldn’t read " + what + " on " + p.name + ".");
    return res.data;
  } finally {
    chrome.tabs.remove(tab.id).catch(() => {});
  }
}

async function historyJob(providerId, op, url, limit) {
  const p = AIRT_PROVIDERS[providerId];
  const target = op === "read" ? url : (p.history && p.history.listUrl) || p.home;
  return pageJob(providerId, target, { type: "history", op, limit }, "chats");
}

async function answerConnectors(port, msg) {
  const reply = (data) => send(port, { type: "reply", reqId: msg.reqId, ...data });
  try {
    const p = AIRT_PROVIDERS[msg.provider];
    if (!p) throw new Error("Unknown AI.");
    const cfg = p.connectors || {};
    const data = await pageJob(msg.provider, cfg.url || p.home, { type: "connectors" }, "connectors");
    reply({ ok: true, data: { ...data, manage: cfg.manage || p.home } });
  } catch (e) {
    reply({ ok: false, error: e.message || String(e) });
  }
}

async function answerHistory(port, msg) {
  const reply = (data) => send(port, { type: "reply", reqId: msg.reqId, ...data });
  try {
    if (!AIRT_PROVIDERS[msg.provider]) throw new Error("Unknown AI.");
    if (msg.type === "readChat" && !sameSite(msg.url, msg.provider)) throw new Error("That chat isn’t on " + AIRT_PROVIDERS[msg.provider].name + ".");
    const data = await historyJob(msg.provider, msg.type === "readChat" ? "read" : "list", msg.url, msg.limit);
    reply({ ok: true, data });
  } catch (e) {
    reply({ ok: false, error: e.message || String(e) });
  }
}

// ---------- Copying generated pictures into Roundtable ----------

function mediaHostAllowed(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && AIRT_MEDIA_HOSTS.some((re) => re.test(u.host));
  } catch (e) {
    return false;
  }
}

async function fetchMedia(url) {
  if (!mediaHostAllowed(url)) return { error: "Not an allowed address." };
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) return { error: "HTTP " + res.status };
  const blob = await res.blob();
  if (blob.size > (/^video\//.test(blob.type) ? 40 : 12) * 1024 * 1024) return { error: "Too large." };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { data: "data:" + (blob.type || "application/octet-stream") + ";base64," + btoa(bin) };
}

chrome.runtime.onConnectExternal.addListener((port) => {
  const origin = port.sender && port.sender.origin;
  const tab = port.sender && port.sender.tab;
  // Listen straight away so the page's first "hello" isn't lost while the
  // allowed-sites check is still reading storage.
  const allowed = isAllowed(origin);
  port.onMessage.addListener(async (msg) => {
    if (!(await allowed)) return;
    if (msg.type === "ping") {
      // The page's sign of life: answering it keeps this worker awake while Roundtable is open.
      send(port, { type: "pong" });
    } else if (msg.type === "hello") {
      send(port, { type: "hello", version: chrome.runtime.getManifest().version, features: ["files", "modes", "history", "connectors", "resume", "sites", "beat", "check", "ping"] });
      holdAiTabs();
    } else if (msg.type === "run" && msg.jobId && typeof msg.prompt === "string") {
      jobs.set(msg.jobId, port);
      const files = cleanFiles(msg.files);
      for (const target of msg.targets || []) runTarget(port, msg.jobId, msg.prompt, target, files);
    } else if (msg.type === "listConnectors" && msg.reqId) {
      answerConnectors(port, msg);
    } else if ((msg.type === "listChats" || msg.type === "readChat") && msg.reqId) {
      answerHistory(port, msg);
    } else if (msg.type === "openSite" && AIRT_PROVIDERS[msg.provider]) {
      ensureTab(msg.provider, { newChat: false }).then((id) => chrome.tabs.update(id, { active: true }));
    } else if (msg.type === "sites" && msg.reqId) {
      // Which AIs are signed in, for greying out the ones that aren't.
      Promise.all(Object.keys(AIRT_PROVIDERS).map(siteStatus)).then(
        (sites) => send(port, { type: "reply", reqId: msg.reqId, ok: true, data: sites.map((s) => ({ id: s.id, state: s.state })) }),
        (e) => send(port, { type: "reply", reqId: msg.reqId, ok: false, error: e.message || String(e) }),
      );
    }
  });
  port.onDisconnect.addListener(() => {
    for (const [id, p] of jobs) if (p === port) jobs.delete(id);
    pages.delete(port);
    updateBadge();
  });
  allowed.then(async (ok) => {
    if (!ok) {
      await chrome.storage.session.set({ lastBlocked: { origin, tabId: tab ? tab.id : null, at: Date.now() } }).catch(() => {});
      send(port, { type: "denied", origin });
      port.disconnect();
      updateBadge();
      return;
    }
    pages.set(port, { origin, tabId: tab ? tab.id : null, url: (port.sender && port.sender.url) || "", since: Date.now() });
    const { lastBlocked } = await chrome.storage.session.get("lastBlocked").catch(() => ({}));
    if (lastBlocked && lastBlocked.origin === origin) await chrome.storage.session.remove("lastBlocked").catch(() => {});
    updateBadge();
  });
});

// Progress from the AI tabs, passed on to the page that asked.
// Messages without a tab come from the extension's own popup.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;
  if (!sender.tab) {
    handlePopup(msg).then(sendResponse, (e) => sendResponse({ error: e.message || String(e) }));
    return true;
  }
  // Waits for the AI tabs (see sleep() in content.js): timers here aren't slowed down.
  if (msg.type === "sleep") {
    setTimeout(() => sendResponse(true), Math.min(Math.max(Number(msg.ms) || 0, 0), 5000));
    return true;
  }
  // A site saves a file by clicking a hidden link to it. While Roundtable collects a reply's
  // files, that click is caught in the page itself and the file comes to Roundtable instead
  // of the Downloads folder. Only for the tab that asked, and only until it says stop.
  if (msg.type === "catchDownloads") {
    chrome.scripting
      .executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] }, world: "MAIN", func: catchDownloadsInPage, args: [!!msg.on] })
      .then(() => sendResponse(true), () => sendResponse(false));
    return true;
  }
  if (msg.type === "fetchMedia") {
    fetchMedia(msg.url).then(sendResponse, (e) => sendResponse({ error: e.message || String(e) }));
    return true;
  }
  const port = jobs.get(msg.jobId);
  if (port) send(port, msg);
  // If Chrome restarted this worker mid-answer, the job list is gone: tell every
  // open Roundtable page, and the one that asked will pick it up.
  else if (msg.jobId) for (const p of pages.keys()) send(p, msg);
});

// ---------- Status for the popup and the toolbar badge ----------

// Roundtable pages connected right now: port -> { origin, tabId, url, since }
const pages = new Map();
let keepAlive = null;

const BRAND = { on: "#6E55F5", off: "#3A3558", blocked: "#FFB547", text: "#FFFFFF", textOff: "#F4F2FF", textBlocked: "#0C0B14" };

async function updateBadge() {
  const { lastBlocked } = await chrome.storage.session.get("lastBlocked").catch(() => ({}));
  const connected = pages.size > 0;
  let text = "", color = BRAND.off, textColor = BRAND.textOff, title = "Roundtable: not connected";
  if (connected) {
    text = "ON"; color = BRAND.on; textColor = BRAND.text;
    title = "Roundtable: connected";
  } else if (lastBlocked) {
    text = "!"; color = BRAND.blocked; textColor = BRAND.textBlocked;
    title = "Roundtable: your page was blocked. Click to allow it.";
  }
  try {
    // The toolbar mark is in colour while a Roundtable page is connected, grey when not.
    const set = connected ? "icons/icon" : "icons/off";
    await chrome.action.setIcon({ path: { 16: set + "16.png", 32: set + "32.png", 48: set + "48.png", 128: set + "128.png" } });
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
    if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: textColor });
    await chrome.action.setTitle({ title });
  } catch (e) {}
  // While a page is connected, keep this worker awake so the page doesn't drop
  // its connection every 30 seconds.
  if (connected && !keepAlive) keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  if (!connected && keepAlive) {
    clearInterval(keepAlive);
    keepAlive = null;
  }
}

function setBrandIcon() {
  chrome.action
    .setIcon({ path: { 16: "icons/icon16.png", 32: "icons/icon32.png", 48: "icons/icon48.png", 128: "icons/icon128.png" } })
    .catch(() => {});
}

async function siteStatus(id) {
  const p = AIRT_PROVIDERS[id];
  const tabs = await chrome.tabs.query({ url: `https://${p.host}/*` });
  if (!tabs.length) return { id, name: p.name, home: p.home, state: "closed" };
  // A tab Chrome put to sleep isn't gone: Roundtable wakes it when you ask.
  const awake = tabs.filter((t) => !t.discarded && t.status !== "unloaded");
  if (!awake.length) return { id, name: p.name, home: p.home, tabId: tabs[0].id, state: "asleep" };
  const ask = (t) =>
    Promise.race([chrome.tabs.sendMessage(t.id, { type: "ping" }).catch(() => null), new Promise((r) => setTimeout(() => r(null), 2500))]);
  for (const t of awake) {
    keepTab(t.id);
    let res = await ask(t);
    if (!res) {
      // No helper script answering (the tab was open before an update): put it in and ask again.
      await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["inject.js"] }).catch(() => {});
      res = await ask(t);
    }
    if (res && res.ok) return { id, name: p.name, home: p.home, tabId: t.id, state: res.signedIn ? "ready" : "signin" };
  }
  // Tab is open but the helper script isn't answering yet (opened before install,
  // still loading, or the tab is asleep).
  return { id, name: p.name, home: p.home, tabId: tabs[0].id, state: "unknown" };
}

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch (e) {
    return "";
  }
}

// Runs inside the AI's page (its own world, not the extension's), so it sees the page's
// own link clicks. Each caught file is posted to the Roundtable helper in the same tab.
function catchDownloadsInPage(on) {
  const w = window;
  if (!w.__rtCatch) {
    const origClick = HTMLAnchorElement.prototype.click;
    const send = async (a) => {
      try {
        const res = await fetch(a.href, { credentials: "include" });
        const blob = await res.blob();
        if (blob.size > 40 * 1024 * 1024) throw new Error("too large");
        const data = await new Promise((ok, bad) => {
          const r = new FileReader();
          r.onload = () => ok(r.result);
          r.onerror = bad;
          r.readAsDataURL(blob);
        });
        w.postMessage({ __roundtableFile: true, name: a.download || "", type: blob.type, data }, location.origin);
      } catch (e) {
        w.postMessage({ __roundtableFile: true, name: a.download || "", error: String(e && e.message) }, location.origin);
      }
    };
    const wants = (a) => w.__rtCatch.on && a && a.href && (a.hasAttribute("download") || /^blob:/.test(a.href));
    HTMLAnchorElement.prototype.click = function () {
      if (wants(this)) return void send(this);
      return origClick.call(this);
    };
    w.addEventListener(
      "click",
      (ev) => {
        const a = ev.target && ev.target.closest && ev.target.closest("a");
        if (!wants(a)) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        send(a);
      },
      true,
    );
    w.__rtCatch = { on: false };
  }
  w.__rtCatch.on = on;
}

async function handlePopup(msg) {
  if (msg.type === "status") {
    const saved = await allowedOrigins();
    const allowed = Array.from(new Set(DEFAULT_ORIGINS.concat(saved)));
    const { lastBlocked = null } = await chrome.storage.session.get("lastBlocked").catch(() => ({}));
    const connected = Array.from(pages.values());
    const connectedTabs = new Set(connected.map((p) => p.tabId));
    const all = await chrome.tabs.query({});
    const openPages = all
      .filter((t) => t.url && allowed.includes(originOf(t.url)) && !connectedTabs.has(t.id))
      .map((t) => ({ tabId: t.id, origin: originOf(t.url) }));
    const sites = await Promise.all(Object.keys(AIRT_PROVIDERS).map(siteStatus));
    return {
      id: chrome.runtime.id,
      version: chrome.runtime.getManifest().version,
      connected,
      openPages,
      lastBlocked,
      allowed,
      saved,
      defaults: DEFAULT_ORIGINS,
      home: DEFAULT_ORIGINS[DEFAULT_ORIGINS.length - 1],
      sites,
    };
  }
  if (msg.type === "allowOrigin" && typeof msg.origin === "string") {
    const origin = originOf(msg.origin);
    if (!/^https:\/\//.test(origin)) throw new Error("Only https addresses can be allowed.");
    const saved = await allowedOrigins();
    if (!saved.includes(origin)) await chrome.storage.sync.set({ allowedOrigins: saved.concat([origin]) });
    await chrome.storage.session.remove("lastBlocked").catch(() => {});
    if (typeof msg.tabId === "number") await chrome.tabs.reload(msg.tabId).catch(() => {});
    await updateBadge();
    return { ok: true };
  }
  if (msg.type === "saveOrigins" && Array.isArray(msg.origins)) {
    const list = msg.origins.map(originOf).filter((o) => /^https:\/\//.test(o));
    await chrome.storage.sync.set({ allowedOrigins: list });
    return { ok: true, saved: list };
  }
  if (msg.type === "focusTab" && typeof msg.tabId === "number") {
    const t = await chrome.tabs.update(msg.tabId, { active: true });
    if (t && t.windowId) await chrome.windows.update(t.windowId, { focused: true }).catch(() => {});
    return { ok: true };
  }
  if (msg.type === "reloadTab" && typeof msg.tabId === "number") {
    await chrome.tabs.reload(msg.tabId);
    return { ok: true };
  }
  if (msg.type === "openSite" && AIRT_PROVIDERS[msg.provider]) {
    const id = await ensureTab(msg.provider, { newChat: false });
    await chrome.tabs.update(id, { active: true });
    return { ok: true };
  }
  if (msg.type === "checkSite" && AIRT_PROVIDERS[msg.provider]) {
    // Opens the AI's own page in a background tab if none is open, then looks.
    const id = await ensureTab(msg.provider, { newChat: false });
    await ensureContentScript(id);
    const res = await chrome.tabs.sendMessage(id, { type: "check" });
    return res || { ok: false, error: "The page didn’t answer." };
  }
  if (msg.type === "openRoundtable") {
    const { home } = await handlePopup({ type: "status" });
    await chrome.tabs.create({ url: home });
    return { ok: true };
  }
  return { error: "Unknown request" };
}

chrome.runtime.onInstalled.addListener(() => {
  setBrandIcon();
  updateBadge();
  refreshAiTabs();
});
chrome.runtime.onStartup.addListener(() => {
  setBrandIcon();
  updateBadge();
});
setBrandIcon();
updateBadge();
