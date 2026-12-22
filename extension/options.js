// Roundtable popup: shows whether a Roundtable page is connected, and the state of each AI site.
const LOGO = { claude: "logos/claude-color.svg", chatgpt: "logos/openai.svg", gemini: "logos/gemini-color.svg", muse: "logos/muse-color.svg" };
const ORDER = ["claude", "chatgpt", "gemini", "muse"];
const $ = (id) => document.getElementById(id);

const pageMode = new URLSearchParams(location.search).get("page") === "1";
if (pageMode || window.innerWidth > 500) document.body.classList.add("page");
if (pageMode) $("settings").open = true;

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

// Every action button disables itself while its work is in flight, and carries
// a stable data-action so focus can be restored across a re-render.
function button(label, cls, onClick, action) {
  const b = document.createElement("button");
  b.className = cls;
  b.textContent = label;
  if (action) b.dataset.action = action;
  b.addEventListener("click", async () => {
    if (b.disabled) return;
    b.disabled = true;
    b.setAttribute("aria-busy", "true");
    try {
      await onClick(b);
    } finally {
      b.disabled = false;
      b.removeAttribute("aria-busy");
    }
  });
  return b;
}

function code(text) {
  const c = document.createElement("code");
  c.textContent = text;
  return c;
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

// A blocked page is needs-you (amber), never an error — and it gets its own
// block with the full address and the consequence of allowing it, even while
// another Roundtable page is connected.
function renderBlocked(blocked) {
  const box = $("blocked");
  box.textContent = "";
  if (!blocked) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const title = document.createElement("div");
  title.className = "blocked-title";
  title.textContent = "Another page was blocked";
  const where = document.createElement("p");
  where.append("This extension refused ", code(blocked.origin), " because that address isn’t on its allowed list.");
  const consequence = document.createElement("p");
  consequence.textContent = "Only allow addresses you own — allowed pages can send through your AI accounts.";
  const actions = document.createElement("div");
  actions.className = "actions";
  actions.append(
    button("Allow this address and reload", "primary small", async () => {
      await ask({ type: "allowOrigin", origin: blocked.origin, tabId: blocked.tabId });
      setTimeout(() => refresh(), 2000);
    }, "allow-blocked"),
    button("Not now", "ghost small", async () => {
      await ask({ type: "dismissBlocked" });
      refresh();
    }, "dismiss-blocked"),
  );
  box.append(title, where, consequence, actions);
}

const SITE_STATE = {
  ready: { text: "Signed in", cls: "ready", action: "Show" },
  signin: { text: "Signed out", cls: "signin", action: "Sign in" },
  unknown: { text: "No chat box", cls: "unknown", action: "Show" },
  asleep: { text: "Asleep", cls: "", action: "Wake" },
  closed: { text: "Not open", cls: "", action: "Open" },
  problem: { text: "Problem", cls: "problem", action: "Show" },
};

// Results of each site's Check, kept while the popup is open.
const checks = {};
async function runCheck(id) {
  checks[id] = { busy: true };
  render();
  const res = await ask({ type: "checkSite", provider: id }, 120000);
  checks[id] = res && res.ok ? { items: res.data.items } : { error: (res && res.error) || "Couldn’t check this site." };
  render();
}
function checkList(id) {
  const c = checks[id];
  if (!c) return null;
  const box = document.createElement("li");
  box.className = "check";
  box.setAttribute("aria-live", "polite");
  if (c.busy) {
    box.setAttribute("aria-busy", "true");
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
    mark.setAttribute("aria-hidden", "true");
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
    const row = document.createElement("li");
    row.className = "site" + (s.state === "ready" ? " is-ready" : "");
    const tint = document.createElement("img");
    tint.className = "logo";
    tint.alt = "";
    tint.setAttribute("aria-hidden", "true");
    if (LOGO[id]) tint.src = LOGO[id];
    const name = document.createElement("span");
    name.className = "site-name";
    name.textContent = s.name;
    name.title = s.name;
    const state = document.createElement("span");
    state.className = "state " + st.cls;
    const mini = document.createElement("span");
    mini.className = "mini";
    mini.setAttribute("aria-hidden", "true");
    state.append(mini, document.createTextNode(st.text));
    const act = button(st.action, "ghost small", async () => {
      if (s.state === "asleep" && s.tabId) await ask({ type: "reloadTab", tabId: s.tabId });
      else if (s.tabId) await ask({ type: "focusTab", tabId: s.tabId });
      else await ask({ type: "openSite", provider: id });
      setTimeout(() => refresh(), 1500);
    }, "site-" + id);
    const busyCheck = !!(checks[id] && checks[id].busy);
    const check = button(busyCheck ? "Checking…" : "Check", "ghost small", () => runCheck(id), "check-" + id);
    check.title = "Look at " + s.name + "’s page and say what Roundtable can find there";
    check.disabled = busyCheck;
    if (busyCheck) check.setAttribute("aria-busy", "true");
    row.append(tint, name, state, check, act);
    box.append(row);
    const list = checkList(id);
    if (list) box.append(list);
  }
}

// Render only when something actually changed, and never steal focus: the
// 4-second refresh compares a signature first, pauses while focus is inside
// the popup, and restores focus by data-action if a re-render does happen.
let lastStatus = null;
let lastSignature = "";
function signature(s) {
  return JSON.stringify({ s, checks });
}
function render() {
  const s = lastStatus;
  if (!s) return;
  const sig = signature(s);
  if (sig === lastSignature) return;
  lastSignature = sig;
  const active = document.activeElement;
  const focusAction = active && active.dataset ? active.dataset.action : null;
  const focusId = active && active.id ? active.id : null;

  $("version").textContent = "v" + s.version;
  $("extId").textContent = s.id;
  $("extId").title = s.id;
  $("defaults").textContent = "Always allowed: " + (s.defaults || []).map(host).join(", ");
  if (document.activeElement !== $("origins")) $("origins").value = (s.saved || []).filter((o) => !(s.defaults || []).includes(o)).join("\n");
  if (document.activeElement !== $("managedWindow")) $("managedWindow").checked = !!s.managedWindow;

  if ((s.connected || []).length) {
    const c = s.connected[0];
    setMain("on", "Connected to Roundtable", ["Your page at ", code(host(c.origin)), " can send to your AI accounts."], [
      button("Show Roundtable", "ghost small", () => ask({ type: "focusTab", tabId: c.tabId }), "show-roundtable"),
    ]);
  } else if (s.lastBlocked) {
    setMain("warn", "Roundtable was blocked", ["A page tried to connect from an address that isn’t allowed yet."], []);
  } else if (s.openPages.length) {
    const p = s.openPages[0];
    setMain("warn", "Roundtable is open but not connected", [
      "Reload the page to connect. If it still can’t find the extension, its ID should be ",
      code(s.id),
      ".",
    ], [
      button("Reload Roundtable", "primary small", async () => {
        await ask({ type: "reloadTab", tabId: p.tabId });
        setTimeout(() => refresh(), 2500);
      }, "reload-roundtable"),
      button("Copy ID", "ghost small", (b) => copyId(b), "copy-id-main"),
    ]);
  } else {
    setMain("off", "Roundtable isn’t open", ["Open your Roundtable page in this browser and it connects by itself."], [
      button("Open Roundtable", "primary small", () => ask({ type: "openRoundtable" }), "open-roundtable"),
    ]);
  }
  renderBlocked(s.lastBlocked || null);
  renderSites(s.sites || []);
  $("main").removeAttribute("aria-busy");
  $("sitesWrap").removeAttribute("aria-busy");

  if (focusAction || focusId) {
    const next = focusAction
      ? document.querySelector('[data-action="' + focusAction + '"]')
      : document.getElementById(focusId);
    if (next && document.activeElement !== next && active !== document.body) next.focus({ preventScroll: true });
  }
}

let busy = false;
async function refresh(auto) {
  if (busy) return;
  // Don't yank the UI from under someone mid-interaction; the next tick, or
  // their own Check again, catches up.
  if (auto && document.activeElement && document.activeElement !== document.body) return;
  busy = true;
  $("refresh").classList.add("spin");
  $("refresh").disabled = true;
  $("main").setAttribute("aria-busy", "true");
  const s = await ask({ type: "status" });
  $("refresh").classList.remove("spin");
  $("refresh").disabled = false;
  busy = false;
  if (!s || s.error) {
    const detail = [s && s.error ? s.error : "Try reloading the extension in chrome://extensions."];
    if (lastStatus) detail.push(" Showing the last known account states below.");
    setMain("bad", "Couldn’t read the extension’s status", detail, [
      button("Try again", "primary small", () => refresh(), "try-again"),
    ]);
    renderBlocked(lastStatus ? lastStatus.lastBlocked || null : null);
    $("main").removeAttribute("aria-busy");
    if (!lastStatus) $("sitesWrap").removeAttribute("aria-busy");
    lastSignature = ""; // so the next good status always re-renders
    return;
  }
  lastStatus = s;
  render();
}

async function copyId(btn) {
  const target = btn || $("copyId");
  let ok = true;
  try {
    await navigator.clipboard.writeText(chrome.runtime.id);
  } catch (e) {
    ok = false;
  }
  const was = target.textContent;
  target.textContent = ok ? "Copied" : "Copy failed";
  setTimeout(() => (target.textContent = was), 1500);
}

$("copyId").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  if (b.disabled) return;
  b.disabled = true;
  await copyId(b);
  b.disabled = false;
});
$("managedWindow").addEventListener("change", async (e) => {
  const box = e.currentTarget;
  box.disabled = true;
  const res = await ask({ type: "setManagedWindow", value: box.checked });
  if (!res || !res.ok) box.checked = !box.checked;
  box.disabled = false;
  refresh();
});
$("refresh").addEventListener("click", () => refresh());
// Save feedback stays until the list is edited again — it is the only record
// of lines that were left out.
$("origins").addEventListener("input", () => ($("saved").textContent = ""));
$("save").addEventListener("click", async (e) => {
  const b = e.currentTarget;
  if (b.disabled) return;
  b.disabled = true;
  b.setAttribute("aria-busy", "true");
  const origins = $("origins").value.split("\n").map((x) => x.trim()).filter(Boolean);
  const res = await ask({ type: "saveOrigins", origins });
  $("saved").textContent =
    res && res.ok
      ? res.dropped
        ? "Saved. " + res.dropped + " line" + (res.dropped > 1 ? "s weren't" : " wasn't") + " an https address and " + (res.dropped > 1 ? "were" : "was") + " left out."
        : "Saved"
      : "Couldn’t save";
  b.disabled = false;
  b.removeAttribute("aria-busy");
  refresh();
});

refresh();
setInterval(() => refresh(true), 4000);
