importScripts("providers.js");

// jobId -> port of the Roundtable page that started it
const jobs = new Map();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Your published Roundtable. Change it in the extension's settings if the address changes.
const DEFAULT_ORIGINS = ["https://theroundtable.space", "https://www.theroundtable.space", "https://theroundtable.framer.ai"];

async function allowedOrigins() {
  const { allowedOrigins = DEFAULT_ORIGINS } = await chrome.storage.sync.get("allowedOrigins");
  return allowedOrigins.map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
}

async function isAllowed(origin) {
  const list = await allowedOrigins();
  // Framer's editor preview is always allowed so you can test while designing.
  if (/^https:\/\/([a-z0-9-]+\.)*framercanvas\.com$/.test(origin) || origin === "https://framer.com") return true;
  if (!list.length) return true; // not locked to one site yet (see the extension's settings)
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

async function ensureTab(providerId, { newChat, homeUrl }) {
  const p = AIRT_PROVIDERS[providerId];
  const home = homeUrl && homeUrl.startsWith("https://" + p.host) ? homeUrl : p.home;
  const [existing] = await chrome.tabs.query({ url: `https://${p.host}/*` });
  let tab = existing;
  if (!tab) {
    tab = await chrome.tabs.create({ url: home, active: false });
  } else if (newChat) {
    await chrome.tabs.update(tab.id, { url: home });
  } else {
    return tab.id;
  }
  await sleep(500);
  await waitForComplete(tab.id);
  await sleep(2000); // let the app finish loading
  return tab.id;
}

async function ensureContentScript(tabId) {
  for (let i = 0; i < 10; i++) {
    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: "ping" });
      if (res && res.ok) return res;
    } catch (e) {
      if (i === 1) {
        // Tab was open before the extension was installed: inject now.
        await chrome.scripting
          .executeScript({ target: { tabId }, files: ["providers.js", "content.js"] })
          .catch(() => {});
      }
    }
    await sleep(700);
  }
  throw new Error("Couldn’t connect to the tab. Reload it and try again.");
}

function send(port, msg) {
  try {
    port.postMessage(msg);
  } catch (e) {
    /* page closed */
  }
}

async function runTarget(port, jobId, prompt, target) {
  const { provider } = target;
  if (!AIRT_PROVIDERS[provider]) return;
  try {
    send(port, { type: "progress", jobId, provider, status: "opening", text: "" });
    const tabId = await ensureTab(provider, target);
    await ensureContentScript(tabId);
    await chrome.tabs.sendMessage(tabId, { type: "run", jobId, prompt, model: target.model || "Auto" });
  } catch (e) {
    send(port, { type: "error", jobId, provider, error: e.message || String(e) });
  }
}

chrome.runtime.onConnectExternal.addListener(async (port) => {
  const origin = port.sender && port.sender.origin;
  if (!(await isAllowed(origin))) {
    send(port, { type: "denied", origin });
    port.disconnect();
    return;
  }
  port.onMessage.addListener((msg) => {
    if (msg.type === "hello") {
      send(port, { type: "hello", version: chrome.runtime.getManifest().version });
    } else if (msg.type === "run" && msg.jobId && typeof msg.prompt === "string") {
      jobs.set(msg.jobId, port);
      for (const target of msg.targets || []) runTarget(port, msg.jobId, msg.prompt, target);
    } else if (msg.type === "openSite" && AIRT_PROVIDERS[msg.provider]) {
      ensureTab(msg.provider, { newChat: false }).then((id) => chrome.tabs.update(id, { active: true }));
    }
  });
  port.onDisconnect.addListener(() => {
    for (const [id, p] of jobs) if (p === port) jobs.delete(id);
  });
});

// Progress from the AI tabs, passed on to the page that asked.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id !== chrome.runtime.id || !sender.tab) return;
  const port = jobs.get(msg.jobId);
  if (port) send(port, msg);
});
