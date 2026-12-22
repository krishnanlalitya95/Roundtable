// Roundtable popup: shows whether a Roundtable page is connected, and the state of each AI site.
const LOGO = { claude: "logos/claude-color.svg", chatgpt: "logos/openai.svg", gemini: "logos/gemini-color.svg", muse: "logos/muse-color.svg" };
const ORDER = ["claude", "chatgpt", "gemini", "muse"];
const $ = (id) => document.getElementById(id);

if (new URLSearchParams(location.search).get("page") === "1" || window.innerWidth > 500) document.body.classList.add("page");

function ask(msg, timeoutMs = 30000) {
  return Promise.race([
    chrome.runtime.sendMessage(msg).catch((e) => ({ error: e.message || String(e) })),
    new Promise((r) => setTimeout(() => r({ error: "The extension took too long to answer." }), timeoutMs)),
  ]);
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
  $("main").className = "card" + (kind === "on" ? " on" : "");
  // The mark breathes while connected and fills seat by seat while it waits.
  const mark = $("mark");
  mark.setAttribute("class", "mark" + (kind === "on" ? "" : " connecting"));
  mark.querySelector("g").setAttribute("class", kind === "on" ? "breathe" : "");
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
  ready: { text: "Signed in", cls: "ready", action: "Show" },
  signin: { text: "Signed out", cls: "signin", action: "Sign in" },
  unknown: { text: "Open, no chat box", cls: "", action: "Show" },
  asleep: { text: "Asleep", cls: "", action: "Wake" },
  closed: { text: "Not open", cls: "", action: "Open" },
};

// Results of each site's Check, kept while the popup is open.
const checks = {};
async function runCheck(id) {
  checks[id] = { busy: true };
  refresh();
  const res = await ask({ type: "checkSite", provider: id }, 120000);
  checks[id] = res && res.ok ? { items: res.data.items } : { error: (res && res.error) || "Couldn’t check this site." };
  refresh();
}
function checkList(id) {
  const c = checks[id];
  if (!c) return null;
  const box = document.createElement("div");
  box.className = "check";
  if (c.busy) {
    box.textContent = "Checking…";
    return box;
  }
  if (c.error) {
    box.textContent = c.error;
    box.classList.add("bad");
    return box;
  }
  for (const it of c.items) {
    const row = document.createElement("div");
    row.className = "check-row " + (it.ok === true ? "ok" : it.ok === false ? "bad" : "");
    const mark = document.createElement("span");
    mark.className = "mark-i";
    mark.textContent = it.ok === true ? "✓" : it.ok === false ? "!" : "–";
    const label = document.createElement("span");
    label.textContent = it.label + (it.note ? ": " + it.note : "");
    row.append(mark, label);
    box.append(row);
  }
  return box;
}

function renderSites(sites) {
  const box = $("sites");
  box.textContent = "";
  const byId = Object.fromEntries(sites.map((s) => [s.id, s]));
  for (const id of ORDER.concat(Object.keys(byId).filter((k) => !ORDER.includes(k)))) {
    const s = byId[id];
    if (!s) continue;
    const st = SITE_STATE[s.state] || SITE_STATE.closed;
    const row = document.createElement("div");
    row.className = "site" + (s.state === "signin" ? " offline" : "");
    const tint = document.createElement("img");
    tint.className = "logo";
    tint.alt = "";
    if (LOGO[id]) tint.src = LOGO[id];
    const name = document.createElement("span");
    name.className = "site-name";
    name.textContent = s.name;
    const state = document.createElement("span");
    state.className = "state " + st.cls;
    const mini = document.createElement("span");
    mini.className = "mini";
    state.append(mini, document.createTextNode(st.text));
    const act = button(st.action, "ghost small", async () => {
      if (s.state === "asleep" && s.tabId) await ask({ type: "reloadTab", tabId: s.tabId });
      else if (s.tabId) await ask({ type: "focusTab", tabId: s.tabId });
      else await ask({ type: "openSite", provider: id });
      setTimeout(refresh, 1500);
    });
    const check = button(checks[id] && checks[id].busy ? "Checking…" : "Check", "ghost small", () => runCheck(id));
    check.title = "Look at " + s.name + "’s page and say what Roundtable can find there";
    row.append(tint, name, state, check, act);
    box.append(row);
    const list = checkList(id);
    if (list) box.append(list);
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
    const actions = [button("Show Roundtable", "ghost small", () => ask({ type: "focusTab", tabId: c.tabId }))];
    const detail = ["Your page at ", code(host(c.origin)), " can send to your AI accounts."];
    if (s.lastBlocked) {
      detail.push(" Another page at ", code(host(s.lastBlocked.origin)), " was blocked.");
      actions.push(
        button("Allow it and reload", "primary small", async () => {
          await ask({ type: "allowOrigin", origin: s.lastBlocked.origin, tabId: s.lastBlocked.tabId });
          setTimeout(refresh, 2000);
        }),
      );
    }
    setMain("on", "Connected to Roundtable", detail, actions);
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
      "Reload the page to connect. If it still can’t find the extension, its ID should be ",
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
  let ok = true;
  try {
    await navigator.clipboard.writeText(chrome.runtime.id);
  } catch (e) {
    ok = false;
  }
  $("copyId").textContent = ok ? "Copied" : "Copy failed";
  setTimeout(() => ($("copyId").textContent = "Copy"), 1500);
}

$("copyId").addEventListener("click", copyId);
$("refresh").addEventListener("click", refresh);
$("save").addEventListener("click", async () => {
  const origins = $("origins").value.split("\n").map((x) => x.trim()).filter(Boolean);
  const res = await ask({ type: "saveOrigins", origins });
  $("saved").textContent =
    res && res.ok
      ? res.dropped
        ? "Saved. " + res.dropped + " line" + (res.dropped > 1 ? "s weren't" : " wasn't") + " an https address and " + (res.dropped > 1 ? "were" : "was") + " left out."
        : "Saved"
      : "Couldn’t save";
  setTimeout(() => ($("saved").textContent = ""), 3000);
  refresh();
});

refresh();
setInterval(refresh, 4000);
