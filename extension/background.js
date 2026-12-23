importScripts("providers.js", "stream.js", "project-home.js");

// jobId -> { port, left:Set<provider>, targets:{provider:{tabId,started,chatUrl}} }
// Port may be null (page closed/reconnected, worker restarted): the job is
// kept until a terminal done/error so the answer can still be routed home.
const jobs = new Map();
const pages = new Map(); // port -> { origin, tabId, url, since }

// Terminal = done / error / stopped, mutually exclusive per job+provider.
// Once one lands, late progress or a second terminal for the same target is
// ignored, the queue beat stops, and the queue waiter is released once.
// recentTerminal outlives the job itself (which is deleted when its last
// target finishes) so stragglers arriving after that are still dropped.
const TERMINAL_TYPES = new Set(["done", "error", "stopped"]);
const recentTerminal = new Map(); // "jobId:provider" -> timestamp
const queueBeats = new Map(); // "jobId:provider" -> interval id
const terminalKey = (jobId, provider) => jobId + ":" + provider;
function isTerminal(jobId, provider) {
  const job = jobs.get(jobId);
  if (job && job.terminal && job.terminal.has(provider)) return true;
  return recentTerminal.has(terminalKey(jobId, provider));
}
function markTerminal(jobId, provider) {
  if (!provider || isTerminal(jobId, provider)) return false;
  const job = jobs.get(jobId);
  if (job) {
    job.terminal = job.terminal || new Set();
    job.terminal.add(provider);
  }
  recentTerminal.set(terminalKey(jobId, provider), Date.now());
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [key, at] of recentTerminal) if (at < cutoff) recentTerminal.delete(key);
  const beat = queueBeats.get(terminalKey(jobId, provider));
  if (beat) {
    clearInterval(beat);
    queueBeats.delete(terminalKey(jobId, provider));
  }
  return true;
}

function persistJobs() {
  const out = {};
  for (const [id, job] of jobs) {
    if (!job.left.size) continue;
    out[id] = { left: Array.from(job.left), targets: job.targets || {}, at: Date.now() };
  }
  chrome.storage.session.set({ rtJobs: out }).catch(() => {});
}
async function restoreJobs() {
  try {
    const { rtJobs } = await chrome.storage.session.get("rtJobs");
    if (!rtJobs || typeof rtJobs !== "object") return;
    for (const [id, saved] of Object.entries(rtJobs)) {
      if (!saved || !Array.isArray(saved.left) || !saved.left.length) continue;
      if (Date.now() - (saved.at || 0) > 30 * 60 * 1000) continue;
      if (!jobs.has(id)) jobs.set(id, { port: null, left: new Set(saved.left), targets: saved.targets || {}, terminal: new Set() });
    }
    persistJobs();
  } catch (e) {}
}
function broadcast(msg) {
  for (const port of pages.keys()) send(port, msg);
}
// Deliver to the page that asked; if that port is gone (or the job is unknown
// after a worker restart), tell every open Roundtable page — the page dedupes
// by jobId, so the right one picks it up and the rest ignore it.
function deliver(msg) {
  const job = msg.jobId ? jobs.get(msg.jobId) : null;
  if (job && msg.provider && !msg.projectHome) {
    const t = job.targets && job.targets[msg.provider];
    if (t && t.projectHome) msg = { ...msg, projectHome: t.projectHome };
  }
  if (job && job.port) send(job.port, msg);
  else broadcast(msg);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Your published Roundtable. Change it in the extension's settings if the address changes.
const DEFAULT_ORIGINS = ["https://www.theroundtable.space", "https://theroundtable.space"];

async function allowedOrigins() {
  const { allowedOrigins = DEFAULT_ORIGINS } = await chrome.storage.sync.get("allowedOrigins");
  if (!Array.isArray(allowedOrigins)) return DEFAULT_ORIGINS.slice();
  return allowedOrigins.filter((o) => typeof o === "string").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
}

async function isAllowed(origin) {
  const list = await allowedOrigins();
  // Only your published Roundtable addresses are always allowed, even if the
  // saved list leaves them out. Any other page must be allowed once, by you,
  // or it could drive your signed-in AI accounts.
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

function quickPing(tabId) {
  return Promise.race([
    chrome.tabs.sendMessage(tabId, { type: "ping" }).catch(() => null),
    new Promise((r) => setTimeout(() => r(null), 1500)),
  ]);
}

// Managed AI window (opt-in, off by default): provider tabs live in one
// unfocused window of their own instead of among your own tabs. The window
// id is kept in session storage and validated before every use, since you
// may close the window at any time.
async function getManagedWindow() {
  try {
    const { managedWindow = false } = await chrome.storage.sync.get("managedWindow");
    return !!managedWindow;
  } catch (e) {
    return false;
  }
}
async function setManagedWindow(value) {
  await chrome.storage.sync.set({ managedWindow: !!value });
  return !!value;
}
// Parallel sends to different AIs must not each create their own window.
let managedLock = Promise.resolve();
function withManagedLock(fn) {
  const run = managedLock.then(fn, fn);
  managedLock = run.catch(() => {});
  return run;
}
async function managedWindowId() {
  const { rtManagedWindowId } = await chrome.storage.session.get("rtManagedWindowId").catch(() => ({}));
  if (typeof rtManagedWindowId !== "number") return null;
  const win = await chrome.windows.get(rtManagedWindowId).catch(() => null);
  if (!win || win.type !== "normal") {
    await chrome.storage.session.remove("rtManagedWindowId").catch(() => {});
    return null;
  }
  return rtManagedWindowId;
}
function rememberManagedWindow(id) {
  return chrome.storage.session.set({ rtManagedWindowId: id }).catch(() => {});
}
// Move an existing provider tab into the managed window (creating the window
// around it when there isn't one yet), without ever focusing it.
function placeTabInManagedWindow(tab) {
  return withManagedLock(async () => {
    const wid = await managedWindowId();
    if (wid && tab.windowId === wid) return tab;
    if (wid) {
      await chrome.tabs.move(tab.id, { windowId: wid, index: -1 }).catch(() => {});
    } else {
      const win = await chrome.windows.create({ tabId: tab.id, focused: false }).catch(() => null);
      if (win) await rememberManagedWindow(win.id);
    }
    return (await chrome.tabs.get(tab.id).catch(() => null)) || tab;
  });
}
function createProviderTab(url, managed) {
  if (!managed) return chrome.tabs.create({ url, active: false });
  return withManagedLock(async () => {
    const wid = await managedWindowId();
    if (wid) return chrome.tabs.create({ windowId: wid, url, active: false });
    const win = await chrome.windows.create({ url, focused: false });
    await rememberManagedWindow(win.id);
    if (win.tabs && win.tabs[0]) return win.tabs[0];
    const tabs = await chrome.tabs.query({ windowId: win.id });
    return tabs[0];
  });
}

async function ensureTab(providerId, { newChat, homeUrl, chatUrl, fetch: isFetch }) {
  const p = AIRT_PROVIDERS[providerId];
  const managed = await getManagedWindow();
  const home = homeUrl && sameSite(homeUrl, providerId) ? homeUrl : p.home;
  // A Roundtable project carries on in the same chat on each site when it can.
  const resume = !newChat && chatUrl && sameSite(chatUrl, providerId) ? chatUrl : "";
  const found = await chrome.tabs.query({ url: `https://${p.host}/*` });
  // Prefer a loaded tab that is signed in with a chat box: the first tab may be
  // a login/settings page while a usable chat sits in another tab.
  const awake = found.filter((t) => !t.discarded && t.status !== "unloaded");
  let tab = resume ? awake.find((t) => stripUrl(t.url) === stripUrl(resume)) : null;
  let chosenPing = null;
  if (!tab && awake.length >= 1) {
    const pings = await Promise.all(awake.map((t) => quickPing(t.id)));
    const rank = (r) => (r && r.ok && r.signedIn && r.hasInput ? 3 : r && r.ok && r.signedIn ? 2 : r && r.ok ? 1 : 0);
    let best = -1;
    awake.forEach((t, i) => {
      if (rank(pings[i]) > best) {
        best = rank(pings[i]);
        tab = t;
        chosenPing = pings[i];
      }
    });
  }
  if (!tab) tab = awake[0] || found[0];
  if (tab && managed) tab = await placeTabInManagedWindow(tab);
  if (tab && (tab.discarded || tab.status === "unloaded") && !newChat && !resume) {
    await chrome.tabs.reload(tab.id).catch(() => {});
    await sleep(500);
    await waitForComplete(tab.id);
    await sleep(2000);
    return tab.id;
  }
  let target = "";
  if (!tab) {
    // Fetch-again with no chat address uses an existing tab or nothing:
    // never invent a home tab and read whatever reply happens to be there.
    if (isFetch && !resume) return null;
    target = resume || home;
    tab = await createProviderTab(target, managed);
  } else if (newChat) {
    target = home;
    await chrome.tabs.update(tab.id, { url: home });
  } else if (resume && stripUrl(tab.url) !== stripUrl(resume)) {
    target = resume;
    await chrome.tabs.update(tab.id, { url: resume });
  } else if (!isFetch && chosenPing && chosenPing.ok && chosenPing.signedIn && !chosenPing.hasInput) {
    // Signed in but no chat box here (settings, connectors…): go home.
    target = home;
    await chrome.tabs.update(tab.id, { url: home });
  } else {
    return tab.id;
  }
  await sleep(500);
  await waitForComplete(tab.id);
  // SPAs may not flip tab status while swapping views: wait until the address
  // is the one we asked for, so we never type into the previous conversation.
  for (let i = 0; i < 20; i++) {
    const now = await chrome.tabs.get(tab.id).catch(() => null);
    if (!now || stripUrl(now.url) === stripUrl(target)) break;
    await sleep(250);
  }
  // Wait until the composer is there and the address has settled, so the
  // baseline (what replies already exist) is taken on the right conversation.
  let stableHref = "";
  let stableChecks = 0;
  for (let i = 0; i < 32; i++) {
    const ping = await quickPing(tab.id);
    const href = (ping && ping.href) || "";
    // Fetch only reads, so a settled address is enough; no composer needed.
    if (ping && ping.ok && (ping.hasInput || isFetch) && href && href === stableHref) {
      stableChecks += 1;
      if (stableChecks >= 2) break;
    } else {
      stableHref = href;
      stableChecks = 0;
    }
    await sleep(250);
  }
  return tab.id;
}


// ---------- Provider project home (best effort, never blocks) ----------
// New chats start inside a "Roundtable" project where the AI supports one.
// Cache lives in extension storage; the site also remembers status/URL.
// Any failure -> plain new chat, labelled, answer still sent.
async function getProviderHomes() {
  try {
    const { rtProviderHomes } = await chrome.storage.sync.get("rtProviderHomes");
    return rtProviderHomes && typeof rtProviderHomes === "object" ? rtProviderHomes : {};
  } catch (e) {
    return {};
  }
}
async function setProviderHome(provider, home) {
  try {
    const all = await getProviderHomes();
    all[provider] = { ...home, at: Date.now() };
    await chrome.storage.sync.set({ rtProviderHomes: all });
  } catch (e) {}
}
async function ensureProviderProject(port, jobId, tabId, provider, target) {
  const cfg = (AIRT_PROVIDERS[provider] && AIRT_PROVIDERS[provider].project) || { kind: "none" };
  const want = target.projectHome || {};
  const homes = await getProviderHomes();
  const cached = homes[provider] || {};
  const decision = RTProjectHome.decide({
    enabled: !!want.enabled,
    newChat: true,
    kind: cfg.kind,
    cachedUrl: cached.status === "project" ? cached.url : "",
    homeUrl: target.homeUrl && sameSite(target.homeUrl, provider) ? target.homeUrl : "",
  });
  if (decision.action === "skip") return { tabId, home: null };
  const finish = async (raw, nextTabId) => {
    const home = RTProjectHome.classify(raw);
    if (home.status === "project" && home.url && sameSite(home.url, provider)) await setProviderHome(provider, home);
    noteJobTarget(jobId, provider, { projectHome: home });
    deliver({ type: "progress", jobId, provider, status: "opening", text: "", chatUrl: target.chatUrl || "", projectHome: home });
    return { tabId: nextTabId || tabId, home };
  };
  try {
    if (decision.action === "plain") {
      const plainTab = await ensureTab(provider, { newChat: true, homeUrl: "" });
      return finish({ status: "plain", reason: decision.reason }, plainTab);
    }
    // Open cached/manual project URL first when we have one and aren't there.
    let current = await chrome.tabs.get(tabId).catch(() => null);
    const startUrl = decision.action === "open-cached" ? decision.url : want.url && sameSite(want.url, provider) ? want.url : "";
    if (startUrl && current && stripUrl(current.url) !== stripUrl(startUrl)) {
      await chrome.tabs.update(tabId, { url: startUrl });
      await sleep(500);
      await waitForComplete(tabId, 30000);
      await sleep(1500);
    }
    for (let round = 0; round < 3; round++) {
      if (isTerminal(jobId, provider)) return { tabId, home: null };
      await ensureContentScript(tabId, false).catch(async () => {
        await chrome.scripting.executeScript({ target: { tabId }, files: ["inject.js"] }).catch(() => {});
        await sleep(800);
      });
      const res = await Promise.race([
        chrome.tabs
          .sendMessage(tabId, {
            type: "projectHome",
            brief: String(want.brief || "").slice(0, 900),
            cachedUrl: startUrl || cached.url || "",
            setInstructions: !cached.instructionsSet,
          })
          .catch(() => null),
        new Promise((r) => setTimeout(() => r(null), 20000)),
      ]);
      const data = res && res.data;
      if (data && data.status === "navigate" && sameSite(data.url, provider)) {
        await chrome.tabs.update(tabId, { url: data.url });
        await sleep(500);
        await waitForComplete(tabId, 30000);
        await sleep(1500);
        continue;
      }
      if (data && data.status === "project") {
        // Gemini skill: creation leaves us on the skills page; the chat
        // itself starts on a fresh Gemini chat with /roundtable invoked.
        if (cfg.kind === "skill") {
          const chatTab = await ensureTab(provider, { newChat: true, homeUrl: "" });
          return finish({ ...data, instructionsSet: true }, chatTab);
        }
        return finish({ ...data, instructionsSet: true }, tabId);
      }
      break;
    }
  } catch (e) {
    /* fall through to plain */
  }
  const plainTab = await ensureTab(provider, { newChat: true, homeUrl: "" }).catch(() => tabId);
  return finish({ status: "plain", reason: "project unavailable" }, plainTab);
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
    for (const t of tabs) {
      if (t.autoDiscardable !== false) keepTab(t.id);
      // Tap the answer stream early, so it's already in place when a send
      // lands in this tab (installing is idempotent in the page).
      if (!t.discarded && t.status !== "unloaded") installStreamTee(t.id, id);
    }
  }
}

// Put the fetch/XHR tee into an AI tab's own world, so the site's answer
// stream is posted to the content script as it arrives. Best-effort: any
// failure leaves the DOM reply path exactly as it was.
function installStreamTee(tabId, provider) {
  return chrome.scripting
    .executeScript({ target: { tabId }, world: "MAIN", func: installStreamTeeInPage, args: [provider] })
    .catch(() => {});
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

function tabHasStartedJob(tabId) {
  for (const job of jobs.values())
    for (const provider of job.left) {
      const t = job.targets && job.targets[provider];
      if (t && t.tabId === tabId && t.started) return true;
    }
  return false;
}
async function ensureContentScript(tabId, allowReload = true) {
  const res = await pingTab(tabId);
  if (res) return res;
  // Still no answer: the tab is stuck or was unloaded. Reload it once and try again,
  // so a dropped tab doesn't show up as a disconnected AI. Never reload a tab
  // that is mid-answer for us — that would destroy the run we are fetching.
  if (!allowReload || tabHasStartedJob(tabId)) throw new Error("Couldn’t connect to the tab yet.");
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
  if (!Array.isArray(list)) return { files: [], dropped: 0 };
  const out = [];
  let total = 0;
  let dropped = Math.max(0, list.length - MAX_FILES);
  for (const f of list.slice(0, MAX_FILES)) {
    if (!f || typeof f.data !== "string" || !f.data.startsWith("data:") || f.data.length > MAX_FILE_CHARS) {
      dropped += 1;
      continue;
    }
    total += f.data.length;
    if (total > MAX_TOTAL_CHARS) {
      dropped += 1;
      continue;
    }
    out.push({
      name: String(f.name || "file").slice(0, 200),
      type: String(f.type || "").slice(0, 100),
      data: f.data,
    });
  }
  return { files: out, dropped };
}

// One run per AI at a time. A second send to the same AI waits its turn
// instead of navigating the tab away from the answer still being written.
const providerQueues = new Map();
function queueRun(port, jobId, prompt, target, files, dropped) {
  const provider = target && target.provider;
  if (!AIRT_PROVIDERS[provider]) {
    if (provider && markTerminal(jobId, provider)) send(port, { type: "error", jobId, provider, error: "Unknown AI." });
    finishJobTarget(jobId, provider);
    return;
  }
  noteJobTarget(jobId, provider, { queued: true, started: false, chatUrl: target.chatUrl || "", prompt, mode: target.mode || "chat", bestText: "", projectHomePlanned: !!(target.projectHome && target.projectHome.enabled) });
  const prev = providerQueues.get(provider) || Promise.resolve();
  // While waiting its turn, keep the card's watchdog fed: it is queued, not
  // lost. The beat stops for good once the target reaches a terminal state
  // (markTerminal clears it; the check here is the backstop).
  const beat = setInterval(() => {
    if (isTerminal(jobId, provider)) {
      clearInterval(beat);
      queueBeats.delete(terminalKey(jobId, provider));
      return;
    }
    send(port, { type: "progress", jobId, provider, beat: true, chatUrl: target.chatUrl || "" });
  }, 20000);
  queueBeats.set(terminalKey(jobId, provider), beat);
  const next = prev
    .then(() => {
      clearInterval(beat);
      queueBeats.delete(terminalKey(jobId, provider));
      return runTarget(port, jobId, prompt, target, files, dropped);
    })
    .catch(() => {
      clearInterval(beat);
      queueBeats.delete(terminalKey(jobId, provider));
    });
  providerQueues.set(provider, next);
}

function finishJobTarget(jobId, provider) {
  const beat = queueBeats.get(terminalKey(jobId, provider));
  if (beat) {
    clearInterval(beat);
    queueBeats.delete(terminalKey(jobId, provider));
  }
  const job = jobs.get(jobId);
  if (!job) return;
  job.left.delete(provider);
  if (!job.left.size) jobs.delete(jobId);
  persistJobs();
}
function noteJobTarget(jobId, provider, patch) {
  const job = jobs.get(jobId);
  if (!job) return;
  job.targets = job.targets || {};
  job.targets[provider] = { ...(job.targets[provider] || {}), ...patch };
  persistJobs();
}
// Citations on the way to the page: https only, deduped, capped — the
// content script already cleans them; this is the backstop, and it folds
// in any sources stored from progress if the terminal carried none.
function cleanTerminalCitations(msg) {
  const job = jobs.get(msg.jobId);
  const stored = (job && job.targets && job.targets[msg.provider] && job.targets[msg.provider].citations) || [];
  if (typeof RTStream === "undefined" || !RTStream.mergeCitations) return Array.isArray(msg.citations) ? msg.citations : stored;
  return RTStream.mergeCitations(stored, Array.isArray(msg.citations) ? msg.citations : [], { provider: msg.provider });
}
// The one way a target ends: first terminal wins, later ones are dropped,
// the queue waiter is released exactly once, and the job forgets the target.
function deliverTerminal(msg) {
  if (!markTerminal(msg.jobId, msg.provider)) return false;
  // Backstop: protocol junk never reaches the card as answer text; media
  // and citations on the same message still land.
  if (typeof msg.text === "string" && typeof RTStream !== "undefined" && RTStream.isProtocolJunk && RTStream.isProtocolJunk(msg.text))
    msg = { ...msg, text: "" };
  const citations = cleanTerminalCitations(msg);
  if (citations.length || Array.isArray(msg.citations)) msg = { ...msg, citations };
  deliver(msg);
  releaseJobWaiter(msg.jobId, msg.provider);
  finishJobTarget(msg.jobId, msg.provider);
  return true;
}
// Tab closed or reloaded mid-run: the content script is gone, so report now
// instead of leaving the card waiting for an answer that can't arrive.
function failJobTarget(jobId, provider, error) {
  const job = jobs.get(jobId);
  if (!job || !job.left.has(provider) || isTerminal(jobId, provider)) return;
  deliverTerminal({ type: "error", jobId, provider, error, chatUrl: (job.targets && job.targets[provider] && job.targets[provider].chatUrl) || "" });
}

// Tab reloaded/navigated mid-answer recovery. Gemini (and others) navigate
// to the new chat's address while answering, which fires tabs.onUpdated
// "loading" exactly like a reload; Dia may also genuinely reload a
// background tab. Either way: don't terminal-error. Wait for the page,
// re-inject helper + stream tee, and ask the content script to re-read the
// chat and resume polling. Only give up after repeated failed attempts,
// keeping any partial streamed text.
const recovering = new Map(); // "jobId:provider" -> { attempts, timer }
function recoverJobTarget(jobId, provider, tabId) {
  const key = terminalKey(jobId, provider);
  const state = recovering.get(key) || { attempts: 0, timer: null, running: false };
  recovering.set(key, state);
  if (state.running) return;
  state.running = true;
  (async () => {
    try {
      while (!isTerminal(jobId, provider)) {
        const job = jobs.get(jobId);
        if (!job || !job.left.has(provider)) return;
        const t = (job.targets && job.targets[provider]) || {};
        state.attempts += 1;
        if (state.attempts > 4) {
          const name = AIRT_PROVIDERS[provider].name;
          if (t.bestText) {
            deliverTerminal({ type: "done", jobId, provider, text: t.bestText, media: [], chatUrl: t.chatUrl || "", warning: "The " + name + " tab reloaded while answering, so this may be incomplete. Open the chat there to check." });
          } else {
            failJobTarget(jobId, provider, "The " + name + " tab reloaded while it was answering, and Roundtable couldn’t fetch the reply after retrying. Open the chat there to see it.");
          }
          return;
        }
        deliver({ type: "progress", jobId, provider, status: t.bestText ? "writing" : "sent", text: t.bestText || "", chatUrl: t.chatUrl || "" });
        await waitForComplete(tabId, 60000);
        await sleep(1500);
        if (isTerminal(jobId, provider)) return;
        const tab = await chrome.tabs.get(tabId).catch(() => null);
        if (!tab) return; // onRemoved reports the close
        if (tab.status === "loading") continue;
        try {
          await ensureContentScript(tabId, false);
        } catch (e) {
          await chrome.scripting.executeScript({ target: { tabId }, files: ["inject.js"] }).catch(() => {});
          await sleep(1000);
        }
        await installStreamTee(tabId, provider);
        if (isTerminal(jobId, provider)) return;
        const ack = await chrome.tabs
          .sendMessage(tabId, { type: "recover", jobId, provider, prompt: t.prompt || "", mode: t.mode || "chat", partialText: t.bestText || "", partialCitations: t.citations || [], fetch: !!t.fetching })
          .catch(() => null);
        if (ack && ack.ok) return; // content script owns it now; terminal guard ends us
        await sleep(2000);
      }
    } finally {
      state.running = false;
      if (isTerminal(jobId, provider)) recovering.delete(key);
    }
  })();
}

// Site pressed stop. Queued/still-opening targets are cancelled before
// anything is typed; started ones get the stop forwarded to their tab,
// whose content script presses the site's stop button and reports the
// partial reply as "stopped". Unknown or finished targets are ignored.
function handleStop(msg) {
  const job = jobs.get(msg.jobId);
  if (!job) return;
  const providers = msg.provider ? [msg.provider] : Array.from(job.left);
  for (const provider of providers) {
    if (!job.left.has(provider) || isTerminal(msg.jobId, provider)) continue;
    const t = (job.targets && job.targets[provider]) || {};
    if (t.started && t.tabId) {
      chrome.tabs.sendMessage(t.tabId, { type: "stop", jobId: msg.jobId, provider }).catch(() => {
        // The tab can't be reached; you asked to stop, so "stopped" is the
        // outcome, and the terminal guard drops any late done from it.
        const name = (AIRT_PROVIDERS[provider] && AIRT_PROVIDERS[provider].name) || provider;
        deliverTerminal({
          type: "stopped",
          jobId: msg.jobId,
          provider,
          text: "",
          media: [],
          chatUrl: t.chatUrl || "",
          warning: "Roundtable couldn’t reach the " + name + " tab to stop it, so it may still finish there.",
        });
      });
    } else {
      deliverTerminal({ type: "stopped", jobId: msg.jobId, provider, text: "", media: [], chatUrl: t.chatUrl || "", warning: undefined });
    }
  }
}

// Fetch-again: the site asks for one provider's reply to be re-read from
// its chat (it finished there but never landed, or landed incomplete).
// Open/reuse the provider tab at chatUrl, ensure helper + stream tee, and
// ask the content script to re-read the latest reply matching the prompt.
// The prompt is never typed or sent again. Terminal done/error/stopped
// come back under the same jobId, which may be the original job's id —
// the terminal guard is cleared for it, or the fetched reply would be
// dropped as a late duplicate of the first attempt.
function handleFetch(port, msg) {
  const jobId = msg.jobId;
  const provider = msg.provider;
  const p = AIRT_PROVIDERS[provider];
  const chatUrl = typeof msg.chatUrl === "string" ? msg.chatUrl.trim() : "";
  const prompt = typeof msg.prompt === "string" ? msg.prompt : "";
  const register = () => {
    jobs.set(jobId, {
      port,
      left: new Set([provider]),
      targets: { [provider]: { chatUrl, prompt, mode: "chat", fetching: true, started: false, bestText: "", citations: [] } },
      terminal: new Set(),
    });
    recentTerminal.delete(terminalKey(jobId, provider));
    persistJobs();
  };
  const fail = (error) => {
    register();
    deliverTerminal({ type: "error", jobId, provider, error, chatUrl });
  };
  if (!p) {
    if (provider) fail("Unknown AI.");
    return;
  }
  // Already in flight for this card (the original run, or a fetch): it
  // owns the job and will report the terminal state.
  const existing = jobs.get(jobId);
  if (existing && existing.left.has(provider)) {
    const t = (existing.targets && existing.targets[provider]) || {};
    if (t.started || t.fetching || t.queued) return;
  }
  if (chatUrl && !sameSite(chatUrl, provider)) {
    fail("That chat address isn’t on " + p.name + ", so Roundtable didn’t fetch anything. Open the chat on " + p.host + " and fetch again.");
    return;
  }
  // One run per AI tab: fetching through a tab that is answering another
  // message would navigate it away from that answer.
  for (const [otherId, job] of jobs) {
    if (otherId !== jobId && job.left.has(provider)) {
      fail(p.name + " is still answering another message, so Roundtable can’t fetch this reply yet. Wait for it to finish, then fetch again.");
      return;
    }
  }
  register();
  const prev = providerQueues.get(provider) || Promise.resolve();
  const next = prev.then(() => fetchTarget(port, jobId, provider, chatUrl, prompt)).catch(() => {});
  providerQueues.set(provider, next);
}

async function fetchTarget(port, jobId, provider, chatUrl, prompt) {
  const p = AIRT_PROVIDERS[provider];
  if (isTerminal(jobId, provider)) return;
  try {
    send(port, { type: "progress", jobId, provider, beat: true, chatUrl });
    const tabId = await ensureTab(provider, { newChat: false, chatUrl: chatUrl || undefined, fetch: true });
    if (isTerminal(jobId, provider)) return;
    if (!tabId)
      throw new Error("No " + p.name + " tab is open, so Roundtable couldn’t fetch the reply. Open the chat on " + p.host + ", then fetch again.");
    keepTab(tabId);
    noteJobTarget(jobId, provider, { tabId, started: false, chatUrl, prompt, fetching: true });
    const ping = await ensureContentScript(tabId);
    if (isTerminal(jobId, provider)) return;
    if (ping && ping.signedIn === false)
      throw new Error("You’re signed out of " + p.name + ". Sign in on " + p.host + " in this browser, then fetch again.");
    await installStreamTee(tabId, provider);
    if (isTerminal(jobId, provider)) return;
    noteJobTarget(jobId, provider, { tabId, started: true, startedAt: Date.now(), prompt, mode: "chat", fetching: true });
    const ack = await chrome.tabs
      .sendMessage(tabId, { type: "fetch", jobId, provider, prompt, chatUrl })
      .catch(() => null);
    if (ack && ack.busy && ack.busyJobId !== jobId)
      throw new Error(ack.error || p.name + " is still answering another message in this tab, so Roundtable can’t fetch this reply yet. Wait for it to finish, then fetch again.");
    if (!ack || (!ack.ok && !(ack.busy && ack.busyJobId === jobId)))
      throw new Error("Roundtable couldn’t reach the " + p.name + " tab to fetch the reply. Reload it and fetch again.");
    // The reply itself arrives via onMessage, exactly like a run.
    await waitJobDone(jobId, provider);
  } catch (e) {
    if (isTerminal(jobId, provider)) return;
    deliverTerminal({ type: "error", jobId, provider, error: e.message || String(e), chatUrl });
  }
}

async function runTarget(port, jobId, prompt, target, files, dropped) {
  const { provider } = target || {};
  if (!AIRT_PROVIDERS[provider]) {
    finishJobTarget(jobId, provider);
    return;
  }
  // Stopped while queued: the "stopped" already went to the page; just
  // release the queue slot without touching the tab.
  if (isTerminal(jobId, provider)) return;
  noteJobTarget(jobId, provider, { queued: false });
  const mode = MODES.includes(target.mode) ? target.mode : "chat";
  const cap = (AIRT_PROVIDERS[provider].capabilities || {})[mode];
  if (cap === "no") {
    const word = { image: "images", video: "video", gif: "GIFs", build: "Canvas/build" }[mode] || mode;
    deliverTerminal({ type: "error", jobId, provider, error: AIRT_PROVIDERS[provider].name + " can’t make " + word + ", so nothing was sent there. Pick an AI that can, or switch mode.", chatUrl: target.chatUrl || "" });
    return;
  }
  try {
    send(port, {
      type: "progress",
      jobId,
      provider,
      status: "opening",
      text: "",
      warning: dropped ? dropped + " file" + (dropped > 1 ? "s were" : " was") + " too large to send and left out." : undefined,
      chatUrl: target.chatUrl || "",
    });
    // A new chat for files and generation modes, so tool and attachment state starts clean.
    const effectiveNewChat = target.newChat || mode !== "chat" || files.length > 0;
    let tabId = await ensureTab(provider, { ...target, newChat: effectiveNewChat });
    if (isTerminal(jobId, provider)) return;
    // Provider project home for new chats only; continuing chats untouched.
    // Best effort: failure lands in a plain chat, labelled, never blocked.
    let projectInvoke = "";
    if (effectiveNewChat && target.projectHome && target.projectHome.enabled) {
      const placed = await ensureProviderProject(port, jobId, tabId, provider, target);
      tabId = placed.tabId;
      if (placed.home && placed.home.status === "project") projectInvoke = placed.home.invoke || "";
      if (isTerminal(jobId, provider)) return;
    }
    keepTab(tabId);
    noteJobTarget(jobId, provider, { tabId, started: false, chatUrl: target.chatUrl || "" });
    const ping = await ensureContentScript(tabId);
    if (isTerminal(jobId, provider)) return;
    // Pre-send health: fail here, before anything is typed, with the exact
    // reason — not minutes later inside the run. The content script's own
    // signed-out check stays as the backstop.
    const p = AIRT_PROVIDERS[provider];
    const alive = await chrome.tabs.get(tabId).catch(() => null);
    if (!alive) throw new Error("The " + p.name + " tab closed before Roundtable could send. Open " + p.host + " in this browser and send again.");
    let health = ping;
    if (health && health.signedIn === false)
      throw new Error("You’re signed out of " + p.name + ". Sign in on " + p.host + " in this browser, then send again.");
    if (!health || !health.hasInput) {
      // The composer may still be rendering; give it a few seconds.
      for (let i = 0; i < 16 && (!health || !health.hasInput); i++) {
        if (isTerminal(jobId, provider)) return;
        await sleep(500);
        health = (await quickPing(tabId)) || health;
        if (health && health.signedIn === false)
          throw new Error("You’re signed out of " + p.name + ". Sign in on " + p.host + " in this browser, then send again.");
      }
      if (!health || !health.hasInput)
        throw new Error("Couldn’t find the message box on " + p.name + ". Open " + p.host + " in this browser, sign in and start a chat there, then send again.");
    }
    if (isTerminal(jobId, provider)) return;
    // Tap the answer stream before sending, so no early chunk is missed.
    await installStreamTee(tabId, provider);
    if (isTerminal(jobId, provider)) return;
    // Mark started before handing the run over, so a stop pressed in the
    // same instant is forwarded to the tab instead of cancelling a run
    // that is already on its way (tab messages arrive in order).
    noteJobTarget(jobId, provider, { tabId, started: true, startedAt: Date.now(), prompt, mode });
    await chrome.tabs.sendMessage(tabId, { type: "run", jobId, prompt, model: target.model || "Auto", mode, files, projectInvoke });
    // The answer itself arrives later via onMessage; the queue slot is held
    // until then by queueRun's caller chain below.
    await waitJobDone(jobId, provider);
  } catch (e) {
    if (isTerminal(jobId, provider)) return;
    deliverTerminal({ type: "error", jobId, provider, error: e.message || String(e), chatUrl: target.chatUrl || "" });
  }
}

// Resolves when this target reports done/error (see onMessage), or after a
// generous cap so a lost answer can't block the AI forever.
const jobWaiters = new Map();
function waitJobDone(jobId, provider) {
  if (isTerminal(jobId, provider)) return Promise.resolve();
  return new Promise((resolve) => {
    const key = jobId + ":" + provider;
    const timer = setTimeout(() => {
      jobWaiters.delete(key);
      resolve();
    }, 25 * 60 * 1000);
    jobWaiters.set(key, () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
function releaseJobWaiter(jobId, provider) {
  const key = jobId + ":" + provider;
  const done = jobWaiters.get(key);
  if (done) {
    jobWaiters.delete(key);
    done();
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
    if (cfg.notReadable) {
      reply({ ok: true, data: { items: [], notReadable: true, signedIn: null, scopeFound: false, finalUrl: p.home, manage: cfg.manage || p.home, note: p.name + " doesn’t list connectors on its website, so Roundtable can’t read them here. Check connectors in the " + p.name + " app." } });
      return;
    }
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
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  let res;
  try {
    res = await fetch(url, { credentials: "include", signal: ctl.signal });
  } catch (e) {
    return { error: "Timed out copying the file." };
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) return { error: "HTTP " + res.status };
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > 40 * 1024 * 1024) return { error: "Too large." };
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
      send(port, { type: "hello", version: chrome.runtime.getManifest().version, features: ["files", "modes", "history", "connectors", "resume", "sites", "beat", "check", "ping", "stream", "stop", "health", "managedWindow", "fetch", "citations", "providerProjects"] });
      holdAiTabs();
    } else if (msg.type === "run" && msg.jobId && typeof msg.prompt === "string") {
      const targets = Array.isArray(msg.targets) ? msg.targets : [];
      jobs.set(msg.jobId, { port, left: new Set(targets.map((t) => t && t.provider).filter(Boolean)), targets: {}, terminal: new Set() });
      for (const t of targets) if (t && t.provider) recentTerminal.delete(terminalKey(msg.jobId, t.provider));
      persistJobs();
      const { files, dropped } = cleanFiles(msg.files);
      for (const target of targets) queueRun(port, msg.jobId, msg.prompt, target, files, dropped);
    } else if (msg.type === "stop" && msg.jobId) {
      handleStop(msg);
    } else if (msg.type === "fetch" && msg.jobId && msg.provider) {
      handleFetch(port, msg);
    } else if (msg.type === "managedWindow" && msg.reqId) {
      (async () => {
        try {
          const enabled = typeof msg.value === "boolean" ? await setManagedWindow(msg.value) : await getManagedWindow();
          send(port, { type: "reply", reqId: msg.reqId, ok: true, data: { enabled } });
        } catch (e) {
          send(port, { type: "reply", reqId: msg.reqId, ok: false, error: e.message || String(e) });
        }
      })();
    } else if (msg.type === "listConnectors" && msg.reqId) {
      answerConnectors(port, msg);
    } else if ((msg.type === "listChats" || msg.type === "readChat") && msg.reqId) {
      answerHistory(port, msg);
    } else if (msg.type === "openSite" && AIRT_PROVIDERS[msg.provider]) {
      ensureTab(msg.provider, { newChat: false })
        .then((id) => chrome.tabs.update(id, { active: true }))
        .catch(() => {});
    } else if (msg.type === "sites" && msg.reqId) {
      // Which AIs are signed in, for greying out the ones that aren't.
      Promise.all(Object.keys(AIRT_PROVIDERS).map(siteStatus)).then(
        (sites) => send(port, { type: "reply", reqId: msg.reqId, ok: true, data: sites.map((s) => ({ id: s.id, state: s.state })) }),
        (e) => send(port, { type: "reply", reqId: msg.reqId, ok: false, error: e.message || String(e) }),
      );
    }
  });
  port.onDisconnect.addListener(() => {
    // Keep the jobs: the answer may still arrive and must be routed to the
    // reconnected page (broadcast) instead of being dropped with this port.
    for (const job of jobs.values()) if (job.port === port) job.port = null;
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
  if (!msg.jobId) return;
  // After a terminal done/error/stopped, everything else from that target —
  // late progress, a second terminal — is dropped.
  if (msg.provider && isTerminal(msg.jobId, msg.provider)) return;
  if (TERMINAL_TYPES.has(msg.type)) {
    // Terminal messages with no matching job (worker restarted, page
    // reconnected) go to every open Roundtable page via deliver(); the
    // page dedupes by jobId.
    deliverTerminal(msg);
    return;
  }
  if (typeof msg.text === "string" && msg.text && typeof RTStream !== "undefined" && RTStream.isProtocolJunk && RTStream.isProtocolJunk(msg.text))
    msg = { ...msg, text: "" };
  deliver(msg);
  if (msg.provider && msg.projectHome) noteJobTarget(msg.jobId, msg.provider, { projectHome: RTProjectHome.classify(msg.projectHome) });
  if (msg.provider) {
    const job = jobs.get(msg.jobId);
    const cur = (job && job.targets && job.targets[msg.provider]) || {};
    const patch = {};
    if (msg.chatUrl) patch.chatUrl = msg.chatUrl;
    // Keep the best text seen so far: if the tab reloads, recovery (and any
    // final partial) starts from this, never from empty. Formatting
    // counts, not just length, so a flattened read can't displace markdown.
    if (typeof msg.text === "string" && msg.text) {
      const best =
        typeof RTStream !== "undefined" && RTStream.betterText
          ? RTStream.betterText(cur.bestText || "", msg.text)
          : msg.text.length > (cur.bestText || "").length
            ? msg.text
            : cur.bestText || "";
      if (best !== (cur.bestText || "")) patch.bestText = best;
    }
    if (Array.isArray(msg.citations) && msg.citations.length && typeof RTStream !== "undefined" && RTStream.mergeCitations)
      patch.citations = RTStream.mergeCitations(cur.citations || [], msg.citations, { provider: msg.provider });
    if (Object.keys(patch).length) noteJobTarget(msg.jobId, msg.provider, patch);
  }
});

// ---------- Status for the popup and the toolbar badge ----------

let keepAlive = null;

const BRAND = { on: "#6E55F5", off: "#3A3558", blocked: "#FFB547", text: "#FFFFFF", textOff: "#F4F2FF", textBlocked: "#0C0B14" };

async function updateBadge() {
  const { lastBlocked } = await chrome.storage.session.get("lastBlocked").catch(() => ({}));
  const connected = pages.size > 0;
  let text = "", color = BRAND.off, textColor = BRAND.textOff, title = "Roundtable: not connected";
  // Amber needs-you outranks ON: a blocked page needs a decision even while
  // another Roundtable page is happily connected.
  if (lastBlocked) {
    text = "!"; color = BRAND.blocked; textColor = BRAND.textBlocked;
    title = connected ? "Connected — another page was blocked" : "Roundtable: your page was blocked. Click to allow it.";
  } else if (connected) {
    text = "ON"; color = BRAND.on; textColor = BRAND.text;
    title = "Roundtable: connected";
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
  const ask = async (t) => {
    keepTab(t.id);
    let res = await quickPing(t.id);
    if (!res) {
      // No helper script answering (the tab was open before an update): put it in and ask again.
      await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["inject.js"] }).catch(() => {});
      res = await quickPing(t.id);
    }
    return { tab: t, res };
  };
  const answers = await Promise.all(awake.map(ask));
  const rank = (a) => (a.res && a.res.ok && a.res.signedIn && a.res.hasInput ? 3 : a.res && a.res.ok && a.res.signedIn ? 2 : a.res && a.res.ok ? 1 : 0);
  answers.sort((a, b) => rank(b) - rank(a));
  const best = answers[0];
  if (best && best.res && best.res.ok) {
    const state = !best.res.signedIn ? "signin" : best.res.hasInput ? "ready" : "unknown";
    return { id, name: p.name, home: p.home, tabId: best.tab.id, state };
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
        if (Number(res.headers.get("content-length") || 0) > 40 * 1024 * 1024) throw new Error("too large");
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
    const wants = (a) =>
      w.__rtCatch.on &&
      a &&
      a.href &&
      (a.hasAttribute("download") || /^blob:/.test(a.href) || /\.(pdf|zip|docx?|xlsx?|pptx?|csv|mp4|mov|webm|gif|png|jpe?g|webp)(\?|$)/i.test(a.href));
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
    w.__rtCatch = { on: false, timer: null };
  }
  w.__rtCatch.on = on;
  // Never stay armed: if the collector died mid-way, downloads in this tab
  // must go back to behaving normally on their own.
  clearTimeout(w.__rtCatch.timer);
  if (on) w.__rtCatch.timer = setTimeout(() => (w.__rtCatch.on = false), 30000);
}

// Runs inside the AI's page (its own world), wrapping fetch and XHR so the
// site's answer stream is teed to the Roundtable helper in the same tab as
// it arrives: window.postMessage({__rtStream, kind, id, url, text}).
// Self-contained (executeScript serialises it), idempotent, and careful
// never to disturb the page: the original response is returned untouched
// and every step is guarded. URL hints mirror stream.js — keep in step.
function installStreamTeeInPage(provider) {
  const w = window;
  if (w.__rtStreamTee) {
    w.__rtStreamTee.provider = provider;
    return;
  }
  const hints = {
    chatgpt: (url, method) =>
      method === "POST" &&
      /\/backend-api\/(f\/)?conversation(\/|\?|$)/.test(url) &&
      !/(gen_title|prepare|init|autosave)/.test(url),
    claude: (url, method) =>
      method === "POST" && /chat_conversations\/[^/?]+\/completion(\?|$)/.test(url),
    gemini: (url, method) =>
      method === "POST" && /(StreamGenerate|batchexecute)/.test(url),
    muse: (url, method) =>
      method === "POST" &&
      /(generate|chat|completion|message|stream)/i.test(url) &&
      !/(auth|login|logout|settings|upload|feedback|telemetry|analytics|\/log\b|presence|typing)/i.test(url),
  };
  const state = { provider, seq: 0 };
  w.__rtStreamTee = state;
  const matches = (url, method) => {
    try {
      const hint = hints[state.provider];
      return !!hint && hint(String(url || ""), String(method || "GET").toUpperCase());
    } catch (e) {
      return false;
    }
  };
  const post = (kind, id, url, text) => {
    try {
      w.postMessage({ __rtStream: true, kind, id, url, text: text || "" }, location.origin);
    } catch (e) {}
  };
  // One batched sink per stream: chunks are coalesced for ~100ms (or flushed
  // at 64KB), each post capped at 256KB, the whole stream capped at 8MB.
  const makeSink = (id, url) => {
    let buf = "";
    let timer = null;
    let total = 0;
    let ended = false;
    const flush = () => {
      timer = null;
      if (!buf) return;
      const text = buf;
      buf = "";
      for (let i = 0; i < text.length; i += 262144) post("chunk", id, url, text.slice(i, i + 262144));
    };
    return {
      push(text) {
        if (ended || !text) return false;
        total += text.length;
        if (total > 8 * 1024 * 1024) {
          buf = "";
          return false;
        }
        buf += text;
        if (buf.length >= 65536) {
          if (timer) clearTimeout(timer);
          flush();
        } else if (!timer) {
          timer = setTimeout(flush, 100);
        }
        return true;
      },
      end(kind) {
        if (ended) return;
        ended = true;
        if (timer) clearTimeout(timer);
        flush();
        post(kind, id, url, "");
      },
    };
  };

  try {
    const origFetch = w.fetch;
    if (typeof origFetch === "function") {
      w.fetch = function (input, init) {
        let url = "";
        let method = "GET";
        try {
          url = typeof input === "string" ? input : (input && input.url) || String(input || "");
          method = (init && init.method) || (input && input.method) || "GET";
        } catch (e) {}
        const result = origFetch.apply(this, arguments);
        if (matches(url, method)) {
          const id = "s" + ++state.seq;
          post("start", id, url, "");
          const sink = makeSink(id, url);
          Promise.resolve(result).then(
            (res) => {
              try {
                if (!res || !res.body || !res.clone) {
                  sink.end("end");
                  return;
                }
                const reader = res.clone().body.getReader();
                const decoder = new TextDecoder();
                const pump = () =>
                  reader.read().then(
                    ({ done, value }) => {
                      if (done) {
                        sink.push(decoder.decode());
                        sink.end("end");
                        return;
                      }
                      if (!sink.push(decoder.decode(value, { stream: true }))) {
                        reader.cancel().catch(() => {});
                        sink.end("end");
                        return;
                      }
                      return pump();
                    },
                    () => sink.end("error")
                  );
                pump();
              } catch (e) {
                sink.end("end");
              }
            },
            () => sink.end("error")
          );
        }
        return result;
      };
    }
  } catch (e) {}

  try {
    const XHR = w.XMLHttpRequest;
    if (XHR && XHR.prototype) {
      const origOpen = XHR.prototype.open;
      const origSend = XHR.prototype.send;
      XHR.prototype.open = function (method, url) {
        try {
          this.__rtMethod = method;
          this.__rtUrl = url;
        } catch (e) {}
        return origOpen.apply(this, arguments);
      };
      XHR.prototype.send = function () {
        try {
          if (matches(this.__rtUrl, this.__rtMethod)) {
            const id = "s" + ++state.seq;
            const url = String(this.__rtUrl || "");
            post("start", id, url, "");
            const sink = makeSink(id, url);
            let seen = 0;
            const read = () => {
              try {
                if (this.responseType && this.responseType !== "text") return;
                const text = this.responseText || "";
                if (text.length > seen) {
                  sink.push(text.slice(seen));
                  seen = text.length;
                }
              } catch (e) {}
            };
            this.addEventListener("progress", read);
            this.addEventListener("readystatechange", read);
            this.addEventListener("loadend", () => {
              read();
              sink.end("end");
            });
            this.addEventListener("error", () => sink.end("error"));
            this.addEventListener("abort", () => sink.end("error"));
          }
        } catch (e) {}
        return origSend.apply(this, arguments);
      };
    }
  } catch (e) {}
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
    const managedWindow = await getManagedWindow();
    return {
      id: chrome.runtime.id,
      version: chrome.runtime.getManifest().version,
      managedWindow,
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
  if (msg.type === "dismissBlocked") {
    await chrome.storage.session.remove("lastBlocked").catch(() => {});
    await updateBadge();
    return { ok: true };
  }
  if (msg.type === "saveOrigins" && Array.isArray(msg.origins)) {
    const list = msg.origins.map(originOf).filter((o) => /^https:\/\//.test(o));
    await chrome.storage.sync.set({ allowedOrigins: list });
    return { ok: true, saved: list, dropped: msg.origins.length - list.length };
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
    const p = AIRT_PROVIDERS[msg.provider];
    const before = await chrome.tabs.query({ url: `https://${p.host}/*` });
    const id = await ensureTab(msg.provider, { newChat: false });
    try {
      await ensureContentScript(id);
      const res = await chrome.tabs.sendMessage(id, { type: "check" });
      return res || { ok: false, error: "The page didn’t answer." };
    } finally {
      if (!before.some((t) => t.id === id)) chrome.tabs.remove(id).catch(() => {});
    }
  }
  if (msg.type === "setManagedWindow") {
    const managedWindow = await setManagedWindow(!!msg.value);
    return { ok: true, managedWindow };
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
chrome.tabs.onRemoved.addListener((tabId) => {
  for (const [jobId, job] of Array.from(jobs)) {
    for (const provider of Array.from(job.left)) {
      const t = job.targets && job.targets[provider];
      if (t && t.tabId === tabId) failJobTarget(jobId, provider, "The " + AIRT_PROVIDERS[provider].name + " tab was closed while it was answering, so Roundtable couldn’t fetch the reply. Reopen the chat there to see it.");
    }
  }
});
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status !== "loading") return;
  for (const [jobId, job] of Array.from(jobs)) {
    for (const provider of Array.from(job.left)) {
      const t = job.targets && job.targets[provider];
      // Navigation we asked for happens before "started". After that, a
      // "loading" is the site navigating to the new chat address (Gemini)
      // or a genuine reload — recover by re-reading the chat, never by
      // terminal-erroring while the answer may still be there.
      if (t && t.tabId === tabId && t.started && !isTerminal(jobId, provider)) recoverJobTarget(jobId, provider, tabId);
    }
  }
});
restoreJobs();
setBrandIcon();
updateBadge();
