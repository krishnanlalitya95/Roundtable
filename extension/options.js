// Roundtable popup: shows whether a Roundtable page is connected, and the state of each AI site.
const TINT = { claude: "#D97757", chatgpt: "#10A37F", gemini: "#5B8DEF", muse: "#F472B6" };
const ORDER = ["claude", "chatgpt", "gemini", "muse"];
const $ = (id) => document.getElementById(id);

if (new URLSearchParams(location.search).get("page") === "1" || window.innerWidth > 500) document.body.classList.add("page");

function ask(msg) {
  return chrome.runtime.sendMessage(msg).catch((e) => ({ error: e.message || String(e) }));
}

function host(origin) {
  try {
    return new URL(origin).host;
  } catch (e) {
    return origin || "";
  }
}

function button(label, cls, onClick) {
  const b = document.createElement("button");
  b.className = cls;
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

function setMain(kind, headline, detailNodes, actions) {
  $("dot").className = "dot " + kind;
  $("headline").textContent = headline;
  const d = $("detail");
  d.textContent = "";
  for (const n of detailNodes) d.append(typeof n === "string" ? document.createTextNode(n) : n);
  const a = $("actions");
  a.textContent = "";
  for (const b of actions) a.append(b);
}

function code(text) {
  const c = document.createElement("code");
  c.textContent = text;
  return c;
}

const SITE_STATE = {
  ready: { text: "Ready", cls: "ready", action: "Show" },
  signin: { text: "Sign in needed", cls: "signin", action: "Open" },
  unknown: { text: "Open, reload to check", cls: "", action: "Reload" },
  closed: { text: "Not open", cls: "", action: "Open" },
};

function renderSites(sites) {
  const box = $("sites");
  box.textContent = "";
  const byId = Object.fromEntries(sites.map((s) => [s.id, s]));
  for (const id of ORDER.concat(Object.keys(byId).filter((k) => !ORDER.includes(k)))) {
    const s = byId[id];
    if (!s) continue;
    const st = SITE_STATE[s.state] || SITE_STATE.closed;
    const row = document.createElement("div");
    row.className = "site";
    const tint = document.createElement("span");
    tint.className = "tint";
    tint.style.background = TINT[id] || "#8b8b94";
    const name = document.createElement("span");
    name.className = "site-name";
    name.textContent = s.name;
    const state = document.createElement("span");
    state.className = "state " + st.cls;
    const mini = document.createElement("span");
    mini.className = "mini";
    state.append(mini, document.createTextNode(st.text));
    const act = button(st.action, "ghost small", async () => {
      if (s.state === "unknown") await ask({ type: "reloadTab", tabId: s.tabId });
      else if (s.tabId) await ask({ type: "focusTab", tabId: s.tabId });
      else await ask({ type: "openSite", provider: id });
      setTimeout(refresh, 1500);
    });
    row.append(tint, name, state, act);
    box.append(row);
  }
}

let busy = false;
async function refresh() {
  if (busy) return;
  busy = true;
  $("refresh").classList.add("spin");
  const s = await ask({ type: "status" });
  $("refresh").classList.remove("spin");
  busy = false;
  if (!s || s.error) {
    setMain("bad", "Couldn’t read the extension’s status", [s && s.error ? s.error : "Try reloading the extension in chrome://extensions."], []);
    return;
  }

  $("version").textContent = "v" + s.version;
  $("extId").textContent = s.id;
  $("defaults").textContent = "Always allowed: " + s.defaults.map(host).join(", ");
  if (document.activeElement !== $("origins")) $("origins").value = s.saved.filter((o) => !s.defaults.includes(o)).join("\n");

  if (s.connected.length) {
    const c = s.connected[0];
    setMain("on", "Connected to Roundtable", ["Your page at ", code(host(c.origin)), " can send to your AI accounts."], [
      button("Show Roundtable", "ghost small", () => ask({ type: "focusTab", tabId: c.tabId })),
    ]);
  } else if (s.lastBlocked) {
    const b = s.lastBlocked;
    setMain("bad", "Roundtable was blocked", ["This extension refused ", code(host(b.origin)), " because that address isn’t on its allowed list."], [
      button("Allow and reload", "primary small", async () => {
        await ask({ type: "allowOrigin", origin: b.origin, tabId: b.tabId });
        setTimeout(refresh, 2000);
      }),
    ]);
  } else if (s.openPages.length) {
    const p = s.openPages[0];
    setMain("warn", "Roundtable is open but not connected", [
      "Reload the page to connect. If it still says “Extension not found”, the Extension ID on your Framer page must be ",
      code(s.id),
      ".",
    ], [button("Reload Roundtable", "primary small", async () => {
      await ask({ type: "reloadTab", tabId: p.tabId });
      setTimeout(refresh, 2500);
    }), button("Copy ID", "ghost small", copyId)]);
  } else {
    setMain("off", "Roundtable isn’t open", ["Open your Roundtable page in this browser and it connects by itself."], [
      button("Open Roundtable", "primary small", () => ask({ type: "openRoundtable" })),
    ]);
  }
  renderSites(s.sites || []);
}

async function copyId() {
  await navigator.clipboard.writeText(chrome.runtime.id).catch(() => {});
  $("copyId").textContent = "Copied";
  setTimeout(() => ($("copyId").textContent = "Copy"), 1500);
}

$("copyId").addEventListener("click", copyId);
$("refresh").addEventListener("click", refresh);
$("save").addEventListener("click", async () => {
  const origins = $("origins").value.split("\n").map((x) => x.trim()).filter(Boolean);
  const res = await ask({ type: "saveOrigins", origins });
  $("saved").textContent = res && res.ok ? "Saved" : "Couldn’t save";
  setTimeout(() => ($("saved").textContent = ""), 1500);
  refresh();
});

refresh();
setInterval(refresh, 4000);
