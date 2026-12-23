import { LOGO } from "./logos.js"
// Roundtable: one box for Claude, ChatGPT, Gemini and Muse, sent through the Roundtable Bridge extension.
// This file is the source of truth. Build with source/build.sh.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
    LOG_ASK,
    LOG_FILE,
    appendEntry,
    appendToRepo,
    chatFilePath,
    chatTranscript,
    dataUrlToBase64,
    dayStamp,
    generatedPath,
    putFile,
    repoReadme,
    safeFileName,
    textToBase64,
    contextFor,
    chatContext,
    createRepo,
    formatEntry,
    newLog,
    parseEntries,
    parseRepo,
    readLog,
    slugify,
    splitLogLine,
    whoAmI,
    writeLog,
    readRepoFile,
    ensureDataRepo,
    pushSync,
    pullSync,
    fetchSyncMedia,
    syncMediaPath,
} from "./projects.js"
import { findDuplicate } from "./dedupe.js"
const PROVIDERS = [
    {
        id: "claude",
        name: "Claude",
    },
    {
        id: "chatgpt",
        name: "ChatGPT",
    },
    {
        id: "gemini",
        name: "Gemini",
    },
    {
        id: "muse",
        name: "Muse",
    },
]
const NAME = {
    claude: "Claude",
    chatgpt: "ChatGPT",
    gemini: "Gemini",
    muse: "Muse",
}
// Roundtable brand: the Block mark in the Iris ramp. Colours are CSS variables
// (set on the root for dark and light), so one set of styles serves both themes.
const C = {
    bg: "var(--rt-bg)",
    side: "var(--rt-side)",
    surface: "var(--rt-surface)",
    raised: "var(--rt-raised)",
    chip: "var(--rt-chip)",
    border: "var(--rt-line)",
    borderStrong: "var(--rt-line2)",
    text: "var(--rt-text)",
    muted: "var(--rt-muted)",
    faint: "var(--rt-faint)",
    accent: "#6E55F5",
    accentSoft: "var(--rt-accent-soft)",
    accentInk: "var(--rt-accent-ink)",
    accentBg: "var(--rt-accent-bg)",
    amber: "var(--rt-amber)",
    red: "var(--rt-red)",
    shadow: "var(--rt-shadow)",
    shadowLg: "var(--rt-shadow-lg)",
}
const THEME_VARS =
    ".rt-root{--rt-bg:#0C0B14;--rt-side:#0F0E18;--rt-surface:#16151F;--rt-raised:#1F1D2C;--rt-chip:rgba(255,255,255,.055);--rt-chip2:rgba(255,255,255,.09);--rt-seg:#2B2940;" +
    "--rt-line:rgba(255,255,255,.06);--rt-line2:rgba(255,255,255,.12);--rt-text:#F4F2FF;--rt-muted:#A6A1C2;--rt-faint:#8B86A8;" +
    "--rt-accent-soft:#9F90FF;--rt-accent-ink:#D2CBFF;--rt-accent-bg:rgba(110,85,245,.17);--rt-amber:#FFB547;--rt-red:#FF6B5B;" +
    "--rt-shadow:0 1px 2px rgba(0,0,0,.35),0 8px 24px rgba(10,8,24,.32),0 0 0 1px rgba(150,130,255,.05);--rt-shadow-lg:0 2px 8px rgba(0,0,0,.4),0 24px 60px rgba(10,8,24,.45),0 0 0 1px rgba(150,130,255,.06);--rt-glow:0 2px 8px rgba(0,0,0,.4),0 8px 28px rgba(110,85,245,.12),0 0 48px rgba(110,85,245,.06);--rt-glow-on:0 2px 8px rgba(0,0,0,.4),0 10px 34px rgba(110,85,245,.20),0 0 64px rgba(110,85,245,.10);color-scheme:dark}" +
    ".rt-root[data-theme=light]{--rt-bg:#F6F5FB;--rt-side:#EEECF6;--rt-surface:#FFFFFF;--rt-raised:#F2F0FA;--rt-chip:rgba(22,20,42,.05);--rt-chip2:rgba(22,20,42,.09);--rt-seg:#FFFFFF;" +
    "--rt-line:rgba(22,20,42,.07);--rt-line2:rgba(22,20,42,.14);--rt-text:#16142A;--rt-muted:#5D5878;--rt-faint:#655F88;" +
    "--rt-accent-soft:#6E55F5;--rt-accent-ink:#4B36D6;--rt-accent-bg:rgba(110,85,245,.11);--rt-amber:#A8630A;--rt-red:#CF3A2A;" +
    "--rt-shadow:0 1px 2px rgba(20,16,40,.06),0 8px 22px rgba(30,24,60,.07),0 0 0 1px rgba(110,85,245,.04);--rt-shadow-lg:0 2px 8px rgba(20,16,40,.07),0 22px 50px rgba(30,24,60,.12),0 0 0 1px rgba(110,85,245,.05);--rt-glow:0 1px 3px rgba(20,16,40,.06),0 10px 34px rgba(110,85,245,.18),0 0 60px rgba(110,85,245,.10);--rt-glow-on:0 1px 3px rgba(20,16,40,.06),0 12px 42px rgba(110,85,245,.28),0 0 84px rgba(110,85,245,.18);color-scheme:light}" +
    ".rt-root[data-theme=light] .rt-logo-chatgpt{filter:invert(.92)}"
const IRIS = ["#D2CBFF", "#9F90FF", "#6E55F5", "#3F2BB5"]
/* global __RT_BUILD__ */
// Set when app.js is built (source/build.sh); "dev" when run straight from source.
const BUILD = typeof __RT_BUILD__ !== "undefined" ? __RT_BUILD__ : "dev"
const HEAD = "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif"
const STATUS_LABEL = {
    queued: "Queued",
    opening: "Opening tab…",
    starting: "Getting ready…",
    attaching: "Attaching files…",
    sent: "Waiting for reply…",
    writing: "Writing…",
    done: "Done",
    error: "Didn’t finish",
    stopped: "Stopped",
}
const STORE_KEY = "airt.v1"
const MODES = [
    {
        id: "chat",
        label: "Chat",
        hint: "A normal conversation",
    },
    {
        id: "build",
        label: "Build",
        hint: "Apps, pages and code you can open (Claude artifacts, ChatGPT and Gemini Canvas)",
    },
    {
        id: "image",
        label: "Image",
        hint: "Generate a picture",
    },
    {
        id: "video",
        label: "Video",
        hint: "Generate a short video",
    },
    {
        id: "gif",
        label: "GIF",
        hint: "Generate an animated GIF",
    },
]
const MODE_WORD = {
    chat: "chat",
    build: "build",
    image: "images",
    video: "video",
    gif: "GIFs",
}
const MODE_PREFIX = {
    chat: "",
    build: "Build this as something I can open and use, as an artifact or canvas with working code:\n\n",
    image: "Create an image: ",
    video: "Create a video: ",
    gif: "Make a short, looping animated GIF and give me the .gif file: ",
}
const MODE_ASK = {
    chat: "Ask ",
    build: "Describe what to build for ",
    image: "Describe the image for ",
    video: "Describe the video for ",
    gif: "Describe the GIF for ",
}
const MODE_NOTE = {
    chat: "",
    build: "Open the chat on each site to try what it built.",
    image: "",
    video: "Gemini needs a Google AI plan. Videos take a few minutes.",
    gif: "ChatGPT and Claude make GIFs with code.",
}
const HOSTS = {
    claude: "claude.ai",
    chatgpt: "chatgpt.com",
    gemini: "gemini.google.com",
    muse: "muse.ai",
}
// Each site's own page for its connectors, and how to use them in a chat there.
const CONNECTOR_PAGES = {
    claude: "https://claude.ai/customize/connectors",
    chatgpt: "https://chatgpt.com/#settings/Plugins",
    gemini: "https://gemini.google.com/apps",
    muse: "https://muse.ai/",
}
const CONNECTOR_HOW = {
    claude: "In a chat, turn them on or off under + then Connectors.",
    chatgpt: "In a chat, type @ or use the + menu to pick one.",
    gemini: "In a chat, name the app, for example @Gmail. They don’t show when Gemini’s History is off.",
    muse: "Meta shows Muse’s connectors in its phone app (Settings, then Connectors). Its website may not list them.",
}
const MAX_FILES = 10
const MAX_FILE_BYTES = 20 * 1024 * 1024 // "Claude: Auto, Opus; ChatGPT: Auto, Thinking" -> models per AI. An AI left out can't do that mode.
function parseModeModels(spec) {
    const out = {}
    ;(spec || "").split(";").forEach((part) => {
        const i = part.indexOf(":")
        if (i < 0) return
        const name = part.slice(0, i).trim().toLowerCase()
        const id = Object.keys(NAME).find((k) => k === name || NAME[k].toLowerCase() === name)
        if (id) out[id] = parseModels(part.slice(i + 1))
    })
    return out
}
function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(String(r.result || ""))
        r.onerror = () => reject(r.error)
        r.readAsDataURL(file)
    })
}
function fmtSize(n) {
    return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB"
}
function chatLink(url, p) {
    if (!url) return ""
    try {
        const u = new URL(url)
        return u.protocol === "https:" && (u.host === HOSTS[p] || u.host.endsWith("." + HOSTS[p])) ? u.href : ""
    } catch (e) {
        return ""
    }
}
function httpsLink(url) {
    try {
        return url && new URL(url).protocol === "https:" ? url : ""
    } catch (e) {
        return ""
    }
}
// Sources an AI cited, from the Bridge (done/stopped), the relay, saved
// history or sync. Only https links survive; duplicates collapse, titles are
// flattened, and the list is capped so a bad payload can't bloat a card or
// the saved store. Returns undefined when the field is absent (so callers can
// tell "not sent" from "sent empty", which clears), [] when sent but unusable.
function cleanCitations(raw) {
    if (!Array.isArray(raw)) return undefined
    const seen = new Set()
    const out = []
    for (const c of raw) {
        if (!c || typeof c.url !== "string" || c.url.length > 2048) continue
        let u
        try {
            u = new URL(c.url)
        } catch (e) {
            continue
        }
        if (u.protocol !== "https:" || seen.has(u.href)) continue
        seen.add(u.href)
        out.push({
            url: u.href,
            title: typeof c.title === "string" ? c.title.replace(/\s+/g, " ").trim().slice(0, 140) : "",
        })
        if (out.length >= 20) break
    }
    return out
}
function newerOrSame(v, want) {
    const a = (v || "0").split(".").map(Number)
    const b = want.split(".").map(Number)
    for (let i = 0; i < 3; i++) {
        if ((a[i] || 0) > (b[i] || 0)) return true
        if ((a[i] || 0) < (b[i] || 0)) return false
    }
    return true
}
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v)
// One AI's saved site chat for a Roundtable chat. Anything malformed is dropped
// rather than trusted, so a bad restore can't resume the wrong conversation.
function cleanSite(site) {
    const out = {}
    if (!isObj(site)) return out
    Object.keys(NAME).forEach((t) => {
        const v = site[t]
        if (!isObj(v)) return
        out[t] = {
            url: chatLink(typeof v.url === "string" ? v.url : "", t),
            seen: typeof v.seen === "number" && v.seen >= 0 ? v.seen : 0,
            throughAt: typeof v.throughAt === "number" ? v.throughAt : 0,
            updatedAt: typeof v.updatedAt === "number" ? v.updatedAt : 0,
        }
    })
    return out
}
// Connector names from a scraped page: trimmed, deduped (best state wins), sorted.
function normaliseConnectors(items) {
    const rank = { on: 3, listed: 2, off: 1 }
    const byName = {}
    ;(Array.isArray(items) ? items : []).forEach((i) => {
        const name = String((i && i.name) || "").replace(/\s+/g, " ").trim().slice(0, 60)
        if (!name) return
        const state = i && (i.state === "on" || i.state === "off") ? i.state : "listed"
        const key = name.toLowerCase()
        if (!byName[key] || rank[state] > rank[byName[key].state]) byName[key] = { name, state }
    })
    return Object.values(byName)
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, 80)
}
// Merge chats from another tab: newest chat wins, but each AI's saved site
// chat merges on its own timestamp so neither tab loses a resume link.
function mergeChats(local, incoming) {
    const byId = {}
    ;(local || []).forEach((c) => (byId[c.id] = c))
    ;(incoming || []).forEach((c) => {
        const mine = byId[c.id]
        if (!mine) {
            byId[c.id] = c
            return
        }
        const base = (c.updatedAt || 0) >= (mine.updatedAt || 0) ? c : mine
        const site = { ...(mine.site || {}) }
        Object.keys(c.site || {}).forEach((t) => {
            if (!site[t] || (c.site[t].updatedAt || 0) >= (site[t].updatedAt || 0)) site[t] = c.site[t]
        })
        byId[c.id] = { ...base, site, updatedAt: Math.max(c.updatedAt || 0, mine.updatedAt || 0) }
    })
    return Object.values(byId).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}
// Saved history from an older/broken version must never crash the page or
// wedge saving: keep only entries shaped the way the UI expects.
function cleanStore(raw) {
    if (!isObj(raw)) return {}
    const s = { ...raw }
    if (Array.isArray(s.runs))
        s.runs = s.runs
            .filter(
                (r) =>
                    isObj(r) &&
                    typeof r.id === "string" &&
                    Array.isArray(r.targets) &&
                    r.targets.length &&
                    r.targets.every((t) => NAME[t]) &&
                    isObj(r.results) &&
                    r.targets.every((t) => isObj(r.results[t]) && typeof r.results[t].status === "string"),
            )
            .map((r) => ({
                ...r,
                results: Object.fromEntries(
                    Object.entries(r.results).map(([t, v]) => [t, { ...v, citations: cleanCitations(v.citations) }]),
                ),
            }))
    else delete s.runs
    if (Array.isArray(s.chats))
        s.chats = s.chats
            .filter((c) => isObj(c) && typeof c.id === "string" && typeof c.title === "string")
            .map((c) => ({ ...c, site: cleanSite(c.site), updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : c.createdAt || 0 }))
    else delete s.chats
    if (isObj(s.connectors)) {
        const conn = {}
        Object.keys(NAME).forEach((id) => {
            const c = s.connectors[id]
            if (!isObj(c)) return
            conn[id] = {
                items: normaliseConnectors(c.items),
                note: typeof c.note === "string" ? c.note : "",
                error: typeof c.error === "string" ? c.error : "",
                at: typeof c.at === "number" ? c.at : 0,
                sourceName: typeof c.sourceName === "string" ? c.sourceName : "",
                unreadable: !!c.unreadable,
            }
        })
        s.connectors = conn
    }
    if (Array.isArray(s.projects)) s.projects = s.projects.filter((x) => isObj(x) && typeof x.id === "string" && typeof x.name === "string")
    else delete s.projects
    ;["selected", "chosenModel", "homeUrls", "connectors", "modePicks", "relayCfg"].forEach((k) => {
        if (s[k] !== undefined && !isObj(s[k])) delete s[k]
    })
    return s
}
function loadStore() {
    try {
        if (typeof window === "undefined") return {}
        return cleanStore(JSON.parse(window.localStorage.getItem(STORE_KEY) || "{}"))
    } catch (e) {
        return {}
    }
}
function saveStore(data) {
    try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(data))
        return true
    } catch (e) {
        return false
    }
}
// Generated pictures/videos are too big for localStorage, so the copies
// Roundtable fetched live in IndexedDB and are re-attached on reload.
// (Before this, previews vanished on reload, leaving only a link chip.)
function mediaDb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") return reject(new Error("no idb"))
        const req = indexedDB.open("roundtable-media", 1)
        req.onupgradeneeded = () => req.result.createObjectStore("media")
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}
function storeMediaData(id, data) {
    if (!id || !data) return
    mediaDb()
        .then((db) => {
            const tx = db.transaction("media", "readwrite")
            tx.objectStore("media").put(data, id)
        })
        .catch(() => {})
}
function loadMediaData(ids) {
    return mediaDb().then(
        (db) =>
            new Promise((resolve) => {
                const out = {}
                if (!ids.length) return resolve(out)
                const store = db.transaction("media", "readonly").objectStore("media")
                let left = ids.length
                ids.forEach((id) => {
                    const req = store.get(id)
                    req.onsuccess = () => {
                        if (typeof req.result === "string") out[id] = req.result
                        if (--left === 0) resolve(out)
                    }
                    req.onerror = () => {
                        if (--left === 0) resolve(out)
                    }
                })
            }),
        () => ({})
    )
}
function parseModels(list) {
    const items = (list || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    const rest = items.filter((m) => m.toLowerCase() !== "auto")
    return ["Auto"].concat(rest)
}
function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
function isTerminal(s) {
    return s === "done" || s === "error" || s === "stopped"
}
function isBusy(s) {
    return !isTerminal(s)
}
// Terminal states are final and mutually exclusive: the first one wins.
// Once done/error/stopped, a late patch (progress racing the finish, a relay
// resync, the watchdog, a stop that landed after the answer) must not change
// the status or overwrite the text/error — that is how a card could read
// "Writing…" over "Didn’t finish". Non-status patches still land (log state,
// media attaching, the chat link, citations), except that an absent
// warning/media/link/citations in a late patch never clears the ones already
// shown. The same absent-means-keep rule applies while busy, so a Fetch again
// that comes back without media/citations keeps the ones already on the card
// until a reply actually replaces them (an explicit [] still clears).

// Protocol junk guard (mirror of Bridge stream.js): Gemini batchexecute
// blobs — template markers, repeated nulls, quoted-comma array fragments,
// UUID clusters — are never answer text, even from an older Bridge or a
// relayed partial. Stripped at merge so they can't render, even transiently.
function isProtocolJunk(text) {
    if (typeof text !== "string" || !text) return false
    if (/media_gen_templates|bard-robins|img_effect/i.test(text)) return true
    const count = (re) => (text.match(re) || []).length
    const nulls = count(/,null(?=[,\]])/g) + count(/\[null(?=[,\]])/g)
    const quotedCommas = count(/"\s*,\s*"/g)
    const nestBrackets = count(/\[\[|\]\]/g)
    const uuids = count(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)
    if (nulls >= 3) return true
    if (uuids >= 2 && (nulls >= 1 || nestBrackets >= 2 || quotedCommas >= 2)) return true
    if (quotedCommas >= 4 && nestBrackets >= 2) return true
    if (nestBrackets >= 4 && (nulls >= 1 || quotedCommas >= 2)) return true
    if (/^\s*[\]}]/.test(text) && count(/[\[\]{}"]/g) / text.length > 0.06) return true
    return false
}
function mergeResult(cur, patch) {
    if (patch && isProtocolJunk(patch.text)) patch = { ...patch, text: undefined }
    if (isProtocolJunk(cur.text)) cur = { ...cur, text: "" }
    if (!isTerminal(cur.status)) {
        const next = { ...cur, ...patch }
        ;["text", "media", "chatUrl", "citations", "projectHome"].forEach((k) => {
            if (patch && patch[k] === undefined && cur[k] !== undefined) next[k] = cur[k]
        })
        return next
    }
    const next = { ...cur }
    let changed = false
    Object.keys(patch || {}).forEach((k) => {
        if (k === "status" || k === "text" || k === "error" || k === "heardAt") return
        if ((k === "warning" || k === "media" || k === "chatUrl" || k === "citations" || k === "projectHome") && patch[k] === undefined) return
        next[k] = patch[k]
        changed = true
    })
    return changed ? next : cur // late progress alone changes nothing at all
}
function b64(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
    let s = ""
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
    return btoa(s)
}
function unb64(s) {
    const bin = atob(s)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
}
async function relaySecrets(pass) {
    const enc = new TextEncoder()
    const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"])
    const key = await crypto.subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: enc.encode("roundtable-relay-v1"),
            iterations: 15e4,
            hash: "SHA-256",
        },
        base,
        {
            name: "AES-GCM",
            length: 256,
        },
        false,
        ["encrypt", "decrypt"],
    )
    const digest = await crypto.subtle.digest("SHA-256", enc.encode("roundtable-topic:" + pass))
    const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
    return {
        key,
        topic: "airt-" + hex.slice(0, 32),
    }
}
async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = await crypto.subtle.encrypt(
        {
            name: "AES-GCM",
            iv,
        },
        key,
        new TextEncoder().encode(JSON.stringify(obj)),
    )
    return b64(iv) + "." + b64(ct)
}
async function unseal(key, box) {
    const parts = box.split(".")
    const pt = await crypto.subtle.decrypt(
        {
            name: "AES-GCM",
            iv: unb64(parts[0]),
        },
        key,
        unb64(parts[1]),
    )
    return JSON.parse(new TextDecoder().decode(pt))
}
// Relay setup link + join helpers. The setup link carries the three relay
// values in the URL hash (never sent to a server) so they can be moved to
// another device without retyping: #relay=<base64url of {v,url,key,pass}>.
function relayHost(url) {
    const raw = String(url || "").trim()
    if (!raw) return ""
    try {
        return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw).host
    } catch (e) {
        return raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[\/?#]/)[0]
    }
}
function relayJoinErrorText(reason) {
    let r = ""
    if (typeof reason === "string") r = reason.trim()
    else if (reason && typeof reason === "object") r = String(reason.message || reason.reason || "").trim()
    if (/invalid[^.]*jwt|malformed[^.]*jwt|jwt[^.]*(invalid|malformed|expired)|unauthorized|invalid api ?key|api ?key[^.]*invalid/i.test(r))
        return "Couldn\u2019t join \u2014 the relay key was rejected. Check it\u2019s the publishable (sb_publishable_\u2026) or legacy anon key, not the secret/service_role key."
    if (/tenantnotfound|tenant[^.]*not found|realtimedisabled|realtime[^.]*(disabled|not enabled)/i.test(r))
        return "Couldn\u2019t join \u2014 check the relay URL is your Supabase project URL and that Realtime is enabled for that project."
    if (/rate.?limit|too many/i.test(r)) return "Couldn\u2019t join \u2014 rate limited. Wait a minute, then try again."
    if (r) return "Couldn\u2019t join \u2014 " + (r.length > 160 ? r.slice(0, 160).trim() + "\u2026" : r)
    return "Couldn\u2019t join \u2014 check the URL, key and passphrase match on both"
}
function encodeRelaySetup(cfg) {
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, url: cfg.url, key: cfg.key, pass: cfg.pass }))
    let bin = ""
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}
function decodeRelaySetup(payload) {
    try {
        if (typeof payload !== "string" || !/^[A-Za-z0-9_-]+$/.test(payload)) return null
        const b64s = payload.replace(/-/g, "+").replace(/_/g, "/")
        const bin = atob(b64s + "=".repeat((4 - (b64s.length % 4)) % 4))
        const bytes = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
        const obj = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
        if (!obj || obj.v !== 1) return null
        if (typeof obj.url !== "string" || typeof obj.key !== "string" || typeof obj.pass !== "string") return null
        const url = obj.url.trim()
        const key = obj.key.trim()
        const parsed = new URL(url)
        if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) return null
        if (!key || obj.pass.length < 8) return null
        return { url, key, pass: obj.pass }
    } catch (e) {
        return null
    }
}
function takeRelaySetupFromHash() {
    try {
        if (!window.location.hash.startsWith("#relay=")) return null
        const payload = window.location.hash.slice("#relay=".length)
        // Clear the hash first: the link contains the passphrase and must not
        // linger in the address bar or history, valid or not.
        try {
            window.history.replaceState(null, "", window.location.pathname + window.location.search)
        } catch (e) {}
        const cfg = decodeRelaySetup(payload)
        return cfg ? { cfg } : { error: true }
    } catch (e) {
        return { error: true }
    }
}
class Relay {
    async start() {
        try {
            const s = await relaySecrets(this.cfg.pass)
            this.key = s.key
            this.topic = "realtime:" + s.topic
        } catch (e) {
            this.onState("error")
            return
        }
        this.open()
    }
    open() {
        if (this.closed) return
        this.onState("connecting")
        const host = relayHost(this.cfg.url)
        const apiKey = String(this.cfg.key || "").trim()
        let ws
        try {
            if (!host) throw new Error("no relay host")
            ws = new WebSocket("wss://" + host + "/realtime/v1/websocket?apikey=" + encodeURIComponent(apiKey) + "&vsn=1.0.0")
        } catch (e) {
            this.onState("error")
            return
        }
        this.ws = ws
        ws.onopen = () => {
            const join = {
                config: {
                    broadcast: {
                        self: false,
                        ack: false,
                    },
                    presence: {
                        key: "",
                    },
                    postgres_changes: [],
                    private: false,
                },
            }
            // New Supabase publishable keys (sb_...) are not JWTs: sending one
            // as access_token gets the join rejected. Omit it and the server
            // falls back to the apikey; legacy anon JWTs still send it.
            if (!apiKey.startsWith("sb_")) join.access_token = apiKey
            this.push(this.topic, "phx_join", join)
            clearInterval(this.hb)
            this.hb = setInterval(() => this.push("phoenix", "heartbeat", {}), 2e4)
        }
        ws.onmessage = async (ev) => {
            let m
            try {
                m = JSON.parse(ev.data)
            } catch (e) {
                return
            }
            if (m.topic !== this.topic) return
            if (m.event === "phx_reply" && m.payload && m.payload.status === "ok" && !this.joined) {
                this.joined = true
                this.joinFailed = false
                this.joinError = ""
                this.onState("open")
            } else if (m.event === "phx_reply" && m.payload && m.payload.status === "error") {
                // Wrong key/passphrase/URL: say so instead of "Connecting…" forever,
                // and pass the server's reason up so Settings can explain it.
                const resp = m.payload.response || {}
                this.joinError = resp.reason || resp.message || m.payload.reason || ""
                this.joinFailed = true
                this.joined = false
                this.onState("error", this.joinError)
                try {
                    ws.close()
                } catch (e) {}
            } else if (m.event === "broadcast" && m.payload && m.payload.event === "box" && this.key) {
                try {
                    this.onMsg(await unseal(this.key, m.payload.payload.box))
                } catch (e) {
                    /* not encrypted with our passphrase: ignore */
                }
            }
        }
        ws.onclose = () => {
            clearInterval(this.hb)
            this.joined = false
            this.ws = null
            if (this.closed) return
            this.onState(this.joinFailed ? "error" : "connecting", this.joinFailed ? this.joinError : "")
            clearTimeout(this.retry)
            this.retry = setTimeout(() => this.open(), this.joinFailed ? 15000 : 2500)
        }
        ws.onerror = () => {
            try {
                ws.close()
            } catch (e) {}
        }
    }
    push(topic, event, payload) {
        if (!this.ws || this.ws.readyState !== 1) return false
        try {
            this.ws.send(
                JSON.stringify({
                    topic,
                    event,
                    payload,
                    ref: String(++this.ref),
                }),
            )
            return true
        } catch (e) {
            return false
        }
    }
    async send(obj) {
        if (!this.key || !this.joined) return false
        try {
            const box = await seal(this.key, obj)
            return this.push(this.topic, "broadcast", {
                type: "broadcast",
                event: "box",
                payload: {
                    box,
                },
            })
        } catch (e) {
            return false
        }
    }
    stop() {
        this.closed = true
        clearInterval(this.hb)
        clearTimeout(this.retry)
        try {
            this.ws && this.ws.close()
        } catch (e) {}
    }
    constructor(cfg, onMsg, onState) {
        this.ws = null
        this.ref = 0
        this.hb = null
        this.retry = null
        this.closed = false
        this.joined = false
        this.joinFailed = false
        this.joinError = ""
        this.topic = ""
        this.key = null
        this.cfg = void 0
        this.onMsg = void 0
        this.onState = void 0
        this.cfg = cfg
        this.onMsg = onMsg
        this.onState = onState
    }
}export default function Roundtable(props) {
    const { extensionId, style } = props
    const models = useMemo(
        () => ({
            claude: parseModels(props.claudeModels),
            chatgpt: parseModels(props.chatgptModels),
            gemini: parseModels(props.geminiModels),
            muse: parseModels(props.museModels),
        }),
        [props.claudeModels, props.chatgptModels, props.geminiModels, props.museModels],
    )
    const modeModels = useMemo(
        () => ({
            chat: models,
            build: parseModeModels(props.buildModels),
            image: parseModeModels(props.imageModels),
            video: parseModeModels(props.videoModels),
            gif: parseModeModels(props.gifModels),
        }),
        [models, props.buildModels, props.imageModels, props.videoModels, props.gifModels],
    )
    const [conn, setConn] = useState("checking")
    const [selected, setSelected] = useState({
        claude: true,
        chatgpt: false,
        gemini: false,
        muse: false,
    })
    const [chosenModel, setChosenModel] = useState({
        claude: "Auto",
        chatgpt: "Auto",
        gemini: "Auto",
        muse: "Auto",
    })
    const [homeUrls, setHomeUrls] = useState({
        claude: "",
        chatgpt: "",
        gemini: "",
        muse: "",
    })
    const [notes, setNotes] = useState("")
    const [useNotes, setUseNotes] = useState(false)
    const [prompt, setPrompt] = useState("")
    const [runs, setRuns] = useState([])
    const [showSettings, setShowSettings] = useState(false)
    const [loaded, setLoaded] = useState(false)
    const [mode, setMode] = useState("chat")
    const [modePicks, setModePicks] = useState({})
    const [files, setFiles] = useState([])
    const [viewing, setViewing] = useState(null) // a file open in the viewer
    const fileDataRef = useRef({}) // run id -> the uploaded files' contents, kept for this visit
    const [fileNote, setFileNote] = useState("")
    const [filesPending, setFilesPending] = useState(0)
    const [storeNote, setStoreNote] = useState("")
    const skipSaveRef = useRef(false)
    const [dragging, setDragging] = useState(false)
    const fileInputRef = useRef(null)
    const composerRef = useRef(null)
    const keysRef = useRef({})
    const [extVersion, setExtVersion] = useState("")
    const [managedWin, setManagedWin] = useState(false) // Bridge keeps AI tabs in one unfocused window (off until read back)
    const [providerProjectsOn, setProviderProjectsOn] = useState(true) // new chats start in a Roundtable project on each AI
    const [providerHomes, setProviderHomes] = useState({}) // provider -> {status:"project"|"plain", url, at}
    const [dedupeAsk, setDedupeAsk] = useState(null) // {match, body} asked-before prompt above composer
    const [siteState, setSiteState] = useState({}) // AI id -> "ready", "signin", "closed" or "unknown"
    // Projects keep a log (ROUNDTABLE.md) that every AI is given as context.
    const [projects, setProjects] = useState([])
    const [activeProject, setActiveProject] = useState("")
    const [chats, setChats] = useState([]) // every chat, in or out of a project
    const [activeChat, setActiveChat] = useState("") // "" is a new, empty chat
    const chatsRef = useRef([])
    const [navOpen, setNavOpen] = useState(false) // side list on narrow screens
    const [navCollapsed, setNavCollapsed] = useState(false) // side list folded away on wide screens
    const [theme, setTheme] = useState("dark") // "dark" or "light"
    const [ghToken, setGhToken] = useState("")
    const [ghLogin, setGhLogin] = useState("")
    const [ghNote, setGhNote] = useState("")
    const [syncOn, setSyncOn] = useState(false)
    const [syncRepo, setSyncRepo] = useState("")
    const [syncNote, setSyncNote] = useState("")
    const [syncBusy, setSyncBusy] = useState(false)
    const syncBusyRef = useRef(false)
    const syncSkipRef = useRef(false) // skip one auto-push after a pull-merge
    const syncPulledRef = useRef(false)
    const [sheet, setSheet] = useState("") // "", "projects", "connectors" or "log"
    const [newProj, setNewProj] = useState({ name: "", brief: "", repoMode: "new", existing: "" })
    const [projNote, setProjNote] = useState("")
    const [projBusy, setProjBusy] = useState(false)
    const [confirmRemove, setConfirmRemove] = useState("")
    const [connectors, setConnectors] = useState({})
    const [connBusy, setConnBusy] = useState({})
    const [tabFor, setTabFor] = useState({})
    const [compareFor, setCompareFor] = useState({}) // runId -> side-by-side columns
    const [moreFor, setMoreFor] = useState({}) // runId -> Analyse/More expanded (secondary actions hidden by default)
    const [versionFor, setVersionFor] = useState({}) // "runId:provider" -> version index shown (absent = latest)
    const [selection, setSelection] = useState(null) // {runId, provider, text} selected answer text
    const [chatSearch, setChatSearch] = useState("")
    const [renaming, setRenaming] = useState(null) // {id, value}
    const [contextOpen, setContextOpen] = useState(false)
    const [deleted, setDeleted] = useState({ chats: {}, projects: {}, runs: {} }) // tombstones for sync
    useEffect(() => { if (!contextOpen) return; const id = setTimeout(() => setContextOpen(false), 6000); return () => clearTimeout(id) }, [contextOpen])
    useEffect(() => { if (!selection) return; const id = setTimeout(() => setSelection(null), 12000); const onSel = () => { const t = typeof window !== "undefined" && window.getSelection ? String(window.getSelection()).trim() : ""; if (!t) setSelection(null) }; document.addEventListener("selectionchange", onSel); return () => { clearTimeout(id); document.removeEventListener("selectionchange", onSel) } }, [selection])
    const deletedRef = useRef(deleted)
    deletedRef.current = deleted
    const logQueue = useRef(Promise.resolve())
    const projectsRef = useRef([])
    const pendingRef = useRef({})
    const portRef = useRef(null)
    const connRef = useRef("checking")
    const retryRef = useRef(null)
    const triesRef = useRef(0) // reconnect attempts since the link was last up
    const downRef = useRef(null) // pending switch to "not connected"
    const scrollRef = useRef(null)
    const rootRef = useRef(null)
    const [narrow, setNarrow] = useState(false) // Phone layout under 640px, measured from the component itself.
    useEffect(() => {
        const el = rootRef.current
        if (!el || typeof ResizeObserver === "undefined") return
        const ro = new ResizeObserver((entries) => setNarrow(entries[0].contentRect.width < 640))
        ro.observe(el)
        return () => ro.disconnect()
    }, []) // Phone relay state
    const [relayCfg, setRelayCfg] = useState({
        url: "",
        key: "",
        pass: "",
        hostId: "",
        hostName: "",
        clientId: "",
        relayPick: "",
    })
    const [hostMode, setHostMode] = useState(false)
    const [relayState, setRelayState] = useState("off")
    const [relayError, setRelayError] = useState("") // plain-language join failure, shown in Settings
    const [relayNote, setRelayNote] = useState(null) // { kind: "ok" | "error", text } setup-link banner
    const [setupLink, setSetupLink] = useState("") // shown only when copying the setup link fails
    const [hosts, setHosts] = useState({}) // hostId -> { name, lastSeen } Macs answering on the relay
    const [hostTick, setHostTick] = useState(0)
    const relayRef = useRef(null)
    const relayOnMsgRef = useRef(() => {})
    const relayReadyRef = useRef(false)
    const relayCfgRef = useRef(relayCfg)
    relayCfgRef.current = relayCfg
    const runsRef = useRef([])
    const remoteRuns = useRef(new Set())
    const remoteClientRef = useRef({}) // remote run id -> phone clientId to answer
    const runHostRef = useRef({}) // run id -> hostId it was sent to (pinned; never rerouted)
    const pendingConnRef = useRef({}) // relay connector check id -> { provider, resolve }
    const sentRef = useRef({})
    const ackedRef = useRef(new Set())
    const pendingSendsRef = useRef([])
    const [queuedNote, setQueuedNote] = useState("")
    const [preparing, setPreparing] = useState(false)
    const [announce, setAnnounce] = useState("")
    const [stopping, setStopping] = useState({}) // "runId:provider" -> true once Stop is pressed, until it lands
    const [fetchNotes, setFetchNotes] = useState({}) // "runId:provider" -> why Fetch again couldn't run, shown on the card
    const fetchAtRef = useRef({}) // "runId:provider" -> when Fetch again last reset the card (stale Stop timers check it)
    const [copiedKey, setCopiedKey] = useState("")
    const [composerFocus, setComposerFocus] = useState(false)
    const sheetRef = useRef(null)
    const settingsRef = useRef(null)
    const dialogReturnRef = useRef(null)
    const sheetRef2 = useRef("")
    const settingsOpenRef = useRef(false)
    const navOpenRef = useRef(false)
    const viewingRef = useRef(null)
    sheetRef2.current = sheet
    settingsOpenRef.current = showSettings
    navOpenRef.current = navOpen
    viewingRef.current = viewing
    const announcedRef = useRef(null) // null until first runs snapshot is marked seen
    // Announce finished answers to screen readers (terminal states only).
    useEffect(() => {
        const seen = announcedRef.current
        const now = new Set()
        let msg = ""
        runs.forEach((r) =>
            r.targets.forEach((t) => {
                const st = r.results[t] && r.results[t].status
                if (isTerminal(st)) {
                    const k = r.id + ":" + t + ":" + st
                    now.add(k)
                    if (seen && !seen.has(k))
                        msg = NAME[t] + (st === "done" ? " finished answering." : st === "stopped" ? " stopped." : " didn’t finish.")
                }
            }),
        )
        announcedRef.current = now
        if (msg) setAnnounce(msg)
    }, [runs])
    const copyText = (key, text) => {
        if (!navigator.clipboard) return
        navigator.clipboard.writeText(text).then(
            () => {
                setCopiedKey(key)
                setAnnounce("Copied.")
                setTimeout(() => setCopiedKey((k) => (k === key ? "" : k)), 1600)
            },
            () => setAnnounce("Copy failed."),
        )
    }
    const copyRelaySetupLink = () => {
        const link = "https://theroundtable.space/#relay=" + encodeRelaySetup(relayCfgRef.current)
        const showFallback = () => {
            setSetupLink(link)
            setAnnounce("Copy failed \u2014 the setup link is shown below to copy by hand.")
        }
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
            showFallback()
            return
        }
        navigator.clipboard.writeText(link).then(
            () => {
                setSetupLink("")
                setCopiedKey("relay-setup")
                setAnnounce("Setup link copied.")
                setTimeout(() => setCopiedKey((k) => (k === "relay-setup" ? "" : k)), 2400)
            },
            showFallback,
        )
    }
    // Sheets/settings: focus in on open, focus back on close.
    useEffect(() => {
        const el = showSettings ? settingsRef.current : sheet ? sheetRef.current : null
        if (el) {
            if (!dialogReturnRef.current) dialogReturnRef.current = document.activeElement
            const first = el.querySelector("button, input, textarea, select, [tabindex]")
            if (first) first.focus()
        } else if (dialogReturnRef.current) {
            const back = dialogReturnRef.current
            dialogReturnRef.current = null
            if (back && back.focus) back.focus()
        }
    }, [sheet, showSettings])
    const promptRef = useRef("")
    promptRef.current = prompt
    const connectorsRef = useRef({})
    connectorsRef.current = connectors
    const relayReady = !!(relayCfg.url && relayCfg.key && relayCfg.pass.length >= 8)
    relayReadyRef.current = relayReady // Restore saved choices and history (browser only).
    useEffect(() => {
        const s = loadStore()
        if (s.selected)
            setSelected((v) => {
                return { ...v, ...s.selected }
            })
        if (Array.isArray(s.projects)) {
            setProjects(s.projects)
            projectsRef.current = s.projects
        }
        if (typeof s.activeProject === "string") setActiveProject(s.activeProject)
        if (Array.isArray(s.chats)) {
            setChats(s.chats)
            chatsRef.current = s.chats
            // Reopen where you left off, so a follow-up keeps its chat context.
            const last = typeof s.activeChat === "string" ? s.chats.find((c) => c.id === s.activeChat) : null
            if (last) {
                setActiveChat(last.id)
                setActiveProject(last.projectId || "")
            }
        }
        if (typeof s.navCollapsed === "boolean") setNavCollapsed(s.navCollapsed)
        if (s.theme === "light" || s.theme === "dark") setTheme(s.theme)
        if (typeof s.ghToken === "string") setGhToken(s.ghToken)
        if (typeof s.ghLogin === "string") setGhLogin(s.ghLogin)
        if (typeof s.syncOn === "boolean") setSyncOn(s.syncOn)
        if (typeof s.syncRepo === "string") setSyncRepo(s.syncRepo)
        if (s.connectors && typeof s.connectors === "object") setConnectors(s.connectors)
        if (s.chosenModel)
            setChosenModel((v) => ({
                ...v,
                ...s.chosenModel,
            }))
        if (s.homeUrls)
            setHomeUrls((v) => ({
                ...v,
                ...s.homeUrls,
            }))
        if (typeof s.notes === "string") setNotes(s.notes)
        if (typeof s.useNotes === "boolean") setUseNotes(s.useNotes)
        if (Array.isArray(s.runs)) {
            setRuns(s.runs)
            const ids = []
            s.runs.forEach((r) =>
                Object.values(r.results || {}).forEach((v) =>
                    (v.media || []).forEach((m) => {
                        if (m.id && !m.data) ids.push(m.id)
                    })
                )
            )
            if (ids.length)
                loadMediaData(ids).then((found) => {
                    if (!Object.keys(found).length) return
                    setRuns((prev) =>
                        prev.map((r) => ({
                            ...r,
                            results: Object.fromEntries(
                                Object.entries(r.results || {}).map(([k, v]) => [
                                    k,
                                    v.media
                                        ? { ...v, media: v.media.map((m) => (m.id && found[m.id] ? { ...m, data: found[m.id] } : m)) }
                                        : v,
                                ])
                            ),
                        }))
                    )
                })
        }
        const setup = takeRelaySetupFromHash()
        setRelayCfg((v) => {
            const saved = s.relayCfg && typeof s.relayCfg === "object" ? s.relayCfg : {}
            const cfg = { ...v }
            ;["url", "key", "pass", "hostId", "hostName", "clientId", "relayPick"].forEach((k) => {
                if (typeof saved[k] === "string") cfg[k] = saved[k]
            })
            // Each Mac names itself once; the phone remembers which one it picked.
            if (!cfg.hostId) cfg.hostId = newId()
            if (!cfg.clientId) cfg.clientId = newId()
            if (!cfg.hostName) cfg.hostName = "Mac \u00b7 " + cfg.hostId.slice(0, 4)
            // A setup link replaces only the three shared values: this device
            // keeps its own name/identity and host mode is left as it was.
            if (setup && setup.cfg) {
                cfg.url = setup.cfg.url
                cfg.key = setup.cfg.key
                cfg.pass = setup.cfg.pass
            }
            return cfg
        })
        if (setup) {
            const text = setup.cfg
                ? "Phone relay settings added from your setup link. On a Mac, turn on \u201cThis computer answers for my phone\u201d in Settings if this Mac should answer."
                : "That relay setup link wasn\u2019t valid, so nothing was changed. Copy a fresh one from Settings \u2192 Phone relay on a device that\u2019s already set up."
            setRelayNote({ kind: setup.cfg ? "ok" : "error", text })
            setAnnounce(text)
        }
        if (s.deleted && typeof s.deleted === "object") setDeleted({ chats: s.deleted.chats || {}, projects: s.deleted.projects || {}, runs: s.deleted.runs || {} })
        if (typeof s.hostMode === "boolean") setHostMode(s.hostMode)
        if (typeof s.providerProjectsOn === "boolean") setProviderProjectsOn(s.providerProjectsOn)
        if (s.providerHomes && typeof s.providerHomes === "object") setProviderHomes(s.providerHomes)
        if (s.mode && MODES.some((m) => m.id === s.mode)) setMode(s.mode)
        if (s.modePicks && typeof s.modePicks === "object") setModePicks(s.modePicks)
        setLoaded(true)
    }, [])
    useEffect(() => {
        if (!loaded) return
        if (skipSaveRef.current) {
            skipSaveRef.current = false
            return
        }
        const keep = runs.filter((r) => !r.remote).slice(-80).map((r) => {
            const results = {}
            Object.keys(r.results).forEach((k) => {
                const v = r.results[k]
                let base = isBusy(v.status)
                    ? {
                          ...v,
                          status: "error",
                          error: "Roundtable was closed or reloaded before this answer came back.",
                      }
                    : v
                if (base.logging) base = { ...base, logging: false, logError: "Page was closed before this was saved to the log." } // Picture data lives in IndexedDB (see storeMediaData); history keeps the id.
                // Citations ride along in history (cleaned, like on load).
                results[k] = base.media
                    ? {
                          ...base,
                          citations: cleanCitations(base.citations),
                          media: base.media.map((m) => ({
                              id: m.id,
                              kind: m.kind,
                              name: m.name,
                              url: m.url,
                              ghPath: m.ghPath,
                          })),
                      }
                    : { ...base, citations: cleanCitations(base.citations) }
            })
            return {
                ...r,
                results,
            }
        })
        const keepChatIds = new Set(keep.map((r) => r.threadId).filter(Boolean))
        if (activeChat) keepChatIds.add(activeChat)
        const store = {
            selected,
            chosenModel,
            homeUrls,
            notes,
            useNotes,
            runs: keep,
            relayCfg,
            hostMode,
            providerProjectsOn,
            providerHomes,
            mode,
            modePicks,
            projects,
            activeProject,
            // Chats whose messages were pruned would otherwise linger as empty shells.
            chats: chats.filter((c) => keepChatIds.has(c.id)),
            activeChat,
            navCollapsed,
            theme,
            ghToken,
            ghLogin,
            syncOn,
            syncRepo,
            connectors,
            deleted,
        }
        if (!saveStore(store)) {
            // Browser storage is full: shed older history and retry, and say so.
            const shed = { ...store, runs: keep.slice(-20) }
            const shedIds = new Set(shed.runs.map((r) => r.threadId).filter(Boolean))
            if (activeChat) shedIds.add(activeChat)
            shed.chats = store.chats.filter((c) => shedIds.has(c.id))
            if (saveStore(shed)) setStoreNote("Browser storage was full, so older history was trimmed to keep saving.")
            else if (saveStore({ ...shed, runs: [], chats: [] }))
                setStoreNote("Browser storage is full: settings are saved, but chat history could not be kept.")
            else setStoreNote("Browser storage is full, so nothing could be saved. Clear history in Settings.")
        }
    }, [
        loaded,
        selected,
        chosenModel,
        homeUrls,
        notes,
        useNotes,
        runs,
        relayCfg,
        hostMode,
        providerProjectsOn,
        providerHomes,
        mode,
        modePicks,
        projects,
        activeProject,
        chats,
        activeChat,
        navCollapsed,
        theme,
        ghToken,
        ghLogin,
        syncOn,
        syncRepo,
        connectors,
        deleted,
    ])
    useEffect(() => {
        if (!loaded || !relayReady) {
            setRelayState("off")
            return
        }
        const r = new Relay(
            relayCfg,
            (m) => relayOnMsgRef.current(m),
            (st, reason) => {
                setRelayState(st)
                setRelayError(st === "error" ? relayJoinErrorText(reason) : "")
            },
        )
        relayRef.current = r
        r.start()
        return () => {
            r.stop()
            if (relayRef.current === r) relayRef.current = null
        }
    }, [loaded, relayReady, relayCfg.url, relayCfg.key, relayCfg.pass])
    useEffect(() => {
        setSetupLink("") // a shown fallback link goes stale the moment a value changes
    }, [relayCfg.url, relayCfg.key, relayCfg.pass])
    useEffect(() => {
        if (!loaded) return
        const onStorage = (e) => {
            if (e.key !== STORE_KEY || !e.newValue) return
            let s
            try {
                s = cleanStore(JSON.parse(e.newValue))
            } catch (err) {
                return
            }
            // Adopting must not trigger a save back (tabs would ping-pong),
            // and must not clobber an answer this tab is still waiting for.
            const busyHere = runsRef.current.some((r) => r.targets.some((t) => r.results[t] && isBusy(r.results[t].status)))
            const adoptRuns = Array.isArray(s.runs) && !busyHere
            if (!adoptRuns && !Array.isArray(s.chats) && !Array.isArray(s.projects)) return
            skipSaveRef.current = true
            if (adoptRuns) setRuns(s.runs)
            if (Array.isArray(s.chats)) setChatsNow((cs) => mergeChats(cs, s.chats))
            if (Array.isArray(s.projects)) setProjectsNow(() => s.projects)
        }
        window.addEventListener("storage", onStorage)
        return () => window.removeEventListener("storage", onStorage)
    }, [loaded])
    // Every result patch goes through mergeResult, so no caller (extension
    // messages, relay res, watchdog, stop) can move a finished card again.
    const updateResult = useCallback((jobId, provider, patch) => {
        setRuns((prev) =>
            prev.map((r) => {
                if (r.id !== jobId || !r.results[provider]) return r
                const merged = mergeResult(r.results[provider], patch)
                if (merged === r.results[provider]) return r
                return { ...r, results: { ...r.results, [provider]: merged } }
            }),
        )
    }, [])
    const updateResultIf = useCallback((jobId, provider, ifStatus, patch) => {
        setRuns((prev) =>
            prev.map((r) => {
                if (r.id !== jobId || !r.results[provider] || r.results[provider].status !== ifStatus) return r
                const merged = mergeResult(r.results[provider], patch)
                if (merged === r.results[provider]) return r
                return { ...r, results: { ...r.results, [provider]: merged } }
            }),
        )
    }, [])
    // Fetch again is the one deliberate way back out of a terminal state: the
    // user asked for the chat to be re-read, so this bypasses mergeResult's
    // terminal guard on purpose. Text, media, citations and the chat link stay
    // on the card until the re-read replaces them; only the old error/warning
    // clear. The footer then shows the single "Writing…" status, with Stop.
    const resetResultForFetch = useCallback((jobId, provider) => {
        fetchAtRef.current[jobId + ":" + provider] = Date.now()
        setRuns((prev) =>
            prev.map((r) => {
                if (r.id !== jobId || !r.results[provider] || !isTerminal(r.results[provider].status)) return r
                return {
                    ...r,
                    results: {
                        ...r.results,
                        [provider]: { ...r.results[provider], status: "writing", error: undefined, warning: undefined, heardAt: Date.now() },
                    },
                }
            }),
        )
    }, [])
    const noteProviderHome = useCallback((provider, home) => {
        if (!provider || !home || typeof home !== "object") return
        const status = home.status === "project" ? "project" : home.status === "plain" ? "plain" : ""
        if (!status) return
        const url = typeof home.url === "string" ? chatLink(home.url, provider) : ""
        setProviderHomes((prev) => {
            const cur = prev[provider] || {}
            if (cur.status === status && (cur.url || "") === (url || cur.url || "")) return prev
            return { ...prev, [provider]: { status, url: url || cur.url || "", at: Date.now() } }
        })
    }, [])
    const onMessage = useCallback(
        (msg) => {
            if (!msg || !msg.type) return
            if (msg.provider && msg.projectHome) noteProviderHome(msg.provider, msg.projectHome)
            if (msg.type === "hello") {
                connRef.current = "connected"
                setConn("connected")
                setExtVersion(typeof msg.version === "string" ? msg.version : "")
            } else if (msg.type === "denied") {
                connRef.current = "denied"
                setConn("denied")
            } else if (msg.type === "progress" && msg.beat) {
                // The AI's tab is still working; nothing new to show yet.
                updateResult(msg.jobId, msg.provider, { heardAt: Date.now() })
            } else if (msg.type === "progress") {
                const patch = {
                    status: msg.status,
                    heardAt: Date.now(),
                }
                if (msg.text) patch.text = msg.text
                if (msg.warning) patch.warning = msg.warning
                if (typeof msg.chatUrl === "string" && msg.chatUrl) patch.chatUrl = msg.chatUrl
                if (msg.projectHome) patch.projectHome = msg.projectHome
                updateResult(msg.jobId, msg.provider, patch)
            } else if (msg.type === "done" || msg.type === "stopped") {
                const media = Array.isArray(msg.media)
                    ? msg.media.map((m, i) => {
                          const id = m.id || msg.jobId + ":" + msg.provider + ":" + i
                          if (m.data) storeMediaData(id, m.data)
                          return { ...m, id }
                      })
                    : undefined
                if (msg.type === "done") {
                    updateResult(msg.jobId, msg.provider, {
                        status: "done",
                        heardAt: Date.now(),
                        text: msg.text || "",
                        warning: msg.warning || undefined,
                        media,
                        // Absent citations stay absent (mergeResult keeps any
                        // already shown); a sent list replaces, [] clears.
                        citations: cleanCitations(msg.citations),
                        chatUrl: typeof msg.chatUrl === "string" ? msg.chatUrl : undefined,
                    projectHome: msg.projectHome || undefined,
                    })
                } else {
                    // Stopped keeps whatever partial answer already streamed in:
                    // only overwrite text/media/link when the message carries them.
                    const patch = { status: "stopped", error: undefined, heardAt: Date.now() }
                    if (msg.text) patch.text = msg.text
                    if (msg.warning) patch.warning = msg.warning
                    if (media && media.length) patch.media = media
                    if (Array.isArray(msg.citations)) patch.citations = cleanCitations(msg.citations)
                    if (typeof msg.chatUrl === "string" && msg.chatUrl) patch.chatUrl = msg.chatUrl
                    if (msg.projectHome) patch.projectHome = msg.projectHome
                    updateResult(msg.jobId, msg.provider, patch)
                }
            } else if (msg.type === "error") {
                updateResult(msg.jobId, msg.provider, {
                    status: "error",
                    heardAt: Date.now(),
                    error: msg.error,
                    chatUrl: typeof msg.chatUrl === "string" ? msg.chatUrl : undefined,
                        projectHome: msg.projectHome || undefined,
                })
            } else if (msg.type === "reply" && msg.reqId) {
                const done = pendingRef.current[msg.reqId]
                if (done) done(msg)
            }
        },
        [updateResult, noteProviderHome],
    )
    const connect = useCallback(() => {
        if (typeof window === "undefined") return
        const rt = typeof chrome !== "undefined" ? chrome.runtime : undefined
        if (!rt || !rt.connect || !extensionId) {
            connRef.current = "missing"
            setConn("missing")
            return
        }
        // Never stack ports: an old one still forwarding messages causes duplicates.
        try {
            if (portRef.current) portRef.current.disconnect()
        } catch (e) {}
        portRef.current = null
        try {
            const port = rt.connect(extensionId.trim())
            const helloTimer = setTimeout(() => {
                // Accepted the port but never said hello (wedged worker, version
                // mismatch): don't sit on "Checking…" with a usable-looking picker.
                if (portRef.current !== port || connRef.current === "connected") return
                try {
                    port.disconnect()
                } catch (e) {}
                portRef.current = null
                connRef.current = "missing"
                setConn("missing")
                const tries = triesRef.current++
                clearTimeout(retryRef.current)
                retryRef.current = setTimeout(connect, Math.min(1500 * Math.pow(1.6, tries), 15000))
            }, 6000)
            port.onMessage.addListener((msg) => {
                if (msg && msg.type === "hello") {
                    clearTimeout(helloTimer)
                    // Back in touch: forget the retry count and cancel any pending "not connected".
                    triesRef.current = 0
                    clearTimeout(downRef.current)
                    downRef.current = null
                }
                onMessage(msg)
            })
            port.onDisconnect.addListener(() => {
                clearTimeout(helloTimer)
                void (rt.lastError && rt.lastError.message)
                if (portRef.current !== port) return
                const was = connRef.current
                portRef.current = null
                if (was === "denied") return
                // Chrome restarts the extension's background worker from time to time, and the
                // link drops for a moment. Try again straight away, and only show "not connected"
                // if it stays down for a few seconds.
                connRef.current = "missing"
                if (!downRef.current)
                    downRef.current = setTimeout(() => {
                        downRef.current = null
                        if (connRef.current !== "connected") setConn("missing")
                    }, 6000)
                const tries = triesRef.current++
                clearTimeout(retryRef.current)
                retryRef.current = setTimeout(connect, Math.min(800 * Math.pow(1.6, tries), 15000))
            })
            portRef.current = port
            port.postMessage({
                type: "hello",
            })
        } catch (e) {
            connRef.current = "missing"
            setConn("missing")
            const tries = triesRef.current++
            clearTimeout(retryRef.current)
            retryRef.current = setTimeout(connect, Math.min(800 * Math.pow(1.6, tries), 15000))
        }
    }, [extensionId, onMessage]) // One-off questions to the extension, answered with a matching reqId.
    const request = useCallback(
        (msg) =>
            new Promise((resolve) => {
                const port = portRef.current
                if (!port) {
                    resolve({
                        ok: false,
                        error: "The Roundtable extension isn’t connected.",
                    })
                    return
                }
                const reqId = newId()
                const timer = setTimeout(() => {
                    delete pendingRef.current[reqId]
                    resolve({
                        ok: false,
                        error: "The extension didn’t answer in time.",
                    })
                }, 15e4)
                pendingRef.current[reqId] = (m) => {
                    clearTimeout(timer)
                    delete pendingRef.current[reqId]
                    resolve(m)
                }
                try {
                    port.postMessage({
                        ...msg,
                        reqId,
                    })
                } catch (e) {
                    clearTimeout(timer)
                    delete pendingRef.current[reqId]
                    if (portRef.current === port) portRef.current = null
                    resolve({
                        ok: false,
                        error: "The Roundtable extension isn’t connected.",
                    })
                }
            }),
        [],
    )
    useEffect(() => {
        // Every 20 seconds, a sign of life to the extension. It keeps Chrome from putting the
        // extension's worker to sleep while Roundtable is open, and it finds a dead link fast.
        const beat = setInterval(() => {
            const port = portRef.current
            if (!port) return
            try {
                port.postMessage({ type: "ping" })
            } catch (e) {
                portRef.current = null
                connect()
            }
        }, 20000)
        const wake = () => {
            if (document.visibilityState === "hidden") return
            if (!portRef.current) {
                triesRef.current = 0
                clearTimeout(retryRef.current)
                connect()
            }
        }
        document.addEventListener("visibilitychange", wake)
        window.addEventListener("focus", wake)
        window.addEventListener("online", wake)
        return () => {
            clearInterval(beat)
            document.removeEventListener("visibilitychange", wake)
            window.removeEventListener("focus", wake)
            window.removeEventListener("online", wake)
        }
    }, [connect])
    useEffect(() => {
        connect()
        return () => {
            clearTimeout(retryRef.current)
            clearTimeout(downRef.current)
            downRef.current = null
            try {
                portRef.current && portRef.current.disconnect()
            } catch (e) {}
            portRef.current = null
        }
    }, [connect])
    useEffect(() => {
        const el = scrollRef.current
        if (el) el.scrollTop = el.scrollHeight
    }, [runs.length, activeChat])
    const allowedModels = useCallback((m, p) => (m === "chat" ? models[p] : modeModels[m][p] || null), [models, modeModels])
    const pickFor = useCallback(
        (m, p) => {
            if (m === "chat") return models[p].includes(chosenModel[p]) ? chosenModel[p] : "Auto"
            const list = allowedModels(m, p) || ["Auto"]
            const v = modePicks[m + ":" + p]
            return v && list.indexOf(v) >= 0 ? v : list[0]
        },
        [chosenModel, modePicks, allowedModels, models],
    )
    const isHost = hostMode && conn === "connected" && relayState === "open"
    const isRemote = conn !== "connected" && relayReady
    // Macs answering on the relay, most recently heard first. Online = heard
    // from in the last 75 seconds (hosts announce every 30).
    void hostTick
    const onlineHosts = Object.keys(hosts)
        .map((id) => ({ id, name: hosts[id].name || "Your Mac", lastSeen: hosts[id].lastSeen || 0 }))
        .filter((h) => Date.now() - h.lastSeen < 75e3)
        .sort((a, b) => b.lastSeen - a.lastSeen)
    const pickedHost = relayCfg.relayPick ? hosts[relayCfg.relayPick] : null
    const effectiveHost = onlineHosts.find((h) => h.id === relayCfg.relayPick) || onlineHosts[0] || null
    const macOnline = !!effectiveHost
    const effectiveHostRef = useRef(null)
    effectiveHostRef.current = effectiveHost
    const noteHost = useCallback((id, name) => {
        if (!id) return
        setHosts((prev) => ({ ...prev, [id]: { name: name || (prev[id] && prev[id].name) || "Your Mac", lastSeen: Date.now() } }))
    }, [])
    // Sweep so a Mac going offline updates the header/picker without new messages.
    useEffect(() => {
        if (!isRemote) return
        const timer = setInterval(() => setHostTick((t) => t + 1), 15000)
        return () => clearInterval(timer)
    }, [isRemote])
    const startRun = useCallback(
        (text, shown, targets, fresh, opts) => {
            if (!targets.length || !text.trim()) return
            if (!portRef.current) connect()
            const port = portRef.current
            const relay = relayRef.current
            const host = effectiveHostRef.current
            const viaMac = !port && !!relay && relay.joined && !!host
            const id = (opts && (opts.id || opts.appendTo)) || newId()
            if (opts && opts.files && opts.files.length) fileDataRef.current[id] = opts.files.map((f) => f.data)
            const runMode = (opts && opts.mode) || "chat"
            const runFiles = (opts && opts.files) || []
            const modelFor = (t) => (opts && opts.models && opts.models[t]) || pickFor(runMode, t)
            const filesBlocked = !port && viaMac && runFiles.length > 0
            const perTarget = (opts && opts.perTarget) || null
            const seenAt = (opts && opts.seen) || {}
            const results = {}
            targets.forEach((t) => {
                results[t] = filesBlocked
                    ? {
                          status: "error",
                          text: "",
                          model: modelFor(t),
                          error: "Files can only be sent from the computer that has the Roundtable extension.",
                      }
                    : port || viaMac
                      ? {
                            status: "queued",
                            text: "",
                            model: modelFor(t),
                            seen: seenAt[t],
                            contextNote: perTarget && perTarget[t] ? perTarget[t].contextNote : undefined,
                            projectHomePlanned: !!(perTarget && perTarget[t] && perTarget[t].projectHome && perTarget[t].projectHome.enabled && perTarget[t].newChat),
                            throughAt: opts && opts.through ? opts.through[t] : undefined,
                            plannedAt: (opts && opts.plannedAt) || undefined,
                        }
                      : {
                            status: "error",
                            text: "",
                            model: modelFor(t),
                            error: relayReadyRef.current
                                ? "Waiting for your Mac. Is it awake with Roundtable open in Chrome?"
                                : "The Roundtable extension isn’t connected.",
                        }
            })
            const appendTo = opts && opts.appendTo
            setRuns((prev) =>
                appendTo && prev.some((r) => r.id === appendTo)
                    ? prev.map((r) =>
                          r.id !== appendTo
                              ? r
                              : {
                                    ...r,
                                    targets: r.targets.concat(targets.filter((t) => r.targets.indexOf(t) < 0)),
                                    results: {
                                        ...r.results,
                                        ...Object.fromEntries(
                                            Object.entries(results).map(([t, v]) => [
                                                t,
                                                r.results[t] && r.results[t].versions ? { ...v, versions: r.results[t].versions } : v,
                                            ]),
                                        ),
                                    },
                                },
                      )
                    : prev.concat([
                          {
                              id,
                              prompt: text,
                              shown,
                              body: (opts && opts.body) || shown,
                              projectId: (opts && opts.projectId) || "",
                              threadId: (opts && opts.threadId) || "",
                              remote: !!(opts && opts.remote),
                              kind: (opts && opts.kind) || "send",
                              at: Date.now(),
                              targets,
                              results,
                              mode: runMode,
                              files: runFiles.map((f, i) => ({
                                  name: f.name,
                                  type: f.type,
                                  size: f.size,
                                  path: (opts && opts.paths && opts.paths[i]) || "",
                              })),
                          },
                      ]),
            )
            const postRun = (msg) => {
                try {
                    port.postMessage(msg)
                } catch (e) {
                    if (portRef.current === port) portRef.current = null
                    ;(msg.targets || []).forEach((x) =>
                        updateResultIf(id, x.provider, "queued", {
                            status: "error",
                            error: "The Roundtable extension disconnected. Reload the page and send again.",
                        }),
                    )
                }
            }
            if (port && perTarget) {
                // In a project each AI gets its own text: the whole log on a new chat,
                // or only what's new when it carries on its earlier chat on that site.
                targets.forEach((t) =>
                    postRun({
                        type: "run",
                        jobId: id,
                        prompt: perTarget[t].prompt,
                        targets: [
                            {
                                provider: t,
                                model: modelFor(t),
                                newChat: perTarget[t].newChat,
                                chatUrl: perTarget[t].chatUrl,
                                projectHome: perTarget[t].projectHome || undefined,
                                homeUrl: homeUrls[t] || "",
                                mode: runMode,
                            },
                        ],
                        files: runFiles.map((f) => ({
                            name: f.name,
                            type: f.type,
                            data: f.data,
                        })),
                    }),
                )
            } else if (port) {
                postRun({
                    type: "run",
                    jobId: id,
                    prompt: text,
                    targets: targets.map((t) => ({
                        provider: t,
                        model: modelFor(t),
                        newChat: fresh,
                        homeUrl: homeUrls[t] || "",
                        mode: runMode,
                    })),
                    files: runFiles.map((f) => ({
                        name: f.name,
                        type: f.type,
                        data: f.data,
                    })),
                })
            } else if (viaMac && relay && !filesBlocked) {
                // The Mac needs the same per-AI plan this page would use locally:
                // which site chat to resume (or start fresh), the project/thread
                // this belongs to, and each AI's own prompt. Without it, phone
                // messages land in whatever conversation the Mac last used.
                runHostRef.current[id] = host.id
                relay
                    .send({
                        t: "req",
                        id,
                        to: host.id === "legacy" ? undefined : host.id,
                        from: relayCfgRef.current.clientId,
                        kind: (opts && opts.kind) || "send",
                        through: (opts && opts.through) || {},
                        plannedAt: (opts && opts.plannedAt) || undefined,
                        prompt: text,
                        shown,
                        body: (opts && opts.body) || shown,
                        fresh,
                        mode: runMode,
                        threadId: (opts && opts.threadId) || "",
                        projectId: (opts && opts.projectId) || "",
                        seen: seenAt,
                        perTarget: perTarget
                            ? Object.fromEntries(
                                  targets.map((t) => [
                                      t,
                                      {
                                          prompt: perTarget[t].prompt,
                                          newChat: !!perTarget[t].newChat,
                                          chatUrl: perTarget[t].chatUrl || "",
                                          contextNote: perTarget[t].contextNote || "",
                                          projectHome: perTarget[t].projectHome || undefined,
                                      },
                                  ]),
                              )
                            : null,
                        targets: targets.map((t) => ({
                            provider: t,
                            model: modelFor(t),
                        })),
                    })
                    .then((ok) => {
                        if (ok) return
                        targets.forEach((t) =>
                            updateResultIf(id, t, "queued", {
                                status: "error",
                                error: "Couldn’t reach " + host.name + " through the relay. Check the relay settings and try again.",
                            }),
                        )
                    })
                setTimeout(() => {
                    if (ackedRef.current.has(id)) return
                    targets.forEach((t) =>
                        updateResultIf(id, t, "queued", {
                            status: "error",
                            error: host.name + " didn’t answer. Is it awake with Roundtable open in Chrome?",
                        }),
                    )
                }, 15e3)
            }
        },
        [pickFor, homeUrls, connect, updateResultIf],
    )
    runsRef.current = runs
    relayOnMsgRef.current = (m) => {
        const relay = relayRef.current
        if (!m || !m.t || !relay) return
        const cfg = relayCfgRef.current
        if (hostMode && connRef.current === "connected") {
            // Host side: only answer messages addressed to this Mac (or unaddressed,
            // from an older phone). Two Macs on one relay must never both run a request.
            const forMe = !m.to || m.to === cfg.hostId
            if (m.t === "ping") {
                if (!forMe) return
                relay.send({ t: "pong", hostId: cfg.hostId, hostName: cfg.hostName, to: m.from || undefined })
            } else if (m.t === "connReq" && typeof m.id === "string" && NAME[m.provider]) {
                if (!forMe) return
                request({ type: "listConnectors", provider: m.provider })
                    .then((res) =>
                        relay.send({
                            t: "connRes",
                            id: m.id,
                            provider: m.provider,
                            to: m.from || undefined,
                            hostId: cfg.hostId,
                            hostName: cfg.hostName,
                            ok: !!(res && res.ok),
                            data: res && res.data,
                            error: res && res.error,
                        }),
                    )
                    .catch((e) =>
                        relay.send({
                            t: "connRes",
                            id: m.id,
                            provider: m.provider,
                            to: m.from || undefined,
                            hostId: cfg.hostId,
                            hostName: cfg.hostName,
                            ok: false,
                            error: (e && e.message) || "Couldn’t read connectors.",
                        }),
                    )
            } else if (m.t === "req" && typeof m.id === "string" && typeof m.prompt === "string" && Array.isArray(m.targets)) {
                if (!forMe) return
                const models = {}
                const targets = []
                m.targets.forEach((x) => {
                    if (x && NAME[x.provider] && !targets.includes(x.provider)) {
                        targets.push(x.provider)
                        models[x.provider] = typeof x.model === "string" ? x.model : "Auto"
                    }
                })
                // Only ack a request we can actually run; acking first left the
                // phone queued forever on an invalid/empty request.
                if (!targets.length || !m.prompt.trim()) return
                relay.send({ t: "ack", id: m.id, hostId: cfg.hostId, hostName: cfg.hostName, to: m.from || undefined })
                if (remoteRuns.current.has(m.id)) return
                remoteRuns.current.add(m.id)
                if (typeof m.from === "string") remoteClientRef.current[m.id] = m.from
                const perTarget =
                    m.perTarget && typeof m.perTarget === "object"
                        ? Object.fromEntries(
                              targets
                                  .filter((t) => m.perTarget[t] && typeof m.perTarget[t].prompt === "string" && m.perTarget[t].prompt.trim())
                                  .map((t) => [
                                      t,
                                      {
                                          prompt: m.perTarget[t].prompt,
                                          newChat: !!m.perTarget[t].newChat,
                                          chatUrl: typeof m.perTarget[t].chatUrl === "string" ? m.perTarget[t].chatUrl : "",
                                          contextNote: typeof m.perTarget[t].contextNote === "string" ? m.perTarget[t].contextNote : undefined,
                                          projectHome:
                                              m.perTarget[t].projectHome && typeof m.perTarget[t].projectHome === "object"
                                                  ? {
                                                        enabled: !!m.perTarget[t].projectHome.enabled,
                                                        url: typeof m.perTarget[t].projectHome.url === "string" ? m.perTarget[t].projectHome.url.slice(0, 500) : "",
                                                        brief: typeof m.perTarget[t].projectHome.brief === "string" ? m.perTarget[t].projectHome.brief.slice(0, 900) : "",
                                                    }
                                                  : undefined,
                                      },
                                  ]),
                          )
                        : null
                if (!perTarget || !targets.every((t) => perTarget[t])) {
                    // No complete per-AI plan: never guess and continue whatever tab
                    // is open — that is how phone messages landed in wrong chats.
                    targets.forEach((t) =>
                        relay.send({
                            t: "res",
                            id: m.id,
                            provider: t,
                            to: m.from || undefined,
                            hostId: cfg.hostId,
                            hostName: cfg.hostName,
                            status: "error",
                            text: "",
                            error: "Your phone sent an incomplete request, so nothing was sent. Reload Roundtable on your phone and try again.",
                        }),
                    )
                    return
                }
                startRun(m.prompt, typeof m.shown === "string" ? m.shown : m.prompt, targets, !!m.fresh, {
                    id: m.id,
                    models,
                    mode: MODES.some((x) => x.id === m.mode) ? m.mode : "chat",
                    body: typeof m.body === "string" ? m.body : undefined,
                    threadId: typeof m.threadId === "string" ? m.threadId : "",
                    projectId: typeof m.projectId === "string" ? m.projectId : "",
                    seen: m.seen && typeof m.seen === "object" ? m.seen : {},
                    through: m.through && typeof m.through === "object" ? m.through : {},
                    plannedAt: typeof m.plannedAt === "number" ? m.plannedAt : undefined,
                    kind: typeof m.kind === "string" ? m.kind : "send",
                    remote: true,
                    perTarget,
                })
            } else if (m.t === "stop" && typeof m.id === "string" && NAME[m.provider]) {
                // The phone pressed Stop: forward it to this Mac's Bridge for
                // that run. Only runs this Mac is answering for the phone can
                // be stopped this way, never the Mac's own. The stopped state
                // then flows back to the phone like any other result.
                if (!forMe || !remoteRuns.current.has(m.id)) return
                try {
                    if (portRef.current) portRef.current.postMessage({ type: "stop", jobId: m.id, provider: m.provider })
                } catch (e) {
                    portRef.current = null
                }
                // Same safety net as a local Stop: if the Bridge never confirms,
                // settle this card as stopped (the terminal guard keeps a late
                // done/error from contradicting it). A Fetch again since the
                // Stop cancels this timer — it must not stop the re-read.
                const stopAt = Date.now()
                setTimeout(() => {
                    if ((fetchAtRef.current[m.id + ":" + m.provider] || 0) > stopAt) return
                    updateResult(m.id, m.provider, { status: "stopped", error: undefined })
                }, 8000)
            } else if (m.t === "fetch" && typeof m.id === "string" && NAME[m.provider]) {
                // The phone pressed Fetch again: re-read that chat on this Mac
                // without resending. Like Stop, only for this Mac; unlike Stop,
                // a run this Mac no longer holds (it reloaded since) gets a
                // minimal remote placeholder so the re-read still has somewhere
                // to land and flow back to the phone.
                if (!forMe) return
                const chatUrl = chatLink(typeof m.chatUrl === "string" ? m.chatUrl : "", m.provider)
                if (!chatUrl) return
                const known = runsRef.current.find((r) => r.id === m.id)
                // Never fetch for this Mac's own runs, a provider the run
                // doesn't have, or a card still answering.
                if (known && (!known.remote || !known.results[m.provider] || isBusy(known.results[m.provider].status))) return
                if (typeof m.from === "string") remoteClientRef.current[m.id] = m.from
                remoteRuns.current.add(m.id)
                fetchAtRef.current[m.id + ":" + m.provider] = Date.now()
                const prompt =
                    typeof m.prompt === "string" && m.prompt
                        ? m.prompt
                        : known
                          ? known.prompt || known.shown || ""
                          : ""
                if (!known) {
                    setRuns((prev) =>
                        prev.some((r) => r.id === m.id)
                            ? prev
                            : prev.concat([
                                  {
                                      id: m.id,
                                      prompt,
                                      shown: prompt,
                                      body: prompt,
                                      projectId: typeof m.projectId === "string" ? m.projectId : "",
                                      threadId: typeof m.threadId === "string" ? m.threadId : "",
                                      remote: true,
                                      kind: "send",
                                      at: Date.now(),
                                      targets: [m.provider],
                                      results: {
                                          [m.provider]: { status: "writing", text: "", model: "Auto", chatUrl, heardAt: Date.now() },
                                      },
                                      mode: MODES.some((x) => x.id === m.mode) ? m.mode : "chat",
                                      files: [],
                                  },
                              ]),
                    )
                } else {
                    resetResultForFetch(m.id, m.provider)
                }
                delete sentRef.current[m.id + ":" + m.provider] // force the writing state back to the phone
                if (!newerOrSame(extVersion, "0.14.0")) {
                    updateResult(m.id, m.provider, {
                        status: "error",
                        error: "Update Roundtable Bridge on this Mac to 0.14.0 to fetch again.",
                    })
                    return
                }
                try {
                    if (!portRef.current) throw new Error("no port")
                    portRef.current.postMessage({ type: "fetch", jobId: m.id, provider: m.provider, chatUrl, prompt })
                } catch (e) {
                    portRef.current = null
                    updateResult(m.id, m.provider, {
                        status: "error",
                        error: "Roundtable Bridge isn’t connected on this Mac, so the chat couldn’t be fetched again.",
                    })
                }
            } else if (m.t === "sync" && Array.isArray(m.ids)) {
                if (!forMe) return
                m.ids.forEach((id) => {
                    if (!remoteRuns.current.has(id)) return
                    if (typeof m.from === "string") remoteClientRef.current[id] = m.from
                    Object.keys(sentRef.current).forEach((k) => {
                        if (k.indexOf(id + ":") === 0) delete sentRef.current[k]
                    })
                })
            }
        } else if (connRef.current !== "connected") {
            const forMe = !m.to || m.to === cfg.clientId
            if (m.t === "pong") {
                if (!forMe) return
                noteHost(typeof m.hostId === "string" && m.hostId ? m.hostId : "legacy", typeof m.hostName === "string" ? m.hostName : "Your Mac")
            } else if (m.t === "connRes" && typeof m.id === "string") {
                if (!forMe) return
                const pending = pendingConnRef.current[m.id]
                if (pending) {
                    delete pendingConnRef.current[m.id]
                    pending.resolve(m)
                }
            } else if ((m.t === "ack" || m.t === "res") && typeof m.id === "string") {
                if (!forMe) return
                // Pinned at send time: only the Mac this run was sent to may answer it.
                const pinned = runHostRef.current[m.id]
                if (pinned === "legacy" ? !!m.hostId : pinned && m.hostId !== pinned) return
                if (m.hostId) noteHost(m.hostId, typeof m.hostName === "string" ? m.hostName : undefined)
                ackedRef.current.add(m.id)
                if (m.t === "res" && typeof m.provider === "string" && NAME[m.provider]) {
                    if (m.projectHome) noteProviderHome(m.provider, m.projectHome)
                    if (m.fetching) resetResultForFetch(m.id, m.provider)
                    updateResult(m.id, m.provider, {
                        status: m.status,
                        // Absent/empty text keeps what's on the card (a Fetch
                        // again placeholder on the Mac has no text yet).
                        text: typeof m.text === "string" && m.text ? m.text : undefined,
                        warning: m.warning || undefined,
                        error: m.error || undefined,
                        citations: cleanCitations(m.citations),
                        chatUrl: typeof m.chatUrl === "string" && m.chatUrl ? m.chatUrl : undefined,
                        projectHome: m.projectHome && typeof m.projectHome === "object" ? m.projectHome : undefined,
                        media: Array.isArray(m.media) && m.media.length ? m.media : undefined,
                        heardAt: Date.now(),
                    })
                }
            }
        }
    }
    // Host side: announce this Mac when it starts answering, then every 30s,
    // so the phone can list it and tell when it goes offline.
    useEffect(() => {
        if (!isHost) return
        const announce = () => {
            const relay = relayRef.current
            const cfg = relayCfgRef.current
            if (relay && cfg.hostId) relay.send({ t: "pong", hostId: cfg.hostId, hostName: cfg.hostName })
        }
        announce()
        const timer = setInterval(announce, 3e4)
        return () => clearInterval(timer)
    }, [isHost, relayCfg.hostId, relayCfg.hostName])
    useEffect(() => {
        if (!isHost) return
        const timer = setInterval(() => {
            const relay = relayRef.current
            if (!relay) return
            runsRef.current.forEach((run) => {
                if (!remoteRuns.current.has(run.id)) return
                run.targets.forEach((t) => {
                    const r = run.results[t]
                    if (!r) return
                    const media = (r.media || []).map((x) => ({
                        kind: x.kind,
                        name: x.name || "",
                        url: x.url || "",
                        // Relay messages are small: carry the file itself only
                        // when it fits, otherwise the link/name still reach the phone.
                        data: x.data && x.data.length < 350000 ? x.data : undefined,
                    }))
                    const sig =
                        r.status +
                        ":" +
                        r.text.length +
                        ":" +
                        (r.warning || "") +
                        ":" +
                        (r.error || "") +
                        ":" +
                        (r.chatUrl || "") +
                        ":" +
                        (r.projectHome ? r.projectHome.status + (r.projectHome.url || "") : "") +
                        ":" +
                        (r.citations || []).map((c) => c.url).join(",") +
                        ":" +
                        media.map((x) => x.kind + x.name + x.url + (x.data ? x.data.length : 0)).join(",")
                    const k = run.id + ":" + t
                    if (sentRef.current[k] === sig) return
                    sentRef.current[k] = sig
                    relay.send({
                        t: "res",
                        id: run.id,
                        provider: t,
                        to: remoteClientRef.current[run.id] || undefined,
                        hostId: relayCfgRef.current.hostId,
                        hostName: relayCfgRef.current.hostName,
                        status: r.status,
                        // A Fetch again started on this Mac must reopen the
                        // phone's finished card too, or its terminal guard
                        // would refuse the re-read answer.
                        fetching:
                            r.status === "writing" && Date.now() - (fetchAtRef.current[run.id + ":" + t] || 0) < 10 * 60000
                                ? true
                                : undefined,
                        text: r.text,
                        warning: r.warning,
                        error: r.error,
                        citations: cleanCitations(r.citations),
                        chatUrl: r.chatUrl || undefined,
                        projectHome: r.projectHome || undefined,
                        media: media.length ? media : undefined,
                    })
                })
            })
        }, 1500)
        return () => clearInterval(timer)
    }, [isHost])
    // Phone side: ask which Macs are there, and catch up after a reconnect.
    // Sync goes only to the Mac each busy run was pinned to.
    useEffect(() => {
        if (!isRemote || relayState !== "open") return
        const relay = relayRef.current
        if (!relay) return
        const from = relayCfgRef.current.clientId
        relay.send({ t: "ping", from })
        const byHost = {}
        runsRef.current
            .filter((r) => r.targets.some((t) => isBusy(r.results[t].status)))
            .forEach((r) => {
                const h = runHostRef.current[r.id] || "legacy"
                ;(byHost[h] = byHost[h] || []).push(r.id)
            })
        Object.keys(byHost).forEach((h) => relay.send({ t: "sync", ids: byHost[h], to: h === "legacy" ? undefined : h, from }))
        const timer = setInterval(() => relay.send({ t: "ping", from: relayCfgRef.current.clientId }), 3e4)
        return () => clearInterval(timer)
    }, [isRemote, relayState])
    // An AI is offline when the extension isn't reachable or the AI's site says you're signed out.
    const extDown = !isRemote && conn !== "connected"
    const offline = (id) => extDown || siteState[id] === "signin"
    const offlineWhy = (id) =>
        extDown
            ? conn === "checking"
                ? "Checking for Roundtable Bridge…"
                : "Roundtable Bridge isn’t connected"
            : NAME[id] + " is signed out. Click to open it and sign in."
    const activeTargets = PROVIDERS.map((p) => p.id).filter((id) => selected[id] && !!allowedModels(mode, id) && !offline(id))
    const running = runs.some((r) => r.targets.some((t) => isBusy(r.results[t].status)))
    const hasNew = newerOrSame(extVersion, "0.14.0")
    const reachable = conn === "connected" || (isRemote && relayState === "open" && macOnline)
    const canSend = reachable && !preparing && filesPending === 0 && (!!prompt.trim() || files.length > 0) && activeTargets.length > 0
    // Stops waiting for an answer when its AI tab has gone quiet. Bridge 0.7.0 and later
    // send a sign of life every 20 seconds, so three quiet minutes means it was lost.
    // Older versions send none, so wait for their own 15-minute limit instead.
    useEffect(() => {
        const timer = setInterval(() => {
            const beats = !isRemote && newerOrSame(extVersion, "0.7.0")
            const now = Date.now()
            runsRef.current.forEach((run) => {
                run.targets.forEach((t) => {
                    const r = run.results[t]
                    if (!r || !isBusy(r.status)) return
                    const slow = run.mode === "video" || run.mode === "gif"
                    const limit = beats ? 3 * 60000 : (slow ? 21 : 16) * 60000
                    if (now - (r.heardAt || run.at) < limit) return
                    updateResultIf(run.id, t, r.status, {
                        status: "error",
                        error:
                            "No reply from " +
                            NAME[t] +
                            " in " +
                            Math.round(limit / 60000) +
                            " minutes, so Roundtable stopped waiting. Open the chat on " +
                            NAME[t] +
                            " to see if it answered there.",
                    })
                })
            })
        }, 15000)
        return () => clearInterval(timer)
    }, [extVersion, isRemote, updateResultIf])
    // Checks which AIs are signed in: on connect, every 30 seconds, and when you come back to the tab.
    useEffect(() => {
        if (conn !== "connected" || !newerOrSame(extVersion, "0.6.0")) {
            setSiteState({})
            return
        }
        let alive = true
        let checking = false
        const check = () => {
            if (checking) return
            checking = true
            request({ type: "sites" })
                .then((res) => {
                    if (!alive || !res || !res.ok || !Array.isArray(res.data)) return
                    const next = {}
                    res.data.forEach((s) => (next[s.id] = s.state))
                    setSiteState(next)
                })
                .finally(() => {
                    checking = false
                })
        }
        check()
        const timer = setInterval(check, 30000)
        const onFocus = () => check()
        window.addEventListener("focus", onFocus)
        return () => {
            alive = false
            clearInterval(timer)
            window.removeEventListener("focus", onFocus)
        }
    }, [conn, extVersion, request])
    // Managed AI window (Bridge 0.13.1): read the Bridge's own setting back
    // whenever it connects, so Settings shows the truth, not a guess.
    useEffect(() => {
        if (conn !== "connected" || !hasNew) return
        let alive = true
        request({ type: "managedWindow" }).then((res) => {
            const enabled = res && res.data && typeof res.data.enabled === "boolean" ? res.data.enabled : res && res.enabled
            if (alive && typeof enabled === "boolean") setManagedWin(enabled)
        })
        return () => {
            alive = false
        }
    }, [conn, hasNew, request])
    const setManagedWindow = (value) => {
        setManagedWin(value) // answer at once; the Bridge reply reconciles below
        request({ type: "managedWindow", value }).then((res) => {
            const enabled = res && res.data && typeof res.data.enabled === "boolean" ? res.data.enabled : res && res.enabled
            if (typeof enabled === "boolean") setManagedWin(enabled)
        })
    }
    // Stop one answering AI. A run sent through the relay is stopped on the
    // Mac it was pinned to; anything else goes straight to the local Bridge.
    // The card settles when "stopped" comes back — or after 8 quiet seconds,
    // so Stop never leaves a card spinning (the terminal guard then keeps a
    // late done/error from contradicting the stopped state).
    const stopResult = (run, t) => {
        const key = run.id + ":" + t
        if (stopping[key]) return
        setStopping((m) => ({ ...m, [key]: true }))
        setAnnounce("Stopping " + NAME[t] + "…")
        const host = runHostRef.current[run.id]
        const relay = relayRef.current
        if (host && relay) {
            relay.send({
                t: "stop",
                id: run.id,
                provider: t,
                to: host === "legacy" ? undefined : host,
                from: relayCfgRef.current.clientId,
            })
        } else if (portRef.current) {
            try {
                portRef.current.postMessage({ type: "stop", jobId: run.id, provider: t })
            } catch (e) {
                portRef.current = null
                connect()
            }
        }
        const stopAt = Date.now()
        setTimeout(() => {
            // A Fetch again since this Stop cancels the timer: it must not
            // stop the re-read it knows nothing about.
            if ((fetchAtRef.current[key] || 0) > stopAt) return
            updateResult(run.id, t, { status: "stopped", error: undefined })
        }, 8000)
    }
    // Fetch again: re-read the answer from its chat on the AI's site, without
    // resending the question. Only offered on a finished card that looks
    // wrong (error, a warning, or no text) and has a chat link to re-read.
    // The route is checked before the card resets, so it never sits in
    // "Writing…" with nowhere for the request to go; when there's no route,
    // the card says so instead. Locally it goes to the Bridge port; from the
    // phone it goes over the relay to the Mac the run was pinned to (or the
    // online Mac, for a run restored after a reload with no pin left).
    const fetchAgain = (run, t) => {
        const r = run.results[t]
        const key = run.id + ":" + t
        const link = r && chatLink(r.chatUrl, t)
        if (!r || !isTerminal(r.status) || !link) return
        const note = (text) => {
            setFetchNotes((m) => ({ ...m, [key]: text }))
            setAnnounce(text)
        }
        const prompt = run.prompt || run.shown || run.body || ""
        const pinned = runHostRef.current[run.id]
        const relay = relayRef.current
        const relayHostId = pinned || (effectiveHost && effectiveHost.id)
        const relayHostOnline = !!relayHostId && onlineHosts.some((h) => h.id === relayHostId)
        const local = !!portRef.current && conn === "connected"
        const viaRelay = !local && !!relay && relay.joined && relayState === "open" && relayHostOnline
        if (local && !newerOrSame(extVersion, "0.14.0")) {
            note("Update Roundtable Bridge to 0.14.0 to fetch again.")
            return
        }
        if (!local && !viaRelay) {
            note(
                relayReady
                    ? "Fetch again needs your Mac online through phone relay, or Roundtable Bridge connected here."
                    : "Fetch again needs Roundtable Bridge connected here.",
            )
            return
        }
        setFetchNotes((m) => {
            const next = { ...m }
            delete next[key]
            return next
        })
        setStopping((m) => {
            if (!m[key]) return m
            const next = { ...m }
            delete next[key]
            return next
        })
        resetResultForFetch(run.id, t)
        setAnnounce("Fetching " + NAME[t] + "’s answer again…")
        if (local) {
            try {
                portRef.current.postMessage({ type: "fetch", jobId: run.id, provider: t, chatUrl: link, prompt })
            } catch (e) {
                portRef.current = null
                connect()
                updateResult(run.id, t, {
                    status: "error",
                    error: "Roundtable Bridge disconnected, so the chat couldn’t be fetched again.",
                })
            }
        } else {
            relay
                .send({
                    t: "fetch",
                    id: run.id,
                    provider: t,
                    chatUrl: link,
                    prompt,
                    threadId: run.threadId || "",
                    projectId: run.projectId || "",
                    mode: run.mode || "chat",
                    to: relayHostId === "legacy" ? undefined : relayHostId,
                    from: relayCfgRef.current.clientId,
                })
                .then((ok) => {
                    if (ok) return
                    updateResultIf(run.id, t, "writing", {
                        status: "error",
                        error: "Couldn’t reach your Mac through the relay to fetch again. Check the relay settings and try again.",
                    })
                })
        }
    }
    const openSite = (id) => {
        try {
            if (portRef.current) portRef.current.postMessage({ type: "openSite", provider: id })
        } catch (e) {
            portRef.current = null
            connect()
        }
    }
    const addFiles = async (list) => {
        if (!list) return
        if (isRemote) {
            setFileNote("Files can only be sent from the computer that has the extension.")
            return
        }
        const incoming = Array.from(list)
        setFilesPending((n) => n + 1)
        try {
        const room = MAX_FILES - files.length
        const problems = []
        const added = []
        for (const f of incoming.slice(0, Math.max(room, 0))) {
            if (f.size > MAX_FILE_BYTES) {
                problems.push(f.name + " is over 20 MB.")
                continue
            }
            try {
                added.push({
                    name: f.name,
                    type: f.type,
                    size: f.size,
                    data: await readAsDataUrl(f),
                })
            } catch (e) {
                problems.push("Couldn’t read " + f.name + ".")
            }
        }
        if (incoming.length > room) problems.push("Up to " + MAX_FILES + " files per message.")
        setFileNote(problems.join(" "))
        if (added.length) setFiles((prev) => prev.concat(added).slice(0, MAX_FILES))
        } finally {
            setFilesPending((n) => Math.max(0, n - 1))
        }
    }
    // ---------- Chats and projects ----------
    // Every conversation is a chat. A chat can sit inside a project, which adds a
    // shared log (ROUNDTABLE.md) and a GitHub repo. Each chat keeps its own
    // conversation on each AI's site, so a new chat starts fresh everywhere.
    const project = projects.find((p) => p.id === activeProject) || null
    projectsRef.current = projects
    chatsRef.current = chats
    const chat = chats.find((c) => c.id === activeChat) || null
    const visibleRuns = chat ? runs.filter((r) => r.threadId === chat.id) : []
    const entryCount = (p) => parseEntries((p && p.log) || "").length
    const setProjectsNow = (fn) => {
        // Keeps the ref in step at once, so back-to-back writes see each other.
        projectsRef.current = fn(projectsRef.current)
        setProjects(projectsRef.current)
    }
    const setChatsNow = (fn) => {
        chatsRef.current = fn(chatsRef.current)
        setChats(chatsRef.current)
    }
    const patchChat = (id, fn) => setChatsNow((cs) => cs.map((c) => (c.id === id ? fn(c) : c)))

    // ---------- GitHub sync: chats & media in a private roundtable-data repo ----------
    const savedRunsShape = (list) =>
        (list || [])
            .filter((r) => !r.remote)
            .slice(-80)
            .map((r) => {
                const results = {}
                Object.keys(r.results || {}).forEach((k) => {
                    const v = r.results[k]
                    let base = isBusy(v.status)
                        ? { ...v, status: "error", error: "Roundtable was closed or reloaded before this answer came back." }
                        : v
                    if (base.logging) base = { ...base, logging: false, logError: "Page was closed before this was saved to the log." }
                    // Citations ride along in sync (cleaned, like on load).
                    results[k] = base.media
                        ? {
                              ...base,
                              citations: cleanCitations(base.citations),
                              media: base.media.map((m) => ({
                                  id: m.id,
                                  kind: m.kind,
                                  name: m.name,
                                  url: m.url,
                                  ghPath: m.ghPath || (m.id && m.data ? syncMediaPath(m.id, m.kind, m.name, m.data) : undefined),
                              })),
                          }
                        : { ...base, citations: cleanCitations(base.citations) }
                })
                return { ...r, results }
            })
    const mergeSyncRuns = (local, incoming) => {
        // Most finished copy wins; then the most recently heard from (a Fetch
        // again on another device updates heardAt), then citations/text.
        const score = (r) => {
            const vals = Object.values(r.results || {}).filter((v) => v && typeof v === "object")
            return [
                vals.filter((v) => v.status === "done").length,
                vals.filter((v) => isTerminal(v.status)).length,
                Math.max(r.at || 0, ...vals.map((v) => v.heardAt || 0)),
                vals.reduce((n, v) => n + ((v.citations || []).length || 0), 0),
                vals.reduce((n, v) => n + ((v.text || "").length || 0), 0),
            ]
        }
        const beats = (a, b) => {
            const sa = score(a)
            const sb = score(b)
            for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] > sb[i]
            return false
        }
        const byId = {}
        ;(local || []).forEach((r) => {
            if (r && r.id) byId[r.id] = r
        })
        ;(incoming || []).forEach((raw) => {
            if (!raw || !raw.id) return
            // Synced citations are untrusted like any restored data: clean
            // them before they can reach a card or be saved back out.
            const r = {
                ...raw,
                results: Object.fromEntries(
                    Object.entries(raw.results || {}).map(([t, v]) => [t, v && typeof v === "object" ? { ...v, citations: cleanCitations(v.citations) } : v]),
                ),
            }
            const mine = byId[r.id]
            if (!mine || beats(r, mine)) {
                // Keep any media data already in memory for the winning copy.
                if (mine) {
                    const dataById = {}
                    Object.values(mine.results || {}).forEach((v) => (v.media || []).forEach((m) => m.id && m.data && (dataById[m.id] = m.data)))
                    Object.values(r.results || {}).forEach((v) =>
                        (v.media || []).forEach((m) => {
                            if (m.id && !m.data && dataById[m.id]) m.data = dataById[m.id]
                        }),
                    )
                }
                byId[r.id] = r
            }
        })
        return Object.values(byId).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-80)
    }
    const pullAndMerge = async (repo) => {
        const state = await pullSync(ghToken, repo)
        if (!state) return false
        const tomb = { chats: {}, projects: {}, runs: {} }
        ;["chats", "projects", "runs"].forEach((k) => {
            const a = (deletedRef.current && deletedRef.current[k]) || {}
            const b = (state.deleted && state.deleted[k]) || {}
            Object.keys({ ...a, ...b }).forEach((id) => (tomb[k][id] = Math.max(a[id] || 0, b[id] || 0)))
        })
        setDeleted(tomb)
        deletedRef.current = tomb
        if (Array.isArray(state.projects)) {
            const byId = {}
            projectsRef.current.forEach((x) => (byId[x.id] = x))
            state.projects.forEach((x) => {
                if (!x || !x.id || (tomb.projects[x.id] && tomb.projects[x.id] >= (x.updatedAt || x.createdAt || 0))) return
                if (!byId[x.id] || (x.updatedAt || 0) >= (byId[x.id].updatedAt || 0)) byId[x.id] = x
            })
            const mergedProjects = Object.values(byId).filter((x) => !(tomb.projects[x.id] && tomb.projects[x.id] >= (x.updatedAt || x.createdAt || 0)))
            projectsRef.current = mergedProjects
            setProjects(mergedProjects)
        }
        if (Array.isArray(state.chats))
            setChatsNow((cs) => mergeChats(cs, state.chats).filter((c) => !(tomb.chats[c.id] && tomb.chats[c.id] >= (c.updatedAt || c.createdAt || 0))))
        if (Array.isArray(state.runs)) {
            const merged = mergeSyncRuns(runsRef.current, state.runs).filter((r) => !(tomb.runs[r.id] && tomb.runs[r.id] >= (r.at || 0)))
            runsRef.current = merged
            setRuns(merged)
            syncSkipRef.current = true
            // Fetch media we only have metadata for, into IndexedDB + memory.
            const missing = []
            merged.forEach((r) =>
                Object.values(r.results || {}).forEach((v) =>
                    (v.media || []).forEach((m) => {
                        if (m.id && m.ghPath && !m.data) missing.push(m)
                    }),
                ),
            )
            for (const m of missing) {
                try {
                    const data = await fetchSyncMedia(ghToken, repo, m.ghPath)
                    storeMediaData(m.id, data)
                    setRuns((prev) =>
                        prev.map((r) => ({
                            ...r,
                            results: Object.fromEntries(
                                Object.entries(r.results || {}).map(([k, v]) => [
                                    k,
                                    v.media ? { ...v, media: v.media.map((x) => (x.id === m.id ? { ...x, data } : x)) } : v,
                                ]),
                            ),
                        })),
                    )
                } catch (e) {
                    /* link chip remains as fallback */
                }
            }
        }
        return true
    }
    const doPush = async (repo) => {
        const media = []
        const seen = new Set()
        runsRef.current.forEach((r) =>
            Object.values(r.results || {}).forEach((v) =>
                (v.media || []).forEach((m) => {
                    if (m.id && !seen.has(m.id)) {
                        seen.add(m.id)
                        media.push({ id: m.id, kind: m.kind, name: m.name, data: m.data })
                    }
                }),
            ),
        )
        const needIds = media.filter((m) => !m.data).map((m) => m.id)
        if (needIds.length) {
            const found = await loadMediaData(needIds)
            media.forEach((m) => {
                if (!m.data && found[m.id]) m.data = found[m.id]
            })
        }
        const state = { version: 2, updatedAt: Date.now(), chats: chatsRef.current, projects: projectsRef.current, deleted: deletedRef.current, runs: savedRunsShape(runsRef.current) }
        return pushSync(ghToken, repo, { state, media: media.filter((m) => m.data) })
    }
    const syncNow = async (enable) => {
        if (!ghToken) {
            setSyncNote("Add your GitHub token above first, then turn sync on.")
            return
        }
        if (syncBusyRef.current) return
        syncBusyRef.current = true
        setSyncBusy(true)
        setSyncNote("Syncing…")
        try {
            const repo = syncRepo || (await ensureDataRepo(ghToken))
            if (repo !== syncRepo) setSyncRepo(repo)
            await pullAndMerge(repo)
            const res = await doPush(repo)
            if (enable) setSyncOn(true)
            setSyncNote(
                "Synced to " + repo + " · " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
                    (res.warnings.length ? " · " + res.warnings.join(" ") : ""),
            )
        } catch (e) {
            setSyncNote(e.message || String(e))
        } finally {
            syncBusyRef.current = false
            setSyncBusy(false)
        }
    }
    // On load with sync on: pull + merge once, then push local changes up.
    useEffect(() => {
        if (!loaded || !syncOn || !ghToken || syncPulledRef.current) return
        syncPulledRef.current = true
        syncNow(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loaded, syncOn, ghToken])
    // Auto-push, debounced, once nothing is still answering.
    useEffect(() => {
        if (!loaded || !syncOn || !ghToken) return
        if (syncSkipRef.current) {
            syncSkipRef.current = false
            return
        }
        if (runs.some((r) => (r.targets || []).some((t) => r.results[t] && isBusy(r.results[t].status)))) return
        const timer = setTimeout(() => {
            if (!syncBusyRef.current && syncRepo) {
                syncBusyRef.current = true
                setSyncBusy(true)
                doPush(syncRepo)
                    .then((res) =>
                        setSyncNote(
                            "Synced to " + syncRepo + " · " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
                                (res.warnings.length ? " · " + res.warnings.join(" ") : ""),
                        ),
                    )
                    .catch((e) => setSyncNote(e.message || String(e)))
                    .finally(() => {
                        syncBusyRef.current = false
                        setSyncBusy(false)
                    })
            }
        }, 8000)
        return () => clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loaded, syncOn, ghToken, syncRepo, runs, chats, projects, deleted])
    // Repo writes run one at a time, in order.
    const queue = (job) => {
        logQueue.current = logQueue.current.then(job).catch(() => {})
        return logQueue.current
    }

    // Chats from the first version of projects, and older messages with no chat, move into the chat list once.
    useEffect(() => {
        if (!loaded) return
        const moved = []
        const cleaned = projects.map((p) => {
            if (!Array.isArray(p.threads) || !p.threads.length) return p
            p.threads.forEach((t) => moved.push({ ...t, projectId: p.id }))
            const { threads, ...rest } = p
            return rest
        })
        const loose = runs.filter((r) => !r.threadId)
        if (!moved.length && !loose.length) return
        const extra = []
        const fix = {}
        loose.forEach((r) => {
            const key = r.projectId || ""
            if (!fix[key]) {
                fix[key] = {
                    id: newId(),
                    projectId: key,
                    title: "Earlier messages",
                    createdAt: r.at,
                    site: {},
                    file: chatFilePath("earlier messages", r.at),
                }
                extra.push(fix[key])
            }
        })
        if (moved.length) setProjectsNow(() => cleaned)
        setChatsNow((cs) => moved.concat(extra).concat(cs))
        if (loose.length) setRuns((rs) => rs.map((r) => (r.threadId ? r : { ...r, threadId: fix[r.projectId || ""].id })))
    }, [loaded])

    // What each AI is sent, so every question carries its chat/project context.
    // Resuming the AI's own site chat: it already has what it was sent, so it
    // gets only the project-log entries and chat turns it hasn't seen. Starting
    // fresh on a site: it gets the project log and the chat transcript so far.
    // Attaching files no longer forces a fresh site chat.
    const plan = (body, runMode, targets, hasFiles, proj, ch, opts) => {
        const o = opts || {}
        const history = (o.historyRuns || []).slice().sort((a, b) => (a.at || 0) - (b.at || 0))
        const plannedAt = Date.now()
        const base = MODE_PREFIX[runMode] + body
        const perTarget = {}
        const seen = {}
        const through = {}
        const count = proj ? entryCount(proj) : 0
        const scale = isRemote ? 0.5 : 1 // relay messages are small: halve context from the phone
        const mediaMode = runMode === "image" || runMode === "video" || runMode === "gif"
        const referencesEarlier = /\b(previous|above|earlier|that|same|again|version|it)\b/i.test(body)
        targets.forEach((t) => {
            const site = ch && ch.site ? ch.site[t] : null
            const url = chatLink(site && site.url, t)
            const resume = !!url
            const missing = history.filter((r) => {
                const got = (r.targets || []).includes(t) && r.results && r.results[t] && r.results[t].status === "done"
                if (got) return false
                if (site && site.throughAt && (r.at || 0) <= site.throughAt) return false
                return true
            })
            // Context hygiene (basic, pending Lalitya's contextual logic):
            // resume = only unseen delta; fresh = capped log + concise
            // transcript (other AIs as short outcomes, in chatContext);
            // media = brief only, no transcript/log unless referenced.
            let logCtx = ""
            let transcript = ""
            let contextNote = "Context: current request only"
            // Provider project home: a known Roundtable project on that AI
            // already carries the brief, so the preamble can be shorter.
            // Unknown/first time keeps full context (fallback-safe).
            const homeKnown = providerProjectsOn && !resume && providerHomes[t] && providerHomes[t].status === "project"
            const homeUrlKnown = chatLink(homeUrls[t], t) || (providerHomes[t] && chatLink(providerHomes[t].url, t)) || ""
            if (mediaMode) {
                const brief = proj && proj.brief ? proj.brief.replace(/\s+/g, " ").trim().slice(0, 300) : ""
                if (brief) logCtx = "Project note (background only): " + brief
                if (referencesEarlier && history.length)
                    transcript = chatContext(history.slice(-1), { limit: Math.round(1200 * scale), mode: runMode, forProvider: t })
                contextNote = "Context: " + (transcript ? "last turn + " : "") + (brief ? "project note" : "image brief only")
            } else {
                const seenCount = site && typeof site.seen === "number" ? site.seen : count
                logCtx = proj ? contextFor(proj.log, resume ? seenCount : null, Math.round((resume ? 2500 : homeKnown ? 1500 : 3500) * scale)) : ""
                const transcriptLimit = Math.round((proj ? (resume ? 5000 : homeKnown ? 3000 : 6000) : resume ? 5000 : homeKnown ? 4000 : 8000) * scale)
                transcript = resume
                    ? missing.length
                        ? chatContext(missing, { limit: transcriptLimit, title: ch && ch.title, mode: runMode, delta: true, forProvider: t })
                        : ""
                    : chatContext(history, { limit: transcriptLimit, title: ch && ch.title, mode: runMode, forProvider: t })
                const bits = []
                if (resume) bits.push(site && site.projectHome === "project" ? "in Roundtable project · continuing" : "continuing its chat")
                else if (providerProjectsOn) bits.push("in Roundtable project · fresh")
                if (logCtx) bits.push(proj ? "project log" : "log")
                if (transcript) bits.push((resume ? missing.length : history.length) + " turn" + ((resume ? missing.length : history.length) === 1 ? "" : "s"))
                contextNote = "Context: " + (bits.length ? bits.join(" · ") : "current request only")
            }
            const blocks = [logCtx, transcript].filter(Boolean)
            perTarget[t] = {
                prompt: (blocks.length ? blocks.join("\n\n---\n\n") + "\n\n---\n\n" : "") + base + (proj && !mediaMode ? LOG_ASK : ""),
                chatUrl: resume ? url : "",
                newChat: !resume,
                contextNote,
                projectHome: {
                    enabled: !!providerProjectsOn,
                    url: homeUrlKnown,
                    brief:
                        "Roundtable personal workspace. Answer only the current request. Background context will be labelled; do not merge unrelated items." +
                        (proj && proj.brief ? " Project: " + proj.name + ". " + proj.brief.replace(/\s+/g, " ").trim().slice(0, 500) : ""),
                },
            }
            seen[t] = count
            through[t] = typeof o.throughAt === "number" ? o.throughAt : plannedAt
        })
        const text = targets.length ? perTarget[targets[0]].prompt : base
        return { text, perTarget, seen, through, plannedAt }
    }
    const newChatFor = (projectId, title) => {
        const at = Date.now()
        const c = {
            id: newId(),
            projectId: projectId || "",
            title: title.replace(/\s+/g, " ").trim().slice(0, 60) || "New chat",
            createdAt: at,
            updatedAt: at,
            site: {},
            file: chatFilePath(title, at),
        }
        setChatsNow((cs) => [c].concat(cs))
        setActiveChat(c.id)
        return c
    }
    // A blank chat: nothing on screen, and each AI starts a new chat on its site.
    const startNewChat = (projectId) => {
        setActiveProject(projectId === undefined ? activeProject : projectId || "")
        setActiveChat("")
        setTabFor({})
        setPrompt("")
        setFiles([])
        setFileNote("")
        if (narrow) setNavOpen(false)
    }
    const openChat = (c) => {
        setActiveChat(c.id)
        setActiveProject(c.projectId || "")
        if (narrow) setNavOpen(false)
    }
    const removeChat = (c) => {
        const at = Date.now()
        setDeleted((d) => ({ ...d, chats: { ...d.chats, [c.id]: at }, runs: { ...d.runs, ...Object.fromEntries(runsRef.current.filter((r) => r.threadId === c.id).map((r) => [r.id, at])) } }))
        setChatsNow((cs) => cs.filter((x) => x.id !== c.id))
        setRuns((rs) => rs.filter((r) => r.threadId !== c.id))
        if (activeChat === c.id) setActiveChat("")
        setConfirmRemove("")
    }
    // Saves files you attach in a GitHub project to uploads/.
    const uploadFiles = (proj, list) => {
        const day = dayStamp()
        return list.map((f, i) => {
            const path = "uploads/" + day + "-" + Date.now().toString(36) + i + "-" + safeFileName(f.name)
            const b64 = dataUrlToBase64(f.data)
            if (b64)
                queue(() =>
                    putFile(ghToken, proj.repo, path, b64, "Upload " + f.name).catch((e) =>
                        setFileNote("Couldn’t save " + f.name + " to the project repo: " + (e.message || e)),
                    ),
                )
            return path
        })
    }
    const historyFor = (threadId, beforeAt, exceptId) =>
        runsRef.current
            .filter((r) => r.threadId === threadId && r.id !== exceptId && (beforeAt == null || (r.at || 0) < beforeAt))
            .slice()
            .sort((a, b) => (a.at || 0) - (b.at || 0))
    // A target with an answer still coming and no saved site chat yet: sending
    // now would fork it into a second site chat and lose the first exchange.
    const forkBusy = (ch, targets) =>
        !ch
            ? []
            : targets.filter(
                  (t) =>
                      !chatLink(ch.site && ch.site[t] && ch.site[t].url, t) &&
                      runsRef.current.some(
                          (r) => r.threadId === ch.id && (r.targets || []).includes(t) && r.results[t] && isBusy(r.results[t].status),
                      ),
              )
    const executeSend = async (item) => {
        let ch = chatsRef.current.find((c) => c.id === item.threadId) || item.chat || null
        let proj = ch && ch.projectId ? projectsRef.current.find((x) => x.id === ch.projectId) || null : null
        if (proj && proj.repo && ghToken) {
            // Fresh log before planning, but never hang the composer on GitHub.
            setPreparing(true)
            try {
                await Promise.race([refreshLog(proj, true), new Promise((r) => setTimeout(r, 3000))])
            } catch (e) {}
            setPreparing(false)
            proj = projectsRef.current.find((x) => x.id === proj.id) || proj
            ch = chatsRef.current.find((c) => c.id === item.threadId) || ch
        }
        // Queued sends recompute history at release, so the answer they waited for is included.
        const history = item.kind === "send" ? historyFor(item.threadId) : item.historyRuns || historyFor(item.threadId, item.beforeAt, item.exceptId)
        const p = plan(item.body, item.mode, item.targets, item.files.length > 0, proj, ch, {
            kind: item.kind,
            historyRuns: history,
            throughAt: item.throughAt,
        })
        const paths = proj && proj.repo && ghToken && item.files.length ? uploadFiles(proj, item.files) : []
        if (ch) patchChat(ch.id, (c) => ({ ...c, updatedAt: Date.now() }))
        startRun(p.text, item.shown, item.targets, false, {
            mode: item.mode,
            files: item.files,
            paths,
            body: item.body,
            projectId: proj ? proj.id : item.projectId || "",
            threadId: item.threadId,
            perTarget: p.perTarget,
            seen: p.seen,
            through: p.through,
            plannedAt: p.plannedAt,
            kind: item.kind,
            appendTo: item.appendTo,
        })
        if (item.appendTo) setTabFor((m) => ({ ...m, [item.appendTo]: item.targets[0] }))
    }
    const queueOrSend = (item) => {
        const ch = chatsRef.current.find((c) => c.id === item.threadId) || item.chat || null
        const busy = forkBusy(ch, item.targets)
        if (busy.length) {
            pendingSendsRef.current = pendingSendsRef.current.concat([item])
            setQueuedNote(
                "Queued \u2014 will send when " +
                    busy.map((t) => NAME[t]).join(", ") +
                    (busy.length > 1 ? " finish" : " finishes") +
                    " the first answer, so this chat keeps its context.",
            )
            return true
        }
        executeSend(item)
        return false
    }
    // Release queued sends once their AI's first answer (and site chat) lands.
    useEffect(() => {
        if (!pendingSendsRef.current.length) return
        const ready = []
        const waiting = []
        pendingSendsRef.current.forEach((item) => {
            const ch = chatsRef.current.find((c) => c.id === item.threadId) || item.chat || null
            if (forkBusy(ch, item.targets).length) waiting.push(item)
            else ready.push(item)
        })
        if (!ready.length) return
        pendingSendsRef.current = waiting
        if (!waiting.length) setQueuedNote("")
        ready.forEach((item) => executeSend(item))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [runs])
    const doSend = () => {
        const body = prompt.trim() || "Please look at the attached file" + (files.length > 1 ? "s." : ".")
        const ch = chat || newChatFor(project ? project.id : "", body)
        const item = {
            kind: "send",
            body,
            shown: body,
            mode,
            targets: activeTargets,
            files,
            threadId: ch.id,
            chat: ch,
            projectId: ch.projectId || "",
            historyRuns: historyFor(ch.id),
        }
        queueOrSend(item)
        // Cleared once the send is queued or started; executeSend captured the
        // body/files, and preparing only gates the next send.
        if (promptRef.current === prompt) setPrompt("")
        setFiles([])
        setFileNote("")
        setDedupeAsk(null)
    }
    const send = () => {
        if (!canSend) return
        const body = prompt.trim()
        // Asked before? Only for a real typed question, only against other
        // chats; same-chat follow-ups are exempt inside findDuplicate.
        if (body) {
            const match = findDuplicate(body, runsRef.current, chatsRef.current, chat ? chat.id : "")
            if (match) {
                setDedupeAsk({ match, body })
                return
            }
        }
        doSend()
    }
    const runContext = (run) => {
        const ch = chatsRef.current.find((c) => c.id === run.threadId) || null
        const proj = run.projectId ? projectsRef.current.find((x) => x.id === run.projectId) || null : null
        return { proj, ch }
    }
    // Sends the same message to one more AI and shows its answer as a new tab.
    // It gets the chat as it was before this message, so it has the same context.
    const askAnother = (run, t) => {
        const { ch } = runContext(run)
        queueOrSend({
            kind: "also",
            body: run.body || run.shown,
            shown: run.shown,
            mode: run.mode || "chat",
            targets: [t],
            files: [],
            threadId: run.threadId || "",
            chat: ch,
            projectId: run.projectId || "",
            appendTo: run.id,
            historyRuns: historyFor(run.threadId, run.at, run.id),
            throughAt: run.at,
        })
    }
    const shownText = (run, t) => {
        const r = run.results[t]
        return run.projectId ? splitLogLine(r.text).text : r.text
    }
    const relay = (run, from, to) => {
        const answer = shownText(run, from)
        const text =
            "Here is " +
            NAME[from] +
            "\u2019s answer to this question:\n\n\u201c" +
            (run.body || run.shown) +
            "\u201d\n\n---\n\n" +
            answer +
            "\n\n---\n\nReview it. Point out anything wrong or missing, then give an improved answer."
        const { ch } = runContext(run)
        queueOrSend({
            kind: "review",
            body: text,
            shown: "Review " + NAME[from] + "\u2019s answer \u2192 " + NAME[to],
            mode: "chat",
            targets: [to],
            files: [],
            threadId: run.threadId || "",
            chat: ch,
            projectId: run.projectId || "",
            historyRuns: historyFor(run.threadId, run.at, run.id),
            throughAt: run.at,
        })
    }

    // P1: synthesis — one chosen AI compares the labelled answers.
    const synthesise = (run, to) => {
        const done = run.targets.filter((t) => run.results[t] && run.results[t].status === "done" && shownText(run, t).trim())
        if (done.length < 2) return
        const body =
            "Compare these answers to my question. Say where they agree, where they differ, and which parts are strongest. Do not invent new facts.\n\nQuestion: " +
            (run.body || run.shown) +
            done.map((t) => "\n\n--- " + NAME[t] + " ---\n" + shownText(run, t).slice(0, 2500)).join("")
        const { ch } = runContext(run)
        queueOrSend({ kind: "synthesis", body, shown: "Synthesis · agree / differ", mode: "chat", targets: [to], files: [], threadId: run.threadId || "", chat: ch, projectId: run.projectId || "", appendTo: run.id, historyRuns: [], throughAt: run.at })
    }
    // P1: regenerate keeps the old answer as a version (1/N carousel).
    const regenerate = (run, t) => {
        const r = run.results[t]
        if (!r || isBusy(r.status)) return
        setRuns((prev) => prev.map((x) => x.id !== run.id ? x : { ...x, results: { ...x.results, [t]: { ...r, versions: (r.versions || []).concat([{ text: r.text || "", media: r.media || [], citations: r.citations || [], at: Date.now() }]) } } }))
        setVersionFor((m) => { const n = { ...m }; delete n[run.id + ":" + t]; return n })
        const { ch } = runContext(run)
        queueOrSend({ kind: "regen", body: run.body || run.shown, shown: run.shown, mode: run.mode || "chat", targets: [t], files: [], threadId: run.threadId || "", chat: ch, projectId: run.projectId || "", appendTo: run.id, historyRuns: historyFor(run.threadId, run.at, run.id), throughAt: run.at })
    }
    const followUpChips = (run) => {
        const chips = []
        run.targets.forEach((t) => {
            const text = shownText(run, t) || ""
            text.split("\n").forEach((line) => {
                const q = line.replace(/^[-*#>\s]+/, "").trim()
                if (q.endsWith("?") && q.length > 12 && q.length < 110 && chips.indexOf(q) < 0) chips.push(q)
            })
        })
return chips.slice(0, 2)
    }
    const askAboutSelection = (to) => {
        if (!selection) return
        const run = runsRef.current.find((r) => r.id === selection.runId)
        if (!run) return
        const { ch } = runContext(run)
        queueOrSend({ kind: "selection", body: "About this part of " + NAME[selection.provider] + "'s answer:\n\n\u201c" + selection.text.slice(0, 1500) + "\u201d\n\nExplain it, check it, and improve it if needed.", shown: "Ask " + NAME[to] + " about selected text", mode: "chat", targets: [to], files: [], threadId: run.threadId || "", chat: ch, projectId: run.projectId || "", appendTo: run.id, historyRuns: [], throughAt: run.at })
        setSelection(null)
    }

    // Rewrites chats/<chat>.md in the project's repo from what's on screen.
    const saveTranscript = (proj, ch, latest) => {
        const list = runsRef.current.filter((r) => r.threadId === ch.id).map((r) => (latest && r.id === latest.id ? latest : r))
        const md = chatTranscript({
            project: proj.name,
            title: ch.title,
            startedAt: ch.createdAt,
            runs: list.map((r) => ({
                at: r.at,
                body: r.body,
                shown: r.shown,
                files: r.files,
                answers: r.targets.map((t) => {
                    const x = r.results[t] || {}
                    return {
                        provider: NAME[t],
                        model: x.model,
                        text: x.text ? splitLogLine(x.text).text : "",
                        error: x.status === "error" ? x.error : "",
                        generated: x.generated,
                        chatUrl: chatLink(x.chatUrl, t),
                    }
                }),
            })),
        })
        return putFile(ghToken, proj.repo, ch.file, textToBase64(md), "Chat: " + ch.title)
    }

    // After an answer in a project: adds it to the log, saves what it made to
    // generated/, and updates the chat's file. One write at a time.
    const logAnswer = (run, t, r) => {
        const split = splitLogLine(r.text)
        const outcome =
            split.log ||
            split.text ||
            (r.media && r.media.length
                ? "Made " + r.media.length + " file" + (r.media.length > 1 ? "s" : "") + "."
                : "No text in the reply.")
        const entry = formatEntry({
            at: Date.now(),
            provider: NAME[t],
            model: r.model,
            mode: run.mode,
            asked: run.body || run.shown,
            outcome,
        })
        queue(async () => {
            const proj = projectsRef.current.find((p) => p.id === run.projectId)
            if (!proj) {
                updateResult(run.id, t, { logging: false, logError: "This project isn’t in Roundtable any more." })
                return
            }
            const ch = chatsRef.current.find((x) => x.id === run.threadId) || null
            try {
                let text
                let sha = proj.sha || ""
                let generated = []
                if (proj.repo) {
                    if (!ghToken) throw new Error("Add your GitHub token in Settings to save to " + proj.repo + ".")
                    const res = await appendToRepo(ghToken, proj.repo, entry, newLog(proj.name, proj.brief))
                    text = res.text
                    sha = res.sha
                    const failedFiles = []
                    for (const [i, m] of (r.media || []).entries()) {
                        const b64 = dataUrlToBase64(m.data)
                        if (!b64) continue
                        const path = generatedPath(NAME[t], m, Date.now(), i)
                        try {
                            await putFile(ghToken, proj.repo, path, b64, "Made by " + NAME[t])
                            generated.push(path)
                        } catch (e) {
                            failedFiles.push(m.name || path)
                        }
                    }
                    if (failedFiles.length) throw new Error("The log was saved, but these files could not be saved to the repo: " + failedFiles.join(", "))
                } else {
                    text = appendEntry(proj.log || newLog(proj.name, proj.brief), entry)
                }
                setProjectsNow((ps) => ps.map((p) => (p.id === proj.id ? { ...p, log: text, sha, updatedAt: Date.now() } : p)))
                updateResult(run.id, t, { logging: false, logged: true, generated })
                if (proj.repo && ch) {
                    const latest = { ...run, results: { ...run.results, [t]: { ...r, generated } } }
                    await saveTranscript(proj, ch, latest)
                }
            } catch (e) {
                updateResult(run.id, t, { logging: false, logError: e.message || String(e) })
            }
        })
    }
    useEffect(() => {
        if (!loaded) return
        runs.forEach((run) => {
            run.targets.forEach((t) => {
                const r = run.results[t]
                if (!r) return
                // Remember each AI's chat on its site as soon as we know it
                // (progress, done or error), so the next question resumes it.
                const terminal = isTerminal(r.status)
                if (run.threadId && (terminal || r.chatUrl)) {
                    const key = r.status + ":" + (r.chatUrl || "") + ":" + (r.plannedAt || run.at) + ":" + (r.projectHome ? r.projectHome.status : "")
                    if (r.siteSavedKey !== key) {
                        const url = chatLink(r.chatUrl, t)
                        const planned = r.plannedAt || run.at || 0
                        patchChat(run.threadId, (c) => {
                            const prev = (c.site || {})[t] || {}
                            if (prev.updatedAt && planned < prev.updatedAt) return c // older plan must not overwrite newer
                            const nextUrl = url || prev.url || ""
                            const same = nextUrl === (prev.url || "")
                            const seen =
                                typeof r.seen === "number" ? (same ? Math.max(prev.seen || 0, r.seen) : r.seen) : prev.seen || 0
                            const throughAt =
                                typeof r.throughAt === "number"
                                    ? same
                                        ? Math.max(prev.throughAt || 0, r.throughAt)
                                        : r.throughAt
                                    : prev.throughAt || 0
                            const homeStatus = r.projectHome && r.projectHome.status ? r.projectHome.status : prev.projectHome || ""
                            if (nextUrl === (prev.url || "") && seen === (prev.seen || 0) && throughAt === (prev.throughAt || 0) && homeStatus === (prev.projectHome || ""))
                                return c
                            return {
                                ...c,
                                site: { ...(c.site || {}), [t]: { url: nextUrl, seen, throughAt, updatedAt: planned, projectHome: homeStatus } },
                            }
                        })
                        updateResult(run.id, t, { siteSaved: true, siteSavedKey: key })
                    }
                }
                // The phone that asked logs the answer; a host Mac must not log it too.
                if (r.status === "done" && run.projectId && !run.remote && !r.logged && !r.logging && !r.logError) {
                    updateResult(run.id, t, { logging: true })
                    logAnswer(run, t, r)
                }
            })
        })
    }, [runs, loaded])

    const tokenCheckRef = useRef(0)
    const checkToken = async (tok) => {
        const mine = ++tokenCheckRef.current
        if (!tok) {
            setGhLogin("")
            setGhNote("")
            return
        }
        setGhNote("Checking…")
        try {
            const login = await whoAmI(tok)
            if (tokenCheckRef.current !== mine) return
            setGhLogin(login)
            setGhNote("")
        } catch (e) {
            if (tokenCheckRef.current !== mine) return
            setGhLogin("")
            setGhNote(e.message || String(e))
        }
    }
    // New private repo under your account. If the name is taken, tries name-2, name-3.
    const makeRepo = async (name) => {
        const slug = "roundtable-" + slugify(name)
        for (let i = 1; i <= 3; i++) {
            try {
                return await createRepo(ghToken, i === 1 ? slug : slug + "-" + i, "Roundtable project: " + name)
            } catch (e) {
                if (e.status !== 422 || i === 3) throw e
            }
        }
    }
    const createProject = async () => {
        const name = newProj.name.trim()
        if (!name || projBusy) return
        setProjBusy(true)
        setProjNote("")
        try {
            let repo = ""
            let log = newLog(name, newProj.brief)
            let sha = ""
            if (newProj.repoMode !== "local" && !ghToken)
                throw new Error("Add a GitHub token in Settings first, or choose “This browser only”.")
            if (newProj.repoMode === "new") {
                repo = await makeRepo(name)
                try {
                    await putFile(ghToken, repo, "README.md", textToBase64(repoReadme(name, newProj.brief)), "Start the Roundtable project")
                    sha = await writeLog(ghToken, repo, log, "", "Start the Roundtable project log")
                } catch (e) {
                    throw new Error("The repo " + repo + " was created, but setting it up failed: " + (e.message || e) + " You can point a project at that repo instead of making a new one.")
                }
            } else if (newProj.repoMode === "existing") {
                repo = parseRepo(newProj.existing)
                if (!repo) throw new Error("Write the repository as owner/name, for example " + (ghLogin || "you") + "/my-app.")
                const cur = await readLog(ghToken, repo)
                if (cur.text) {
                    log = cur.text
                    sha = cur.sha
                } else sha = await writeLog(ghToken, repo, log, cur.sha || "", "Start the Roundtable project log")
            }
            const proj = { id: newId(), name, brief: newProj.brief.trim(), repo, log, sha, createdAt: Date.now() }
            setProjectsNow((ps) => [proj].concat(ps))
            startNewChat(proj.id)
            setNewProj({ name: "", brief: "", repoMode: newProj.repoMode, existing: "" })
            setSheet("")
        } catch (e) {
            setProjNote(e.message || String(e))
        }
        setProjBusy(false)
    }
    const refreshLog = async (proj, quiet) => {
        if (!proj.repo || !ghToken) return
        if (!quiet) setProjNote("")
        try {
            const cur = await readLog(ghToken, proj.repo)
            setProjectsNow((ps) => ps.map((p) => (p.id === proj.id ? { ...p, log: cur.text || p.log, sha: cur.sha } : p)))
        } catch (e) {
            if (!quiet) setProjNote(e.message || String(e))
        }
    }
    const moveToGitHub = async (proj) => {
        if (!ghToken || projBusy) return
        setProjBusy(true)
        setProjNote("")
        try {
            const repo = await makeRepo(proj.name)
            await putFile(ghToken, repo, "README.md", textToBase64(repoReadme(proj.name, proj.brief)), "Start the Roundtable project")
            const sha = await writeLog(ghToken, repo, proj.log || newLog(proj.name, proj.brief), "", "Start the Roundtable project log")
            setProjectsNow((ps) => ps.map((p) => (p.id === proj.id ? { ...p, repo, sha } : p)))
        } catch (e) {
            setProjNote(e.message || String(e))
        }
        setProjBusy(false)
    }
    // Takes a project out of Roundtable. Its GitHub repo is left as it is.
    const removeProject = (proj) => {
        const at = Date.now()
        setDeleted((d) => ({ ...d, projects: { ...d.projects, [proj.id]: at }, chats: { ...d.chats, ...Object.fromEntries(chatsRef.current.filter((c) => c.projectId === proj.id).map((c) => [c.id, at])) }, runs: { ...d.runs, ...Object.fromEntries(runsRef.current.filter((r) => r.projectId === proj.id).map((r) => [r.id, at])) } }))
        setProjectsNow((ps) => ps.filter((p) => p.id !== proj.id))
        setRuns((rs) => rs.filter((r) => r.projectId !== proj.id))
        setChatsNow((cs) => cs.filter((c) => c.projectId !== proj.id))
        if (chat && chat.projectId === proj.id) setActiveChat("")
        if (activeProject === proj.id) setActiveProject("")
        setConfirmRemove("")
    }

    // ---------- Connectors ----------
    // The extension opens each site's own connectors page in a background tab and
    // reads the list. It only reads: nothing is connected or removed. From the
    // phone, the check runs on the picked Mac through the relay.
    const canReadConnectors = conn === "connected" && newerOrSame(extVersion, "0.5.0")
    const canCheckConnectors = canReadConnectors || (isRemote && relayState === "open" && !!effectiveHost)
    const applyConnectorResult = (p, res, sourceName) => {
        const data = (res && res.data) || {}
        const items = normaliseConnectors(data.items)
        const note = String(data.note || (res && res.note) || "")
        const finalUrl = String(data.finalUrl || "")
        const signedOut = data.signedIn === false || /\/(login|signin|sign-in)/i.test(finalUrl)
        const scopeMissing = data.scopeFound === false
        const unreadable = p === "muse" && (!res || !res.ok || /not readable|can.t read|cannot read|may not list|no list/i.test(note + " " + ((res && res.error) || "")))
        setConnectors((c) => {
            const prev = c[p] || { items: [], at: 0 }
            const keep = prev.items && prev.items.length ? prev.items : []
            if (res && res.ok && items.length)
                return { ...c, [p]: { items, note, error: "", at: Date.now(), sourceName: sourceName || "", unreadable: false } }
            if (signedOut)
                return {
                    ...c,
                    [p]: {
                        items: keep,
                        note: "",
                        error: "Signed out on " + NAME[p] + " \u2014 open it and sign in, then check again.",
                        at: prev.at || 0,
                        sourceName: prev.sourceName || "",
                        unreadable,
                    },
                }
            if (res && res.ok && !items.length)
                return {
                    ...c,
                    [p]: {
                        items: keep,
                        note: keep.length
                            ? "Couldn\u2019t refresh \u2014 showing the last checked list." + (note ? " " + note : "")
                            : note || (scopeMissing ? "Couldn\u2019t find the connectors list on " + NAME[p] + "\u2019s page." : "No connectors found on the page."),
                        error: "",
                        at: keep.length ? prev.at || 0 : Date.now(),
                        sourceName: keep.length ? prev.sourceName || "" : sourceName || "",
                        unreadable,
                    },
                }
            return {
                ...c,
                [p]: {
                    items: keep,
                    note: keep.length ? "Couldn\u2019t refresh \u2014 showing the last checked list." : "",
                    error: (res && res.error) || note || "Couldn\u2019t read connectors.",
                    at: prev.at || 0,
                    sourceName: prev.sourceName || "",
                    unreadable,
                },
            }
        })
    }
    const checkConnectors = async (p) => {
        if (connBusy[p]) return
        setConnBusy((b) => ({ ...b, [p]: true }))
        try {
            if (canReadConnectors) {
                const res = await request({ type: "listConnectors", provider: p })
                applyConnectorResult(p, res, "")
            } else if (isRemote && relayRef.current && effectiveHostRef.current) {
                const host = effectiveHostRef.current
                const id = newId()
                const res = await new Promise((resolve) => {
                    const timer = setTimeout(() => {
                        delete pendingConnRef.current[id]
                        resolve({ ok: false, error: host.name + " didn\u2019t answer the connectors check." })
                    }, 15e4)
                    pendingConnRef.current[id] = {
                        provider: p,
                        resolve: (m) => {
                            clearTimeout(timer)
                            resolve(m)
                        },
                    }
                    relayRef.current
                        .send({
                            t: "connReq",
                            id,
                            provider: p,
                            to: host.id === "legacy" ? undefined : host.id,
                            from: relayCfgRef.current.clientId,
                        })
                        .then((ok) => {
                            if (!ok) {
                                clearTimeout(timer)
                                delete pendingConnRef.current[id]
                                resolve({ ok: false, error: "Couldn\u2019t reach " + host.name + " through the relay." })
                            }
                        })
                })
                applyConnectorResult(p, res, host.name)
            }
        } catch (e) {
            applyConnectorResult(p, { ok: false, error: (e && e.message) || String(e) }, "")
        } finally {
            setConnBusy((b) => ({ ...b, [p]: false }))
        }
    }
    const checkAllConnectors = async () => {
        for (const p of PROVIDERS) {
            if (connectorsRef.current[p.id] && connectorsRef.current[p.id].unreadable) continue
            await checkConnectors(p.id)
        }
    }
    // Opening the sheet checks anything never checked or over a day old.
    const autoConnRef = useRef(false)
    useEffect(() => {
        if (sheet !== "connectors") {
            autoConnRef.current = false
            return
        }
        if (!canCheckConnectors || autoConnRef.current) return
        autoConnRef.current = true
        ;(async () => {
            for (const p of PROVIDERS) {
                const c = connectorsRef.current[p.id]
                if (c && c.unreadable) continue
                if (!c || !c.at || Date.now() - c.at > 24 * 3600e3) await checkConnectors(p.id)
            }
        })()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sheet, canCheckConnectors])
    // Pick any mix of AIs. Several picked means one reply with a tab for each.
    const toggle = (id) => setSelected((s) => ({ ...s, [id]: !s[id] }))
    keysRef.current = { toggle, offline, allowedModels, mode } // ---------- UI ----------
    const smallBtn = {
        background: C.chip,
        border: "1px solid transparent",
        color: C.muted,
        borderRadius: 999,
        padding: "9px 14px",
        minHeight: 36,
        boxSizing: "border-box",
        justifyContent: "center",
        fontSize: 12,
        fontWeight: 500,
        cursor: "pointer",
        fontFamily: "inherit",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        lineHeight: 1.2,
    }
    const timeAgo = (at) => {
        const m = Math.round((Date.now() - at) / 60000)
        return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"
    }
    const sheetStyle = (w) => ({
        position: "absolute",
        ...(narrow ? { bottom: 8, left: 8 } : { top: 62 }),
        right: narrow ? 8 : 16,
        width: narrow ? "calc(100% - 16px)" : w,
        maxWidth: narrow ? "calc(100% - 16px)" : "calc(100% - 32px)",
        maxHeight: narrow ? "85%" : "calc(100% - 80px)",
        overflowY: "auto",
        background: C.surface,
        border: 0,
        borderRadius: 22,
        padding: 20,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        boxShadow: C.shadowLg,
        zIndex: 12,
        boxSizing: "border-box",
    })
    const helpText = { color: C.muted, fontSize: 12, lineHeight: 1.5 }
    const sheetTitle = (title, extra) => (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <h2 style={{ fontWeight: 600, fontSize: 16, fontFamily: HEAD, letterSpacing: "-0.01em", margin: 0 }}>{title}</h2>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {extra}
                <button className="airt-btn" style={smallBtn} onClick={() => setSheet("")}>
                    Close
                </button>
            </div>
        </div>
    )
    const dot = (color, size = 8) => (
        <span style={{ width: size, height: size, borderRadius: size, background: color, flexShrink: 0, display: "inline-block" }} />
    )

    // One AI's answer inside a run.
    const renderResult = (run, t) => {
        const r = run.results[t]
        if (!r) return null
        const versions = r.versions || []
        const vIdx = versionFor[run.id + ":" + t]
        const viewingOld = typeof vIdx === "number" && versions[vIdx]
        const text = viewingOld ? (run.projectId ? splitLogLine(versions[vIdx].text || "").text : versions[vIdx].text || "") : shownText(run, t)
        const logLine = run.projectId ? splitLogLine(r.text).log : ""
        const link = chatLink(r.chatUrl, t)
        // Fetch again only where a re-read could help: an error, a warning,
        // or a finished card with no text — and only with a chat to re-read.
        const canFetch =
            isTerminal(r.status) && !!link && (r.status === "error" || !!r.warning || (!text.trim() && !(r.media && r.media.length)))
        const fetchNote = fetchNotes[run.id + ":" + t]
        return (
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                <div
                    onMouseUp={() => {
                        const sel = typeof window !== "undefined" && window.getSelection ? String(window.getSelection()).trim() : ""
                        if (sel.length > 3) setSelection({ runId: run.id, provider: t, text: sel })
                        else setSelection(null)
                    }}
                    style={{
                        padding: "14px 16px 10px",
                        fontSize: 15,
                        lineHeight: 1.65,
                        overflowWrap: "anywhere",
                        color: text ? C.text : C.faint,
                    }}
                >
                    {text ? (
                        <AnswerText text={text} />
                    ) : r.status === "error" ? (
                        r.error || "Didn’t finish."
                    ) : r.status === "done" ? (
                        r.media && r.media.length ? (
                            ""
                        ) : (
                            "The reply came back empty. Open the chat on " + NAME[t] + " to check."
                        )
                    ) : r.status === "stopped" ? (
                        r.media && r.media.length ? (
                            ""
                        ) : (
                            "Stopped before any reply came back."
                        )
                    ) : (
                        // Busy with no text yet: footer is the single status
                        // indicator; body stays quiet (no duplicate Block/label).
                        <span aria-hidden="true" style={{ display: "block", minHeight: 27 }} />
                    )}
                </div>
                {text && r.status === "error" && r.error && (
                    <div style={{ padding: "0 16px 8px", fontSize: 12, color: C.red }}>{r.error}</div>
                )}
                {(viewingOld ? versions[vIdx].media : r.media) && (viewingOld ? versions[vIdx].media : r.media).length > 0 && <MediaList media={viewingOld ? versions[vIdx].media : r.media} chatUrl={link} onOpen={setViewing} />}
                {(!r.media || !r.media.some((m) => m.data)) &&
                    Array.isArray(r.generated) &&
                    r.generated.length > 0 &&
                    (() => {
                        const proj = run.projectId ? projects.find((p) => p.id === run.projectId) : null
                        if (!proj || !proj.repo || !ghToken) return null
                        return (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "0 14px 12px" }}>
                                {r.generated.map((path) => {
                                    const name = path.split("/").pop()
                                    return (
                                        <button
                                            key={path}
                                            className="rt-file"
                                            title={"Open " + name}
                                            onClick={() =>
                                                setViewing({ name, load: () => readRepoFile(ghToken, proj.repo, path, guessMime(name)) })
                                            }
                                        >
                                            <FileIcon />
                                            <span>{name}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        )
                    })()}
                {r.warning && <div style={{ padding: "0 16px 8px", fontSize: 12, color: C.muted }}>{r.warning}</div>}
                <CitationsRow citations={viewingOld ? versions[vIdx].citations : r.citations} />
                {fetchNote && isTerminal(r.status) && (
                    <div style={{ padding: "0 16px 8px", fontSize: 12, lineHeight: 1.5, color: C.muted }}>
                        {fetchNote}
                    </div>
                )}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                        padding: "8px 16px 12px",
                        fontSize: 12,
                        color: C.muted,
                    }}
                >
                    <span
                        aria-label={NAME[t] + "’s response"}
                        title={NAME[t] + "’s response"}
                        style={{ display: "inline-flex", alignItems: "center", gap: 7 }}
                    >
                        <AiLogo id={t} size={16} />
                        <span style={{ color: C.text, fontWeight: 550 }}>{r.model && r.model !== "Auto" ? r.model : "Auto"}</span>
                    </span>
                    {r.status === "done" ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: C.muted }}>
                            <Block size={14} state="done" />
                            Done
                        </span>
                    ) : (
                        <span
                            style={{ display: "inline-flex", alignItems: "center", gap: 6, color: r.status === "error" ? C.red : C.muted }}
                        >
                            <Block
                                size={14}
                                state={
                                    r.status === "error"
                                        ? "error"
                                        : isBusy(r.status)
                                          ? text
                                              ? "answering"
                                              : "thinking"
                                          : "idle"
                                }
                            />
                            {STATUS_LABEL[r.status]}
                        </span>
                    )}
                    {(() => {
                        const plain = r.projectHome && r.projectHome.status === "plain"
                        const note = plain ? "plain chat" : (r.contextNote || "").replace(/^Context: /, "").replace(/ · \d+ turns?/, "")
                        return note ? <span style={{ color: C.faint }} title="What context this AI was sent">{"· " + note}</span> : null
                    })()}
                    {run.projectId && r.status === "done" && r.logError && (
                        <span style={{ color: C.muted }}>{"· Not saved to the log: " + r.logError}</span>
                    )}
                    {run.projectId && r.logError && (
                        <button className="rt-act" onClick={() => updateResult(run.id, t, { logError: undefined })} title="Try saving to the project log again" aria-label="Try saving to the project log again">
                            <ActIcon name="refresh" />
                        </button>
                    )}
                    {isBusy(r.status) && (
                        <button
                            className="rt-act"
                            style={{ marginLeft: "auto" }}
                            disabled={!!stopping[run.id + ":" + t]}
                            onClick={() => stopResult(run, t)}
                            title={stopping[run.id + ":" + t] ? "Stopping " + NAME[t] + "…" : "Stop " + NAME[t]}
                            aria-label={"Stop " + NAME[t]}
                        >
                            <ActIcon name="stop" />
                        </button>
                    )}
                </div>
                {isTerminal(r.status) && (!!text || (!!r.media && r.media.length > 0) || !!link || canFetch) && (
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, padding: "2px 12px 10px" }}>
                        {canFetch && (
                            <button
                                className="rt-act"
                                onClick={() => fetchAgain(run, t)}
                                title={"Fetch again — re-read this answer from the chat on " + NAME[t] + ", without sending the question again"}
                                aria-label={"Fetch " + NAME[t] + "’s answer again"}
                            >
                                <ActIcon name="fetch" />
                            </button>
                        )}
                        {link && (
                            <a
                                className="rt-act"
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={"Open chat on " + NAME[t]}
                                aria-label={"Open chat on " + NAME[t]}
                            >
                                <ActIcon name="external" />
                            </a>
                        )}
                        {text && (r.status === "done" || r.status === "stopped") && (
                            <button
                                className="rt-act"
                                onClick={() => copyText(run.id + ":" + t, text)}
                                title={copiedKey === run.id + ":" + t ? "Copied" : "Copy answer"}
                                aria-label={copiedKey === run.id + ":" + t ? "Copied" : "Copy answer"}
                            >
                                <ActIcon name={copiedKey === run.id + ":" + t ? "check" : "copy"} />
                            </button>
                        )}
                        {(r.status === "done" || r.status === "stopped" || r.status === "error") && (
                            <button className="rt-act" onClick={() => regenerate(run, t)} title={"Regenerate — ask " + NAME[t] + " again; this answer is kept as a version"} aria-label={"Regenerate with " + NAME[t]}><ActIcon name="refresh" /></button>
                        )}
                        {versions.length > 0 && (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 2, fontSize: 12, color: C.faint }}>
                                <button className="rt-act" title="Previous version" aria-label="Previous version" onClick={() => setVersionFor((m) => ({ ...m, [run.id + ":" + t]: Math.max(0, (typeof vIdx === "number" ? vIdx : versions.length) - 1) }))}><ActIcon name="chevL" /></button>
                                {(typeof vIdx === "number" ? vIdx + 1 : versions.length + 1) + "/" + (versions.length + 1)}
                                <button className="rt-act" title="Next version" aria-label="Next version" onClick={() => setVersionFor((m) => { const cur = typeof vIdx === "number" ? vIdx : versions.length; const n = { ...m }; if (cur + 1 >= versions.length) delete n[run.id + ":" + t]; else n[run.id + ":" + t] = cur + 1; return n })}><ActIcon name="chevR" /></button>
                            </span>
                        )}
                        {!!text && r.status === "done" && (
                            <button className={"rt-act" + (moreFor[run.id] ? " on" : "")} style={{ marginLeft: "auto" }} aria-expanded={!!moreFor[run.id]} aria-label={moreFor[run.id] ? "Hide analyse options" : "Analyse — review, compare and follow-up options"} onClick={() => setMoreFor((m) => ({ ...m, [run.id]: !m[run.id] }))} title={moreFor[run.id] ? "Less" : "Analyse"}>
                                <ActIcon name="sparkle" />
                            </button>
                        )}
                    </div>
                )}
                {moreFor[run.id] && !!text && r.status === "done" && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", padding: "0 14px 14px" }}>
                        <span style={{ fontSize: 12, color: C.faint, marginRight: 2 }}>Review with</span>
                        {(reachable ? PROVIDERS.filter((p) => p.id !== t && !offline(p.id)) : []).map((p) => (
                            <button key={p.id} className="rt-act" onClick={() => { setMoreFor((m) => ({ ...m, [run.id]: false })); relay(run, t, p.id) }} title={"Ask " + p.name + " to review this answer"} aria-label={"Ask " + p.name + " to review this answer"}>
                                <AiLogo id={p.id} size={15} />
                            </button>
                        ))}
                    </div>
                )}
            </div>
        )
    }

    // A message and its answers. Several answers show as tabs, one per AI.
    const renderRun = (run) => {
        const active = run.targets.indexOf(tabFor[run.id]) >= 0 ? tabFor[run.id] : run.targets[0]
        const others = reachable
            ? PROVIDERS.filter((p) => run.targets.indexOf(p.id) < 0 && !!allowedModels(run.mode || "chat", p.id) && !offline(p.id))
            : []
        const canAsk = !(run.files && run.files.length) && others.length > 0
        const many = run.targets.length > 1
        const busyTargets = run.targets.filter((t) => run.results[t] && isBusy(run.results[t].status))
        const allStopping = busyTargets.length > 0 && busyTargets.every((t) => stopping[run.id + ":" + t])
        const label = [run.mode && run.mode !== "chat" ? (MODES.find((m) => m.id === run.mode) || { label: "" }).label : ""]
            .filter(Boolean)
            .join(" · ")
        return (
            <div key={run.id} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <div
                        style={{
                            maxWidth: narrow ? "88%" : "70%",
                            background: C.accentBg,
                            borderRadius: "20px 20px 6px 20px",
                            padding: "10px 14px",
                            whiteSpace: "pre-wrap",
                            lineHeight: 1.5,
                        }}
                    >
                        {run.shown}
                        {label && <div style={{ marginTop: 6, fontSize: 12, color: C.muted, whiteSpace: "normal" }}>{label}</div>}
                        {run.files && run.files.length > 0 && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8, whiteSpace: "normal" }}>
                                {run.files.map((f, i) => {
                                    const data = (fileDataRef.current[run.id] || [])[i]
                                    const proj = run.projectId ? projects.find((p) => p.id === run.projectId) : null
                                    const load =
                                        !data && f.path && proj && proj.repo && ghToken
                                            ? () => readRepoFile(ghToken, proj.repo, f.path, f.type || guessMime(f.name))
                                            : null
                                    const can = !!data || !!load
                                    return (
                                        <button
                                            key={i}
                                            className="rt-file"
                                            disabled={!can}
                                            title={can ? "Open " + f.name : f.name + " (kept for the visit it was sent in)"}
                                            onClick={() => can && setViewing({ name: f.name, type: f.type, data, load })}
                                            style={{ cursor: can ? "pointer" : "default", opacity: can ? 1 : 0.7 }}
                                        >
                                            <FileIcon />
                                            <span>{f.name}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </div>
                <div style={{ background: C.surface, borderRadius: 22, minWidth: 0, overflow: "hidden", boxShadow: C.shadow }}>
                    {many && (
                        <div
                            role="tablist"
                            className="airt-scroll airt-noscroll"
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "6px 8px",
                                background: "transparent",
                                overflowX: "auto",
                            }}
                        >
                            {many &&
                                run.targets.map((t) => {
                                    const r = run.results[t]
                                    const on = t === active
                                    return (
                                        <button
                                            key={t}
                                            className="rt-tab"
                                            role="tab"
                                            id={"rt-tab-" + run.id + "-" + t}
                                            aria-selected={on}
                                            aria-controls={"rt-panel-" + run.id}
                                            tabIndex={on ? 0 : -1}
                                            aria-label={NAME[t] + (r && r.model && r.model !== "Auto" ? ", " + r.model : "")}
                                            title={NAME[t]}
                                            onClick={() => setTabFor((m) => ({ ...m, [run.id]: t }))}
                                            onKeyDown={(e) => {
                                                const idx = run.targets.indexOf(t)
                                                let next = null
                                                if (e.key === "ArrowRight") next = run.targets[(idx + 1) % run.targets.length]
                                                else if (e.key === "ArrowLeft")
                                                    next = run.targets[(idx - 1 + run.targets.length) % run.targets.length]
                                                else if (e.key === "Home") next = run.targets[0]
                                                else if (e.key === "End") next = run.targets[run.targets.length - 1]
                                                if (next) {
                                                    e.preventDefault()
                                                    setTabFor((m) => ({ ...m, [run.id]: next }))
                                                    const el = document.getElementById("rt-tab-" + run.id + "-" + next)
                                                    if (el) el.focus()
                                                }
                                            }}
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 7,
                                                minHeight: 36,
                                                boxSizing: "border-box",
                                                background: on ? C.raised : "transparent",
                                                color: on ? C.text : C.muted,
                                                border: 0,
                                                borderRadius: 999,
                                                padding: "8px 12px",
                                                font: "inherit",
                                                fontSize: 13,
                                                fontWeight: 550,
                                                cursor: "pointer",
                                                flexShrink: 0,
                                            }}
                                        >
                                            <AiLogo id={t} size={16} />
                                            <span>{r && r.model && r.model !== "Auto" ? NAME[t] + " · " + r.model : NAME[t]}</span>
                                            {r && !on && isBusy(r.status) && <Block size={12} state="thinking" />}
                                            {r && !on && r.status === "error" && <Block size={12} state="error" />}
                                        </button>
                                    )
                                })}
                            {many && !narrow && (
                                <button className={"rt-act" + (compareFor[run.id] ? " on" : "")} style={{ marginLeft: "auto" }} aria-pressed={!!compareFor[run.id]} aria-label="Compare answers side by side" onClick={() => setCompareFor((m) => ({ ...m, [run.id]: !m[run.id] }))} title="Compare — answers side by side">
                                    <ActIcon name="columns" />
                                </button>
                            )}
                            {canAsk && (
                                <span style={{ display: "inline-flex", alignItems: "center", gap: 2, marginLeft: many && !narrow ? 2 : "auto", flexShrink: 0 }} title="Also ask">
                                    <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 18, color: C.accentSoft }}><ActIcon name="plus" /></span>
                                    {others.map((p) => (
                                        <button
                                            key={p.id}
                                            className="rt-act"
                                            onClick={() => askAnother(run, p.id)}
                                            title={"Also ask " + p.name + " — its answer opens as a new tab"}
                                            aria-label={"Ask " + p.name + " the same thing"}
                                        >
                                            <AiLogo id={p.id} size={15} />
                                        </button>
                                    ))}
                                </span>
                            )}
                            {busyTargets.length > 1 && (
                                <button
                                    className="rt-act"
                                    style={{ marginLeft: canAsk ? 2 : "auto" }}
                                    disabled={allStopping}
                                    onClick={() => busyTargets.forEach((t) => stopResult(run, t))}
                                    title={allStopping ? "Stopping all…" : "Stop all"}
                                    aria-label="Stop all answering AIs"
                                >
                                    <ActIcon name="stop" />
                                </button>
                            )}
                        </div>
                    )}
                    {many && compareFor[run.id] && !narrow ? (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
                            {run.targets.map((t) => (
                                <div key={t} style={{ minWidth: 0 }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 16px 0", fontSize: 13, fontWeight: 600 }}><AiLogo id={t} size={16} />{NAME[t]}</div>
                                    {renderResult(run, t)}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div role={many ? "tabpanel" : undefined} id={"rt-panel-" + run.id} aria-labelledby={many ? "rt-tab-" + run.id + "-" + active : undefined}>
                            {renderResult(run, active)}
                        </div>
                    )}
                    {(() => {
                        const doneTargets = run.targets.filter((t) => run.results[t] && run.results[t].status === "done" && shownText(run, t).trim())
                        const allTerminal = run.targets.every((t) => run.results[t] && isTerminal(run.results[t].status))
                        if (!allTerminal || !moreFor[run.id]) return null
                        return (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", padding: "0 14px 14px" }}>
                                {doneTargets.length >= 2 && (
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                                        <span style={{ fontSize: 12, color: C.faint, marginRight: 2 }}>Agree / differ via</span>
                                        {doneTargets.filter((t) => !offline(t)).map((t) => (
                                            <button key={t} className="rt-act" onClick={() => { setMoreFor((m) => ({ ...m, [run.id]: false })); synthesise(run, t) }} title={"Ask " + NAME[t] + " where these answers agree and differ"} aria-label={"Synthesis by " + NAME[t]}><AiLogo id={t} size={15} /></button>
                                        ))}
                                    </span>
                                )}
                                {!many && canAsk && (
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                                        <span style={{ fontSize: 12, color: C.faint, marginRight: 2 }}>Also ask</span>
                                        {others.map((p) => (
                                            <button key={p.id} className="rt-act" onClick={() => { setMoreFor((m) => ({ ...m, [run.id]: false })); askAnother(run, p.id) }} title={"Ask " + p.name + " the same thing"} aria-label={"Ask " + p.name + " the same thing"}><AiLogo id={p.id} size={15} /></button>
                                        ))}
                                    </span>
                                )}
                                {doneTargets.length >= 1 && followUpChips(run).map((q) => (
                                    <button key={q} className="airt-btn" style={{ ...smallBtn, borderRadius: 999 }} onClick={() => { setMoreFor((m) => ({ ...m, [run.id]: false })); setPrompt(q); if (composerRef.current) composerRef.current.focus() }} title="Use as follow-up">{q}</button>
                                ))}
                            </div>
                        )
                    })()}
                    {selection && selection.runId === run.id && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", padding: "0 14px 14px" }}>
                            <span style={{ fontSize: 12, color: C.muted }}>Ask about selection</span>
                            {PROVIDERS.filter((x) => x.id !== selection.provider && !offline(x.id)).map((x) => (
                                <button key={x.id} className="rt-act" onClick={() => askAboutSelection(x.id)} title={"Ask " + x.name + " about the selected text"} aria-label={"Ask " + x.name + " about selected text"}><AiLogo id={x.id} size={15} /></button>
                            ))}
                            <button className="rt-act" title="Quote in follow-up" aria-label="Quote selection in follow-up" onClick={() => { setPrompt("\u201c" + selection.text.slice(0, 300) + "\u201d\n\n"); setSelection(null); if (composerRef.current) composerRef.current.focus() }}><ActIcon name="quote" /></button>
                            <button className="rt-act" title="Dismiss" aria-label="Dismiss selection options" onClick={() => setSelection(null)}><ActIcon name="x" /></button>
                        </div>
                    )}
                </div>
            </div>
        )
    }

    // The open project: its name, its log and its repo. Its chats are in the side list.
    const renderProjectBar = () => {
        const n = entryCount(project)
        const count = chats.filter((c) => c.projectId === project.id).length
        return (
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    padding: "14px 16px",
                    borderRadius: 20,
                    background: C.surface,
                    boxShadow: C.shadow,
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
                        <span style={{ fontWeight: 650 }}>{project.name}</span>
                        <span style={{ color: C.faint, fontSize: 12 }}>
                            {(project.repo ? project.repo : "Saved in this browser only") +
                                " · " +
                                count +
                                (count === 1 ? " chat · " : " chats · ") +
                                n +
                                (n === 1 ? " log entry" : " log entries")}
                        </span>
                    </div>
                    <button className="airt-btn" style={smallBtn} onClick={() => setSheet("log")}>
                        View log
                    </button>
                    {project.repo && (
                        <a
                            className="airt-btn"
                            style={{ ...smallBtn, textDecoration: "none" }}
                            href={"https://github.com/" + project.repo}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Chats, uploads, generated files and the log"
                        >
                            Open repo
                        </a>
                    )}
                </div>
                {!chat && (
                    <div style={helpText}>
                        {"New chat in “" +
                            project.name +
                            "”. Whichever AI you ask is given the project log, so it knows what’s been done. " +
                            (project.repo
                                ? "The chat, your uploads and anything the AIs make are saved to the repo."
                                : "Add a GitHub token in Settings and move the project to GitHub to keep chats and files in a repo.")}
                    </div>
                )}
            </div>
        )
    }

    const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "")
    const toggleNav = () => (narrow ? setNavOpen((v) => !v) : setNavCollapsed((v) => !v))
    const toggleRef = useRef(toggleNav)
    toggleRef.current = toggleNav
    useEffect(() => {
        if (typeof document === "undefined") return
        const bg = theme === "light" ? "#F6F5FB" : "#0C0B14"
        document.documentElement.style.background = bg
        document.body.style.background = bg
        const meta = document.querySelector("meta[name=theme-color]")
        if (meta) meta.setAttribute("content", bg)
    }, [theme])
    useEffect(() => {
        const prevent = (e) => {
            if (e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0) e.preventDefault()
        }
        const onKey = (e) => {
            if (e.key !== "Escape") return
            if (viewingRef.current) return // the file viewer handles its own Escape
            if (sheetRef2.current) setSheet("")
            else if (settingsOpenRef.current) setShowSettings(false)
            else if (navOpenRef.current) setNavOpen(false)
        }
        window.addEventListener("dragover", prevent)
        window.addEventListener("drop", prevent)
        window.addEventListener("keydown", onKey)
        return () => {
            window.removeEventListener("dragover", prevent)
            window.removeEventListener("drop", prevent)
            window.removeEventListener("keydown", onKey)
        }
    }, [])
    // Keyboard: Cmd/Ctrl+B side list, Cmd/Ctrl+K or "/" focus the composer,
    // Alt/Option+1-4 pick an AI. Typing in a field is never hijacked.
    useEffect(() => {
        const onKey = (e) => {
            const tag = e.target && e.target.tagName
            const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)
            if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === "b" || e.key === "B")) {
                e.preventDefault()
                toggleRef.current()
            } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === "k" || e.key === "K")) {
                e.preventDefault()
                if (composerRef.current) composerRef.current.focus()
            } else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault()
                if (composerRef.current) composerRef.current.focus()
            } else if (e.altKey && !e.metaKey && !e.ctrlKey && ["1", "2", "3", "4"].includes(e.key)) {
                const k = keysRef.current
                const provider = PROVIDERS[Number(e.key) - 1]
                if (provider && k.toggle && k.allowedModels && k.allowedModels(k.mode, provider.id) && !k.offline(provider.id)) {
                    e.preventDefault()
                    k.toggle(provider.id)
                }
            }
        }
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [])
    // The side list: New chat, chats outside projects, then each project with its chats.
    const renderSideNav = () => {
        const byRecent = (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)
        const q = chatSearch.trim().toLowerCase()
        const matches = (c) => !q || c.title.toLowerCase().includes(q) || runs.some((r) => r.threadId === c.id && ((r.body || r.shown || "").toLowerCase().includes(q) || Object.values(r.results || {}).some((v) => (v.text || "").toLowerCase().includes(q))))
        const loose = chats.filter((c) => (!c.projectId || !projects.some((p) => p.id === c.projectId)) && matches(c)).sort(byRecent)
        const busyChat = (c) => runs.some((r) => r.threadId === c.id && r.targets.some((t) => r.results[t] && isBusy(r.results[t].status)))
        const row = (c) => {
            const on = chat && chat.id === c.id
            const asking = confirmRemove === "chat:" + c.id
            return (
                <div
                    key={c.id}
                    className="airt-row"
                    title={c.title}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                        minHeight: 40,
                        boxSizing: "border-box",
                        padding: "2px 4px 2px 10px",
                        borderRadius: 9,
                        cursor: "pointer",
                        background: on ? C.raised : "transparent",
                        color: on ? C.text : C.muted,
                        fontSize: 13,
                        position: "relative",
                    }}
                >
                    {on && (
                        <span
                            style={{
                                position: "absolute",
                                left: 0,
                                top: 8,
                                bottom: 8,
                                width: 2,
                                borderRadius: 2,
                                background: C.accentSoft,
                            }}
                        />
                    )}
                    {renaming && renaming.id === c.id ? (
                        <input
                            autoFocus
                            value={renaming.value}
                            aria-label="Rename chat"
                            onChange={(e) => setRenaming({ id: c.id, value: e.target.value })}
                            onBlur={() => { const v = renaming.value.trim(); if (v) patchChat(c.id, (x) => ({ ...x, title: v.slice(0, 80), updatedAt: Date.now() })); setRenaming(null) }}
                            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setRenaming(null) }}
                            style={{ flex: 1, minWidth: 0, background: C.surface, border: 0, borderRadius: 7, color: C.text, font: "inherit", padding: "6px 8px", outline: "none" }}
                        />
                    ) : (
                    <button
                        onClick={() => openChat(c)}
                        onDoubleClick={() => setRenaming({ id: c.id, value: c.title })}
                        aria-current={on ? "page" : undefined}
                        style={{
                            flex: 1,
                            minWidth: 0,
                            minHeight: 36,
                            textAlign: "left",
                            background: "transparent",
                            border: 0,
                            color: "inherit",
                            font: "inherit",
                            cursor: "pointer",
                            padding: "6px 4px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {c.title}
                    </button>
                    )}
                    <button className="airt-x" onClick={(e) => { e.stopPropagation(); patchChat(c.id, (x) => ({ ...x, pinned: !x.pinned, updatedAt: Date.now() })) }} aria-label={(c.pinned ? "Unpin " : "Pin ") + c.title} title={c.pinned ? "Unpin chat" : "Pin chat"} style={{ background: "transparent", border: 0, color: c.pinned ? C.accentSoft : C.faint, cursor: "pointer", width: 44, height: 36, flexShrink: 0, padding: 0, fontSize: 11, opacity: c.pinned || on ? 1 : 0 }}>{c.pinned ? "Pinned" : "Pin"}</button>
                    {busyChat(c) && <Block size={12} state="thinking" />}
                    {asking ? (
                        <button
                            className="airt-btn"
                            onClick={(e) => {
                                e.stopPropagation()
                                removeChat(c)
                            }}
                            onKeyDown={(e) => e.stopPropagation()}
                            style={{ ...smallBtn, color: C.red, borderColor: "rgba(255,107,91,.4)" }}
                        >
                            Delete
                        </button>
                    ) : (
                        <button
                            className="airt-x"
                            onClick={(e) => {
                                e.stopPropagation()
                                setConfirmRemove("chat:" + c.id)
                            }}
                            onKeyDown={(e) => e.stopPropagation()}
                            aria-label={"Delete chat " + c.title}
                            title="Delete chat"
                            style={{
                                background: "transparent",
                                border: 0,
                                color: C.faint,
                                cursor: "pointer",
                                width: 36,
                                height: 36,
                                flexShrink: 0,
                                padding: 0,
                                fontSize: 16,
                                lineHeight: 1,
                                opacity: on ? 1 : 0,
                            }}
                        >
                            ×
                        </button>
                    )}
                </div>
            )
        }
        const groupHead = (label, onAdd, addLabel, extra) => (
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "14px 6px 6px 10px" }}>
                <span
                    style={{
                        flex: 1,
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: ".06em",
                        textTransform: "uppercase",
                        color: C.faint,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }}
                >
                    {label}
                </span>
                {extra}
                {onAdd && (
                    <button
                        className="airt-btn"
                        onClick={onAdd}
                        aria-label={addLabel}
                        title={addLabel}
                        style={{
                            background: "transparent",
                            border: 0,
                            color: C.faint,
                            cursor: "pointer",
                            fontSize: 16,
                            lineHeight: 1,
                            width: 36,
                            height: 36,
                            padding: 0,
                        }}
                    >
                        +
                    </button>
                )}
            </div>
        )
        return (
            <nav
                aria-label="Chats"
                className="airt-scroll"
                style={{
                    width: narrow ? "min(300px, 86%)" : 264,
                    flexShrink: 0,
                    display: "flex",
                    flexDirection: "column",
                    background: C.side,
                    overflowY: "auto",
                    padding: "12px 8px",
                    boxSizing: "border-box",
                    ...(narrow
                        ? {
                              position: "absolute",
                              top: 0,
                              bottom: 0,
                              left: 0,
                              zIndex: 9,
                              boxShadow: C.shadowLg,
                              borderRadius: "0 22px 22px 0",
                          }
                        : {}),
                }}
            >
                {narrow && (
                    <button
                        className="airt-btn"
                        style={{ ...smallBtn, alignSelf: "flex-end", marginBottom: 8 }}
                        onClick={() => setNavOpen(false)}
                        aria-label="Close chats list"
                    >
                        Close
                    </button>
                )}
                <button
                    onClick={() => startNewChat()}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        minHeight: 44,
                        padding: "10px 12px",
                        borderRadius: 11,
                        border: 0,
                        background: !chat ? C.accentBg : C.chip,
                        color: C.text,
                        font: "inherit",
                        fontWeight: 600,
                        cursor: "pointer",
                    }}
                >
                    <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        aria-hidden="true"
                    >
                        <path d="M12 5v14M5 12h14" />
                    </svg>
                    {project ? "New chat in " + project.name : "New chat"}
                </button>
                <input value={chatSearch} onChange={(e) => setChatSearch(e.target.value)} placeholder="Search chats" aria-label="Search chats" style={{ margin: "10px 2px 0", background: C.surface, border: 0, borderRadius: 10, color: C.text, font: "inherit", fontSize: 13, padding: "9px 12px", outline: "none", boxSizing: "border-box", width: "calc(100% - 4px)" }} />
                {groupHead("Chats", () => startNewChat(""), "New chat outside a project")}
                {loose.length === 0 && <div style={{ padding: "2px 10px", fontSize: 12, color: C.faint }}>{q ? "No chats match" : "No chats yet"}</div>}
                {loose.map(row)}
                {groupHead(
                    "Projects",
                    null,
                    "",
                    <button
                        className="airt-btn"
                        onClick={() => {
                            setShowSettings(false)
                            setNavOpen(false)
                            setSheet((v) => (v === "projects" ? "" : "projects"))
                        }}
                        style={{
                            background: "transparent",
                            border: 0,
                            color: C.faint,
                            cursor: "pointer",
                            fontSize: 11,
                            minHeight: 36,
                            padding: "6px 8px",
                            fontFamily: "inherit",
                        }}
                    >
                        Manage
                    </button>,
                )}
                {projects.length === 0 && (
                    <button
                        className="airt-btn"
                        onClick={() => {
                            setNavOpen(false)
                            setSheet("projects")
                        }}
                        style={{ ...smallBtn, margin: "2px 8px", justifyContent: "center" }}
                    >
                        + New project
                    </button>
                )}
                {projects.map((p) => {
                    const list = chats.filter((c) => c.projectId === p.id && matches(c)).sort(byRecent)
                    const here = project && project.id === p.id
                    return (
                        <div key={p.id} style={{ display: "flex", flexDirection: "column", marginBottom: 4 }}>
                            <button
                                className="airt-row"
                                onClick={() => startNewChat(p.id)}
                                aria-current={here ? "page" : undefined}
                                title={"New chat in " + p.name}
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 8,
                                    width: "100%",
                                    minHeight: 40,
                                    boxSizing: "border-box",
                                    textAlign: "left",
                                    border: 0,
                                    background: "transparent",
                                    font: "inherit",
                                    padding: "6px 8px 6px 10px",
                                    borderRadius: 9,
                                    cursor: "pointer",
                                    color: here ? C.text : C.muted,
                                    fontWeight: 600,
                                    fontSize: 13,
                                }}
                            >
                                <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke={here ? C.accentSoft : "currentColor"}
                                    strokeWidth="2"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                                </svg>
                                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {p.name}
                                </span>
                                <span style={{ color: C.faint, fontSize: 15, lineHeight: 1 }} aria-hidden="true">
                                    +
                                </span>
                            </button>
                            <div style={{ display: "flex", flexDirection: "column", paddingLeft: 14 }}>{list.map(row)}</div>
                        </div>
                    )
                })}
                <div style={{ flex: 1 }} />
                <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 8px 4px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div
                            role="radiogroup"
                            aria-label="Appearance"
                            style={{ display: "flex", padding: 2, borderRadius: 999, background: C.chip }}
                        >
                            {[
                                [
                                    "light",
                                    "Light",
                                    "M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
                                ],
                                ["dark", "Dark", "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"],
                            ].map(([id, label, d]) => (
                                <button
                                    key={id}
                                    role="radio"
                                    aria-checked={theme === id}
                                    aria-pressed={theme === id}
                                    aria-label={label}
                                    title={label}
                                    onClick={() => setTheme(id)}
                                    style={{
                                        display: "grid",
                                        placeItems: "center",
                                        width: 40,
                                        height: 36,
                                        border: 0,
                                        borderRadius: 999,
                                        background: theme === id ? "var(--rt-seg)" : "transparent",
                                        boxShadow: theme === id ? C.shadow : "none",
                                        color: theme === id ? C.text : C.faint,
                                        cursor: "pointer",
                                        padding: 0,
                                    }}
                                >
                                    <svg
                                        width="14"
                                        height="14"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                    >
                                        <path d={d} />
                                    </svg>
                                </button>
                            ))}
                        </div>
                        <span className="rt-info" tabIndex={0} role="button" aria-label="About the AI logos">
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="9" />
                                <path d="M12 11v5M12 8h.01" />
                            </svg>
                            <span className="rt-info-tip" role="tooltip">
                                AI logos belong to their owners and are shown only to tell the AIs apart.
                            </span>
                        </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: C.muted, whiteSpace: "nowrap" }}>
                        {"Designed with "}
                        <svg
                            width="11"
                            height="11"
                            viewBox="0 0 24 24"
                            aria-label="love"
                            role="img"
                            style={{ verticalAlign: "-1px", fill: "#6E55F5" }}
                        >
                            <path d="M12 21.4 10.6 20C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.5L12 21.4z" />
                        </svg>
                        {" by "}
                        <span style={{ color: C.text, fontWeight: 650 }}>Lalitya Krishnan</span>
                    </div>
                    <div
                        style={{ fontSize: 11, color: C.faint }}
                        title={extVersion ? "Roundtable Bridge " + extVersion : "Roundtable Bridge not connected"}
                    >
                        {"© 2026 · Build " + BUILD}
                    </div>
                </div>
            </nav>
        )
    }

    const renderGitHubSettings = () => (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid " + C.border, paddingTop: 16 }}>
            <div>
                <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: C.faint, marginBottom: 6 }}>GitHub</div>
                <div style={helpText}>
                    Projects keep their log in a GitHub repository. Paste a token so Roundtable can make a private repo for each new project
                    and save the log there. It stays in this browser. A{" "}
                    <a
                        href="https://github.com/settings/tokens/new?scopes=repo&description=Roundtable"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: C.muted }}
                    >
                        classic token with the “repo” scope
                    </a>{" "}
                    works, or a fine-grained token for all repositories with Administration and Contents set to read and write.
                </div>
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                GitHub token
                <input
                    className="airt-input"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={ghToken}
                onChange={(e) => {
                    setGhToken(e.target.value.trim())
                    setGhLogin("")
                    setGhNote("")
                }}
                onBlur={(e) => checkToken(e.target.value.trim())}
                    placeholder="GitHub token (ghp_… or github_pat_…)"
                    style={inputStyle}
                />
            </label>
            <div style={{ fontSize: 12, color: ghLogin ? C.accentSoft : ghNote && ghNote !== "Checking…" ? C.red : C.faint }}>
                {ghLogin
                    ? "Signed in to GitHub as @" + ghLogin
                    : ghNote || (ghToken ? "Click outside the box to check it" : "No token yet")}
            </div>
            <div style={{ borderTop: "1px solid " + C.border, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 550, color: C.text }}>Sync chats &amp; media to GitHub</div>
                    <button
                        className="airt-btn"
                        style={{
                            ...smallBtn,
                            background: syncOn ? C.accentBg : C.chip,
                            color: syncOn ? C.accentInk : C.muted,
                            opacity: syncBusy ? 0.6 : 1,
                        }}
                        disabled={syncBusy}
                        aria-pressed={syncOn}
                        onClick={() => {
                            if (syncOn) {
                                setSyncOn(false)
                                setSyncNote("Sync off. Your data stays in " + (syncRepo || "the private repo") + " and in this browser.")
                            } else syncNow(true)
                        }}
                    >
                        {syncBusy ? "Syncing…" : syncOn ? "On" : "Turn on"}
                    </button>
                </div>
                <div style={helpText}>
                    Keeps chats, answers and generated pictures/videos in a private repo
                    {syncRepo ? " (" + syncRepo + ")" : " (roundtable-data)"} under your GitHub account, so they survive reloads and
                    show up on your other devices. Media over 25 MB stays in this browser only.
                </div>
                {syncOn && (
                    <div>
                        <button className="airt-btn" style={{ ...smallBtn, opacity: syncBusy ? 0.6 : 1 }} disabled={syncBusy} onClick={() => syncNow(false)}>
                            Sync now
                        </button>
                    </div>
                )}
                {syncNote && (
                    <div style={{ fontSize: 12, color: syncNote.startsWith("Synced") || syncNote.startsWith("Sync off") ? C.accentSoft : syncNote === "Syncing…" ? C.faint : C.red }} role="status">
                        {syncNote}
                    </div>
                )}
            </div>
        </div>
    )

    const dialogWrap = (label, close, node) => (
        <>
            <div
                onClick={close}
                aria-hidden="true"
                style={{ position: "absolute", inset: 0, zIndex: 11, background: narrow ? "rgba(5,4,10,.45)" : "transparent" }}
            />
            <div ref={sheetRef} style={{ display: "contents" }} data-dialog={label}>
                {node}
            </div>
        </>
    )
    const renderProjectsSheet = () => (
        <div style={sheetStyle(440)} className="airt-scroll" role="dialog" aria-label="Projects">
            {sheetTitle("Projects")}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {[{ id: "", name: "No project", none: true }].concat(projects).map((p) => {
                    const on = (project ? project.id : "") === p.id
                    return (
                        <div
                            key={p.id || "none"}
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 10px",
                                borderRadius: 10,
                                border: "1px solid " + (on ? C.borderStrong : C.border),
                                background: on ? C.raised : "transparent",
                            }}
                        >
                            <button
                                onClick={() => {
                                    startNewChat(p.id)
                                    setConfirmRemove("")
                                    setSheet("")
                                }}
                                style={{
                                    flex: 1,
                                    minWidth: 0,
                                    textAlign: "left",
                                    background: "transparent",
                                    border: 0,
                                    color: "inherit",
                                    font: "inherit",
                                    cursor: "pointer",
                                    padding: 0,
                                }}
                            >
                                <div style={{ fontWeight: 600, color: on ? C.text : C.muted }}>{p.name}</div>
                                <div
                                    style={{
                                        fontSize: 12,
                                        color: C.faint,
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                    }}
                                >
                                    {p.none
                                        ? "Plain chats, no log"
                                        : (p.repo || "This browser only") +
                                          " · " +
                                          entryCount(p) +
                                          (entryCount(p) === 1 ? " entry" : " entries")}
                                </div>
                            </button>
                            {!p.none && !p.repo && ghToken && (
                                <button
                                    className="airt-btn"
                                    style={smallBtn}
                                    disabled={projBusy}
                                    onClick={() => moveToGitHub(p)}
                                    title="Make a private repo for it and save the log there"
                                >
                                    Move to GitHub
                                </button>
                            )}
                            {!p.none &&
                                (confirmRemove === p.id ? (
                                    <button className="airt-btn" style={{ ...smallBtn, color: C.red }} onClick={() => removeProject(p)}>
                                        Remove?
                                    </button>
                                ) : (
                                    <button
                                        className="airt-btn"
                                        style={smallBtn}
                                        onClick={() => setConfirmRemove(p.id)}
                                        title={
                                            p.repo
                                                ? "Take it out of Roundtable. The GitHub repo stays as it is."
                                                : "Take it out of Roundtable"
                                        }
                                    >
                                        Remove
                                    </button>
                                ))}
                        </div>
                    )
                })}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid " + C.border, paddingTop: 14 }}>
                <h3 style={{ fontWeight: 650, fontSize: 14, margin: 0 }}>New project</h3>
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                    Project name
                    <input
                        className="airt-input"
                        autoComplete="off"
                        value={newProj.name}
                    onChange={(e) => setNewProj((v) => ({ ...v, name: e.target.value }))}
                        placeholder="Name, for example Portfolio copy"
                        style={inputStyle}
                    />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                    What it’s for (optional)
                    <textarea
                    className="airt-input"
                    value={newProj.brief}
                    onChange={(e) => setNewProj((v) => ({ ...v, brief: e.target.value }))}
                    rows={3}
                        placeholder="Goal, audience, links"
                        style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
                    />
                </label>
                <div role="radiogroup" aria-label="Where the log is kept" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {[
                        [
                            "new",
                            "New private GitHub repo",
                            ghLogin
                                ? "Made under @" + ghLogin + ", named roundtable-" + slugify(newProj.name || "name")
                                : "Needs a GitHub token in Settings",
                        ],
                        ["existing", "A repo I already have", "Adds " + LOG_FILE + " to it"],
                        ["local", "This browser only", "You can move it to GitHub later"],
                    ].map(([id, title, sub]) => (
                        <label key={id} style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer", minHeight: 40, padding: "6px 0", boxSizing: "border-box" }}>
                            <input
                                type="radio"
                                name="airt-repo-mode"
                                checked={newProj.repoMode === id}
                                onChange={() => setNewProj((v) => ({ ...v, repoMode: id }))}
                                style={{ marginTop: 3 }}
                            />
                            <span>
                                <span style={{ fontSize: 13 }}>{title}</span>
                                <span style={{ display: "block", fontSize: 12, color: C.faint }}>{sub}</span>
                            </span>
                        </label>
                    ))}
                </div>
                {newProj.repoMode === "existing" && (
                    <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                        Existing repository
                        <input
                            className="airt-input"
                            autoComplete="off"
                            spellCheck={false}
                            value={newProj.existing}
                        onChange={(e) => setNewProj((v) => ({ ...v, existing: e.target.value }))}
                            placeholder="owner/repository"
                            style={inputStyle}
                        />
                    </label>
                )}
                {projNote && <div style={{ fontSize: 12, color: C.red }}>{projNote}</div>}
                <button
                    onClick={createProject}
                    disabled={!newProj.name.trim() || projBusy}
                    style={{
                        background: newProj.name.trim() && !projBusy ? C.accent : C.raised,
                        color: newProj.name.trim() && !projBusy ? "#FFFFFF" : C.faint,
                        border: 0,
                        borderRadius: 10,
                        minHeight: 40,
                        padding: "10px 16px",
                        fontWeight: 650,
                        fontFamily: "inherit",
                        cursor: newProj.name.trim() && !projBusy ? "pointer" : "default",
                        alignSelf: "flex-start",
                    }}
                >
                    {projBusy ? "Working…" : "Create project"}
                </button>
            </div>
        </div>
    )

    const renderLogSheet = () =>
        project && (
            <div style={sheetStyle(560)} className="airt-scroll" role="dialog" aria-label="Project log">
                {sheetTitle(
                    "Project log",
                    project.repo && ghToken ? (
                        <button className="airt-btn" style={smallBtn} onClick={() => refreshLog(project)}>
                            Refresh
                        </button>
                    ) : null,
                )}
                <div style={helpText}>
                    {"Every AI you use in “" +
                        project.name +
                        "” is given this log. " +
                        (project.repo
                            ? "It’s " + LOG_FILE + " in " + project.repo + ", and you can edit it there."
                            : "It’s kept in this browser.")}
                </div>
                {projNote && <div style={{ fontSize: 12, color: C.red }}>{projNote}</div>}
                <pre
                    style={{
                        margin: 0,
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                        background: C.bg,
                        border: "1px solid " + C.border,
                        borderRadius: 10,
                        padding: 12,
                        fontSize: 12,
                        lineHeight: 1.55,
                        color: C.text,
                        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                    }}
                >
                    {project.log}
                </pre>
            </div>
        )

    const renderHostPicker = () => {
        const known = Object.keys(hosts)
            .map((id) => ({ id, name: hosts[id].name || "Your Mac", online: Date.now() - (hosts[id].lastSeen || 0) < 75e3 }))
            .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name))
        if (!known.length) return null
        return (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {known.map((h) => {
                    const picked = relayCfg.relayPick === h.id
                    const using = effectiveHost && effectiveHost.id === h.id
                    return (
                        <button
                            key={h.id}
                            className="airt-btn"
                            style={{
                                ...smallBtn,
                                justifyContent: "flex-start",
                                width: "100%",
                                boxSizing: "border-box",
                                minHeight: 44,
                                padding: "10px 12px",
                                fontSize: 13,
                                color: h.online ? C.text : C.faint,
                                border: "1px solid " + (picked ? "rgba(159,144,255,.55)" : C.border),
                                background: picked ? C.accentBg : C.chip,
                            }}
                            onClick={() => setRelayCfg((c) => ({ ...c, relayPick: h.id }))}
                        >
                            {dot(h.online ? C.accentSoft : C.faint, 8)}
                            <span style={{ flex: 1, textAlign: "left" }}>{h.name}</span>
                            <span style={{ fontSize: 12, color: C.faint }}>
                                {using ? "Using this Mac" : picked ? (h.online ? "Picked" : "Picked \u00b7 offline") : h.online ? "Online" : "Offline"}
                            </span>
                        </button>
                    )
                })}
            </div>
        )
    }
    const renderConnectorsSheet = () => (
        <div style={sheetStyle(480)} className="airt-scroll" role="dialog" aria-label="Connectors">
            {sheetTitle(
                "Connectors",
                canCheckConnectors ? (
                    <button
                        className="airt-btn"
                        style={smallBtn}
                        onClick={checkAllConnectors}
                        disabled={PROVIDERS.some((p) => connBusy[p.id])}
                    >
                        Check all
                    </button>
                ) : null,
            )}
            <div style={helpText}>
                The apps each AI can use on your accounts. Roundtable opens each site\u2019s own connectors page in a background tab and reads
                the list. It only reads: it never connects or removes anything.
                {isRemote && effectiveHost
                    ? " From your phone, checks run on " + effectiveHost.name + "."
                    : !canCheckConnectors &&
                      (conn === "connected"
                          ? " Update Roundtable Bridge to 0.14.0 to check them from here."
                          : " Connect Roundtable Bridge, or wait for your Mac, to check them from here.")}
            </div>
            {PROVIDERS.map((p) => {
                const c = connectors[p.id]
                const busy = !!connBusy[p.id]
                const items = c ? c.items || [] : []
                const groups = [
                    ["Connected", items.filter((i) => i.state === "on")],
                    ["On the site", items.filter((i) => i.state === "listed")],
                    ["Available", items.filter((i) => i.state === "off")],
                ]
                return (
                    <div
                        key={p.id}
                        style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid " + C.border, paddingTop: 12 }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <AiLogo id={p.id} size={18} />
                            <h3 style={{ fontWeight: 600, fontSize: 14, margin: 0, flex: 1 }}>{p.name}</h3>
                            {c && c.at ? (
                                <span style={{ fontSize: 12, color: C.faint }}>
                                    {(isRemote ? "Last checked on " + (c.sourceName || (effectiveHost && effectiveHost.name) || "your Mac") + " \u00b7 " : "") +
                                        timeAgo(c.at)}
                                </span>
                            ) : (
                                <span style={{ fontSize: 12, color: C.faint }}>Not checked yet</span>
                            )}
                            <a
                                className="airt-btn"
                                style={{ ...smallBtn, textDecoration: "none" }}
                                href={CONNECTOR_PAGES[p.id]}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                Manage
                            </a>
                            {canCheckConnectors && (
                                <button
                                    className="airt-btn"
                                    style={smallBtn}
                                    disabled={busy || !!(c && c.unreadable)}
                                    title={c && c.unreadable ? "Muse\u2019s website doesn\u2019t show a readable connectors list" : ""}
                                    onClick={() => checkConnectors(p.id)}
                                >
                                    {busy ? "Checking\u2026" : c && c.unreadable ? "Not readable" : c && c.at ? "Check again" : "Check"}
                                </button>
                            )}
                        </div>
                        {groups.map(
                            ([label, list]) =>
                                list.length > 0 && (
                                    <div key={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".04em", color: C.faint, textTransform: "uppercase" }}>
                                            {label + " \u00b7 " + list.length}
                                        </div>
                                        {label === "On the site" && (
                                            <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.5 }}>
                                                Shown on the site’s list, but Roundtable couldn’t tell if each is switched on.
                                            </div>
                                        )}
                                        {label === "Available" ? (
                                            <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.5 }}>
                                                {list
                                                    .slice(0, 12)
                                                    .map((i) => i.name)
                                                    .join(", ") + (list.length > 12 ? ", and " + (list.length - 12) + " more" : "")}
                                            </div>
                                        ) : (
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                                {list.map((i) => (
                                                    <span
                                                        key={i.name}
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 6,
                                                            fontSize: 12,
                                                            padding: "4px 9px",
                                                            borderRadius: 999,
                                                            border: "1px solid " + C.borderStrong,
                                                            background: C.raised,
                                                            color: label === "On the site" ? C.muted : C.text,
                                                        }}
                                                    >
                                                        {i.state === "on" && dot(C.accentSoft, 6)}
                                                        {i.name}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ),
                        )}
                        {c && c.at > 0 && !items.length && !c.error && !c.note && (
                            <div style={{ fontSize: 12, color: C.faint }}>No connectors found.</div>
                        )}
                        {c && (c.error || c.note) && <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>{c.error || c.note}</div>}
                        <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.5 }}>{CONNECTOR_HOW[p.id]}</div>
                    </div>
                )
            })}
        </div>
    )

    const renderSheets = () =>
        sheet === "projects"
            ? dialogWrap("Projects", () => setSheet(""), renderProjectsSheet())
            : sheet === "connectors"
              ? dialogWrap("Connectors", () => setSheet(""), renderConnectorsSheet())
              : sheet === "log"
                ? dialogWrap("Project log", () => setSheet(""), renderLogSheet())
                : null

    const connLabel = isRemote
        ? relayState === "error"
            ? "Relay settings problem"
            : relayState !== "open"
              ? "Connecting to your Mac…"
            : effectiveHost
              ? "Via " +
                effectiveHost.name +
                (pickedHost && relayCfg.relayPick !== effectiveHost.id ? " \u00b7 " + pickedHost.name + " offline" : "")
              : pickedHost
                ? "Waiting for " + pickedHost.name + "\u2026"
                : "Mac offline"
        : conn === "connected"
          ? isHost
              ? "Connected \xb7 phone relay on"
              : "Connected"
          : conn === "checking"
            ? "Checking…"
            : conn === "denied"
              ? "Blocked by extension"
              : "Extension not found"
    const connColor = isRemote
        ? relayState === "open" && macOnline
            ? C.accentSoft
            : relayState === "error"
              ? C.red
              : C.faint
        : conn === "connected"
          ? C.accentSoft
          : conn === "denied"
            ? C.red
            : conn === "checking"
              ? C.muted
              : C.faint
    return (
        <div
            ref={rootRef}
            className="rt-root"
            data-theme={theme}
            style={{
                ...style,
                position: "relative",
                width: "100%",
                height: "100%",
                minHeight: "min(560px, 100%)",
                display: "flex",
                flexDirection: "column",
                background: C.bg,
                color: C.text,
                fontFamily: "'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
                fontSize: 14,
                overflow: "hidden",
            }}
        >
            <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
                <defs>
                    <filter id="rt-goo" x="-30%" y="-30%" width="160%" height="160%">
                        <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="blur" />
                        <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
                    </filter>
                </defs>
            </svg>
            <style>
                {THEME_VARS +
                    VIEWER_CSS +
                    BRAND_CSS +
                    ".airt-btn{transition:border-color .15s ease,color .15s ease,background .15s ease}" +
                    "@media (max-width:640px){.airt-btn{min-height:40px !important}}" +
                    ".airt-noscroll{scrollbar-width:none}.airt-noscroll::-webkit-scrollbar{display:none}" +
                    ".rt-info{position:relative;display:grid;place-items:center;width:40px;height:40px;margin:-7px;border-radius:999px;color:var(--rt-faint);cursor:default}.rt-info:hover,.rt-info:focus-visible{color:var(--rt-text);background:var(--rt-chip)}" +
                    ".rt-info-tip{position:absolute;right:0;bottom:calc(100% + 8px);width:200px;font-size:11.5px;line-height:1.45;color:var(--rt-text);background:var(--rt-surface);box-shadow:var(--rt-shadow-lg);border-radius:12px;padding:9px 11px;opacity:0;pointer-events:none;transition:opacity .15s;z-index:30}" +
                    ".rt-info:hover .rt-info-tip,.rt-info:focus-visible .rt-info-tip{opacity:1}" +
                    // Messages fade and blur as they scroll under the input bar, instead of stopping at a line.
                    ".rt-dock{position:relative;z-index:2}" +
                    // Composer edge is light, not a stroke: a soft Iris beam
                    // travels slowly around the border (masked conic gradient,
                    // blurred so it glows rather than outlines), over the
                    // breathing glow shadow. Focus/drag/working only raise the
                    // beam's opacity — never a hard ring. The angle is a
                    // registered custom property so it can animate; where
                    // @property is unsupported the beam rests and the glow
                    // pulse still carries the edge.
                    "@property --rt-beam-angle{syntax:'<angle>';initial-value:0deg;inherits:false}" +
                    ".rt-composer{position:relative;isolation:isolate;--beam:.3;box-shadow:var(--rt-glow);transition:box-shadow .3s ease;animation:rt-glow 4.8s ease-in-out infinite}" +
                    ".rt-root[data-theme=light] .rt-composer{--beam-scale:.7}" +
                    ".rt-composer::before{content:'';position:absolute;inset:-3px;border-radius:29px;padding:3px;pointer-events:none;opacity:calc(var(--beam)*var(--beam-scale,1));transition:opacity .35s ease;filter:blur(1.5px);background:conic-gradient(from var(--rt-beam-angle) at 50% 50%,transparent 0deg,transparent 34deg,rgba(63,43,181,.55) 62deg,rgba(110,85,245,.8) 84deg,rgba(159,144,255,.95) 100deg,rgba(210,203,255,1) 112deg,rgba(159,144,255,.7) 126deg,rgba(110,85,245,.35) 146deg,transparent 172deg,transparent 360deg);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;animation:rt-beam 9s linear infinite}" +
                    ".rt-composer:focus-within{--beam:.95;box-shadow:var(--rt-glow-on)}" +
                    ".rt-composer.rt-working{--beam:.62}.rt-composer.rt-working::before{animation-duration:5.5s}" +
                    ".rt-composer:focus-within::before{animation-duration:7s}" +
                    ".rt-composer.rt-drag{--beam:1;box-shadow:var(--rt-glow-on);animation:none}" +
                    "@keyframes rt-beam{to{--rt-beam-angle:360deg}}" +
                    "@keyframes rt-glow{0%,100%{box-shadow:var(--rt-glow)}50%{box-shadow:var(--rt-glow-on)}}" +
                    "@media (prefers-reduced-motion: reduce){.rt-root *,.rt-root *::before,.rt-root *::after{animation:none !important;transition:none !important}.rt-composer::before{opacity:calc(var(--beam)*var(--beam-scale,1)*.4);background:linear-gradient(120deg,rgba(210,203,255,.55),rgba(110,85,245,.4),rgba(210,203,255,.55))}.rt-composer:focus-within{box-shadow:var(--rt-glow-on)}}" +
                    ".rt-dock::before{content:'';position:absolute;left:0;right:0;top:-56px;height:56px;pointer-events:none;background:linear-gradient(to bottom,transparent,var(--rt-bg) 85%);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);-webkit-mask-image:linear-gradient(to bottom,transparent,#000 70%);mask-image:linear-gradient(to bottom,transparent,#000 70%)}" +
                    ".rt-dock::after{content:'';position:absolute;left:0;right:0;top:0;bottom:0;z-index:-1;pointer-events:none;background:var(--rt-bg)}" +
                    ".rt-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}" +
                    ".rt-round{width:36px;height:36px;flex-shrink:0;border:0;border-radius:999px;background:var(--rt-chip);color:var(--rt-muted);display:grid;place-items:center;cursor:pointer;transition:background .15s,color .15s}" +
                    ".rt-round:hover{background:var(--rt-chip2);color:var(--rt-text)}.rt-round:disabled{opacity:.4;cursor:default}" +
                    ".rt-mode{position:relative;display:inline-flex;align-items:center;gap:5px;height:36px;padding:0 11px;border-radius:999px;background:var(--rt-chip);color:var(--rt-muted);font-size:13px;font-weight:550;flex-shrink:0;cursor:pointer}" +
                    ".rt-mode:hover{background:var(--rt-chip2);color:var(--rt-text)}" +
                    ".rt-mode select,.rt-model select{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:16px}" +
                    ".rt-pick{position:relative;display:inline-flex;align-items:center;height:34px;padding:0 8px 0 4px;border-radius:999px;flex-shrink:0;transition:background .15s}.rt-pick:hover{background:var(--rt-chip)}.rt-pick.on:hover{background:var(--rt-accent-bg)}" +
                    ".rt-pick>button{width:30px;height:34px;border:0;border-radius:999px;background:transparent;display:grid;place-items:center;cursor:pointer;padding:0}" +
                    ".rt-pick>button img{opacity:.42;filter:grayscale(1);transition:opacity .15s,filter .15s,transform .15s}" +
                    ".rt-pick:hover>button img{opacity:.8}" +
                    ".rt-pick.on{background:var(--rt-accent-bg)}.rt-pick.on>button img{opacity:1;filter:none}" +
                    ".rt-pick.off>button{cursor:default}.rt-pick.off>button img{opacity:.22}" +
                    ".rt-model{position:relative;display:inline-flex;align-items:center;gap:2px;height:34px;padding:0 1px;color:var(--rt-muted);font-size:12px;font-weight:550}.rt-model svg{opacity:.55}" +
                    ".rt-send{width:44px;height:44px;margin:-3px;flex-shrink:0;border:0;border-radius:999px;display:grid;place-items:center;background:radial-gradient(circle at center,var(--rt-chip2) 0 19px,transparent 19.5px);color:var(--rt-faint);cursor:default;transition:background .15s,box-shadow .15s,transform .1s}" +
                    ".rt-send.ready{background:radial-gradient(circle at center,#6E55F5 0 19px,transparent 19.5px);color:#fff;cursor:pointer;filter:drop-shadow(0 6px 10px rgba(110,85,245,.38))}.rt-send.ready:hover{background:radial-gradient(circle at center,#7C66FF 0 19px,transparent 19.5px)}.rt-send.ready:active{transform:scale(.96)}" +
                    ".airt-logo-btn{position:relative;display:grid;place-items:center;width:44px;height:44px;margin:-11px;padding:0;border:0;border-radius:10px;background:transparent;cursor:pointer}" +
                    ".rt-morph{overflow:visible;display:block}.rt-morph circle{transform-box:fill-box;transform-origin:center;transition:transform .32s cubic-bezier(.34,1.4,.5,1)}" +
                    ".airt-logo-btn:hover .m1,.airt-logo-btn:focus-visible .m1{transform:translate(-7px,-7px) scale(.82)}" +
                    ".airt-logo-btn:hover .m2,.airt-logo-btn:focus-visible .m2{transform:translate(7px,-7px) scale(.82)}" +
                    ".airt-logo-btn:hover .m3,.airt-logo-btn:focus-visible .m3{transform:translate(7px,7px) scale(.82)}" +
                    ".airt-logo-btn:hover .m4,.airt-logo-btn:focus-visible .m4{transform:translate(-7px,7px) scale(.82)}" +
                    ".airt-tip{position:absolute;left:0;top:calc(100% + 8px);white-space:nowrap;font-size:12px;font-weight:500;color:var(--rt-text);background:var(--rt-surface);border:0;border-radius:10px;box-shadow:var(--rt-shadow-lg);padding:6px 9px;opacity:0;pointer-events:none;transition:opacity .15s ease .25s;z-index:20}" +
                    ".airt-logo-btn:hover .airt-tip,.airt-logo-btn:focus-visible .airt-tip{opacity:1}" +

                    ".airt-row:hover{background:var(--rt-raised) !important}.airt-row:hover .airt-x,.airt-row:focus-within .airt-x{opacity:1 !important}@media (max-width:640px){.airt-x{opacity:.4 !important}}" +
                    ".airt-btn:focus-visible,.airt-row:focus-visible,button:focus-visible,a:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--rt-accent-soft);outline-offset:2px}.rt-mode:focus-within{outline:none;border-radius:999px;background:var(--rt-accent-bg)}.rt-mode button:focus-visible,.rt-pick button:focus-visible{outline:none}.rt-pick:focus-within{outline:none;background:var(--rt-accent-bg)}.rt-pick>button:focus-visible{outline:none}.rt-tab:focus-visible,[role=tab]:focus-visible{outline:none;background:var(--rt-accent-bg)}.airt-btn:focus-visible{outline:none;background:var(--rt-accent-bg)}" +
                    ".airt-scroll::-webkit-scrollbar{width:10px}.airt-scroll::-webkit-scrollbar-thumb{background:var(--rt-line);border-radius:10px;border:3px solid var(--rt-bg)}" +
                    ".airt-select{appearance:none;-webkit-appearance:none;background-color:var(--rt-chip);color:var(--rt-text);border:1px solid transparent;border-radius:999px;padding:4px 22px 4px 10px;font:inherit;font-size:12px;cursor:pointer;background-image:linear-gradient(45deg,transparent 50%,var(--rt-muted) 50%),linear-gradient(135deg,var(--rt-muted) 50%,transparent 50%);background-position:calc(100% - 11px) 50%,calc(100% - 7px) 50%;background-size:4px 4px;background-repeat:no-repeat}.airt-select option{background:var(--rt-surface);color:var(--rt-text)}" +
                    ".airt-select:disabled{opacity:.4;cursor:default}" +
                    ".airt-input:focus{outline:2px solid var(--rt-accent-soft);outline-offset:1px;border-color:transparent !important}textarea.airt-input:focus{outline:none}" +
                    ".airt-btn:hover{background:var(--rt-chip2) !important;color:var(--rt-text) !important}" +
                    ".rt-act{width:30px;height:30px;min-height:30px;flex-shrink:0;display:grid;place-items:center;padding:0;border:0;border-radius:999px;background:transparent;color:var(--rt-accent-soft);cursor:pointer;text-decoration:none;transition:background .15s ease,color .15s ease,transform .1s ease}" +
                    ".rt-act:hover{background:var(--rt-accent-bg);color:var(--rt-accent-ink)}.rt-act:active{transform:scale(.94)}" +
                    ".rt-act:focus-visible{outline:none;background:var(--rt-accent-bg);color:var(--rt-accent-ink)}" +
                    ".rt-act.on{background:var(--rt-accent-bg);color:var(--rt-accent-ink)}.rt-act:disabled{opacity:.45;cursor:default}"}
            </style>
            <div className="rt-sr" role="status" aria-live="polite">
                {announce}
            </div>
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: narrow ? "10px 12px" : "12px 20px",
                    height: narrow ? 54 : 60,
                    boxSizing: "border-box",
                    flexShrink: 0,
                    gap: 10,
                }}
            >
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                    }}
                >
                    {(() => {
                        const shown = narrow ? navOpen : !navCollapsed
                        const label = shown ? "Hide chats" : "Show chats"
                        return (
                            <button
                                className="airt-logo-btn"
                                onClick={toggleNav}
                                aria-label={label}
                                aria-expanded={shown}
                                aria-keyshortcuts="Meta+B Control+B"
                            >
                                {/* The header mark only moves for the side list (on hover); work in progress shows by each answer. */}
                                <svg className="rt-morph" viewBox="0 0 100 100" width="22" height="22" aria-hidden="true">
                                    {BLOCK_POS.map(([x, y], i) => (
                                        <circle key={i} className={"m" + (i + 1)} cx={x} cy={y} r="19" fill={IRIS[i]} />
                                    ))}
                                </svg>
                                <span className="airt-tip" role="tooltip">
                                    {label}
                                    <span style={{ color: C.faint, marginLeft: 8 }}>{isMac ? "⌘B" : "Ctrl+B"}</span>
                                </span>
                            </button>
                        )
                    })()}
                    {!narrow && (
                        <div
                            style={{
                                fontSize: 18,
                                fontWeight: 600,
                                fontFamily: HEAD,
                                letterSpacing: "-0.03em",
                            }}
                        >
                            Roundtable
                        </div>
                    )}
                </div>
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: narrow ? 6 : 10,
                        minWidth: 0,
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            fontSize: 12,
                            color: C.muted,
                            padding: narrow ? "6px 8px" : "6px 10px",
                            background: C.chip,
                            borderRadius: 999,
                        }}
                    >
                        <span
                            style={{
                                width: 7,
                                height: 7,
                                borderRadius: 7,
                                background: connColor,
                            }}
                        />
                        {narrow ? null : connLabel}
                    </div>
                    {(narrow || navCollapsed) && (
                        <button
                            className="airt-btn airt-icon"
                            style={{ ...smallBtn, padding: 7 }}
                            onClick={() => startNewChat()}
                            aria-label="New chat"
                            title="New chat"
                        >
                            <svg
                                width="16"
                                height="16"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                aria-hidden="true"
                            >
                                <path d="M12 5v14M5 12h14" />
                            </svg>
                        </button>
                    )}
                    {conn !== "connected" && !narrow && !isRemote && (
                        <button className="airt-btn" style={smallBtn} onClick={connect}>
                            Retry
                        </button>
                    )}
                    <button
                        className="airt-btn"
                        style={narrow ? { ...smallBtn, padding: "9px 10px" } : smallBtn}
                        aria-expanded={sheet === "connectors"}
                        aria-haspopup="dialog"
                        onClick={() => {
                            setShowSettings(false)
                            setSheet((v) => (v === "connectors" ? "" : "connectors"))
                        }}
                    >
                        {sheet === "connectors" ? "Close" : "Connectors"}
                    </button>
                    <button
                        className="airt-btn"
                        style={narrow ? { ...smallBtn, padding: "9px 10px" } : smallBtn}
                        aria-expanded={showSettings}
                        aria-haspopup="dialog"
                        onClick={() => {
                            setSheet("")
                            setShowSettings((v) => !v)
                        }}
                    >
                        {showSettings ? (narrow ? "Close" : "Close settings") : "Settings"}
                    </button>
                </div>
            </div>
            {relayNote && (
                <div
                    role={relayNote.kind === "error" ? "alert" : "status"}
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        margin: narrow ? "0 12px 8px" : "0 20px 10px",
                        padding: "10px 12px",
                        borderRadius: 14,
                        background: relayNote.kind === "error" ? C.chip : C.accentBg,
                        border: "1px solid " + (relayNote.kind === "error" ? "rgba(255,107,91,.4)" : C.border),
                        fontSize: 12.5,
                        lineHeight: 1.5,
                        color: relayNote.kind === "error" ? C.red : C.text,
                        flexShrink: 0,
                    }}
                >
                    <span style={{ flex: 1, minWidth: 0 }}>{relayNote.text}</span>
                    <button className="airt-btn" style={{ ...smallBtn, padding: "6px 12px", minHeight: 32 }} onClick={() => setRelayNote(null)}>
                        Dismiss
                    </button>
                </div>
            )}
            <div style={{ flex: 1, minHeight: 0, display: "flex", position: "relative" }}>
                {!narrow && !navCollapsed && renderSideNav()}
                {narrow && navOpen && (
                    <>
                        <div
                            onClick={() => setNavOpen(false)}
                            style={{
                                position: "absolute",
                                inset: 0,
                                background: "rgba(5,4,10,.6)",
                                zIndex: 8,
                                backdropFilter: "blur(2px)",
                            }}
                        />
                        {renderSideNav()}
                    </>
                )}
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                    <div
                        ref={scrollRef}
                        className="airt-scroll"
                        style={{
                            flex: 1,
                            overflowY: "auto",
                            overflowX: "hidden",
                            scrollbarGutter: narrow ? "auto" : "stable both-edges",
                        }}
                    >
                        <div
                            style={{
                                maxWidth: 860,
                                margin: "0 auto",
                                padding: narrow ? "18px 12px 14px" : "28px 24px 24px",
                                display: "flex",
                                flexDirection: "column",
                                gap: 28,
                            }}
                        >
                            {project && renderProjectBar()}
                            {visibleRuns.length === 0 && !project && (
                                <EmptyState conn={conn} extensionId={extensionId} narrow={narrow} viaMac={isRemote && !!effectiveHost} hostPicker={isRemote ? renderHostPicker() : null} hostName={effectiveHost ? effectiveHost.name : ""} pickedName={pickedHost ? pickedHost.name : ""} relayReady={relayReady} listening={composerFocus} />
                            )}
                            {visibleRuns.map(renderRun)}
                        </div>
                    </div>
                    <div
                        className="rt-dock"
                        style={{
                            flexShrink: 0,
                            padding: narrow ? "8px 12px 10px" : "12px 24px 20px",
                        }}
                    >
                        <div
                            onDragOver={(e) => {
                                if (e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0) {
                                    e.preventDefault()
                                    setDragging(true)
                                }
                            }}
                            onDragLeave={() => setDragging(false)}
                            onDrop={(e) => {
                                if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
                                    e.preventDefault()
                                    addFiles(e.dataTransfer.files)
                                }
                                setDragging(false)
                            }}
                            className={"rt-composer" + (dragging ? " rt-drag" : "") + (running ? " rt-working" : "")}
                            style={{
                                maxWidth: 860,
                                boxSizing: "border-box",
                                margin: "0 auto",
                                background: C.surface,
                                borderRadius: 26,
                                padding: narrow ? "8px 8px 8px" : "12px 12px 10px",
                                display: "flex",
                                flexDirection: "column",
                                gap: 6,
                            }}
                        >
                            {(files.length > 0 || !!fileNote || !!storeNote || !!queuedNote || (conn === "connected" && !!extVersion && !hasNew)) && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", padding: "2px 4px" }}>
                                    {files.map((f, i) => (
                                        <Chip
                                            key={i + f.name}
                                            label={f.name + " \xb7 " + fmtSize(f.size)}
                                            onOpen={() => setViewing({ name: f.name, type: f.type, data: f.data })}
                                            onRemove={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                                        />
                                    ))}
                                    {fileNote && <span style={{ fontSize: 12, color: C.muted }}>{fileNote}</span>}
                                    {storeNote && <span role="alert" style={{ fontSize: 12, color: C.muted }}>{storeNote}</span>}
                                    {queuedNote && <span style={{ fontSize: 12, color: C.muted }}>{queuedNote}</span>}
                                    {conn === "connected" && !!extVersion && !hasNew && (
                                        <span style={{ fontSize: 12, color: C.amber }}>
                                            {"This browser is running Roundtable Bridge " +
                                                extVersion +
                                                ". Install 0.14.0 and press reload on its card in chrome://extensions."}
                                        </span>
                                    )}
                                </div>
                            )}
                            {dedupeAsk && (
                                <div role="status" style={{ padding: "8px 10px", borderRadius: 16, background: C.raised, display: "flex", flexDirection: "column", gap: 6 }}>
                                    <div style={{ fontSize: 13, color: C.text, lineHeight: 1.5 }}>
                                        {"Asked before" +
                                            (dedupeAsk.match.run.at ? " on " + new Date(dedupeAsk.match.run.at).toLocaleDateString([], { day: "numeric", month: "short" }) : "") +
                                            (dedupeAsk.match.chat ? " in \u201c" + dedupeAsk.match.chat.title + "\u201d" : "") +
                                            (dedupeAsk.match.kind === "near" ? " (similar question)" : "") +
                                            "."}
                                    </div>
                                    {dedupeAsk.match.preview && (
                                        <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>{dedupeAsk.match.preview + (dedupeAsk.match.preview.length >= 220 ? "…" : "")}</div>
                                    )}
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                        {dedupeAsk.match.chat && (
                                            <button
                                                className="airt-btn"
                                                style={smallBtn}
                                                onClick={() => {
                                                    openChat(dedupeAsk.match.chat)
                                                    setPrompt("")
                                                    setDedupeAsk(null)
                                                }}
                                            >
                                                Open that chat
                                            </button>
                                        )}
                                        <button className="airt-btn" style={smallBtn} onClick={() => doSend()}>
                                            Ask again fresh
                                        </button>
                                        <button className="airt-btn" style={smallBtn} onClick={() => setDedupeAsk(null)}>
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            )}
                            {activeTargets.length > 0 && (() => {
                                const media = mode === "image" || mode === "video" || mode === "gif"
                                const detail = activeTargets.map((t) => {
                                    const site = chat && chat.site ? chat.site[t] : null
                                    const resume = !!(site && chatLink(site.url, t))
                                    const homeBit = resume
                                        ? site && site.projectHome === "project"
                                            ? "in Roundtable project · continuing"
                                            : "continuing its chat"
                                        : providerProjectsOn
                                          ? "in Roundtable project · fresh"
                                          : "fresh"
                                    return NAME[t] + ": " + (media ? homeBit + " · brief only" : resume ? homeBit + (project ? " + new log entries" : "") : homeBit + (project ? " · project log + chat so far" : chat ? " · chat so far" : ""))
                                })
                                return (
                                    <div style={{ padding: "0 4px" }}>
                                        <button className="airt-btn" style={{ ...smallBtn, borderRadius: 999, padding: "5px 10px", minHeight: 26, fontSize: 11.5, color: C.accentInk, background: C.accentBg }} aria-expanded={contextOpen} onClick={() => setContextOpen((v) => !v)} title="What context each AI will receive">
                                            {"Context: " + (media ? "brief only" : project ? project.name : chat ? "this chat" : "fresh") + " · " + activeTargets.map((t) => NAME[t]).join(", ")}
                                        </button>
                                        {contextOpen && <div style={{ fontSize: 12, color: C.muted, padding: "6px 4px 0", lineHeight: 1.6 }}>{detail.join("  ·  ")}</div>}
                                    </div>
                                )
                            })()}
                            <textarea
                                ref={composerRef}
                                className="airt-input"
                                aria-label="Message"
                                value={prompt}
                                onFocus={() => setComposerFocus(true)}
                                onBlur={() => setComposerFocus(false)}
                                onChange={(e) => {
                                    setPrompt(e.target.value)
                                    if (dedupeAsk) setDedupeAsk(null)
                                }}
                                onPaste={(e) => {
                                    const fl = e.clipboardData && e.clipboardData.files
                                    if (fl && fl.length) {
                                        e.preventDefault()
                                        addFiles(fl)
                                    }
                                }}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                                        e.preventDefault()
                                        send()
                                    } else if (e.key === "Escape" && !sheet && !showSettings && !viewing) {
                                        e.currentTarget.blur()
                                    }
                                }}
                                placeholder={
                                    filesPending > 0
                                        ? "Reading your files…"
                                        : preparing
                                          ? "Preparing context…"
                                          : !reachable
                                            ? isRemote
                                                ? relayState === "error"
                                                    ? "Relay settings problem — check Settings"
                                                    : "Waiting for " + (pickedHost ? pickedHost.name : "your Mac") + "…"
                                              : conn === "checking"
                                                ? "Checking for Roundtable Bridge…"
                                                : "Roundtable Bridge isn’t connected"
                                          : activeTargets.length
                                            ? MODE_ASK[mode] + activeTargets.map((t) => NAME[t]).join(", ") + "…"
                                            : mode === "chat"
                                              ? "Pick at least one AI below"
                                              : "Pick at least one AI that can do " + MODE_WORD[mode]
                                }
                                rows={narrow ? 2 : 2}
                                style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    resize: "none",
                                    background: "transparent",
                                    border: 0,
                                    outline: "none",
                                    color: C.text,
                                    font: "inherit",
                                    fontSize: 16,
                                    lineHeight: 1.5,
                                    padding: "6px 8px",
                                }}
                            />
                            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple={true}
                                    style={{ display: "none" }}
                                    onChange={(e) => {
                                        addFiles(e.target.files)
                                        e.target.value = ""
                                    }}
                                />
                                <button
                                    className="rt-round"
                                    onClick={() => fileInputRef.current && fileInputRef.current.click()}
                                    disabled={isRemote}
                                    title={
                                        isRemote
                                            ? "Files can only be sent from the computer that has the extension"
                                            : "Attach files (or drop or paste them here)"
                                    }
                                    aria-label="Attach files"
                                >
                                    <svg
                                        width="17"
                                        height="17"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                    >
                                        <path d="M21.4 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                    </svg>
                                </button>
                                <label className="rt-mode" title={(MODES.find((m) => m.id === mode) || {}).hint}>
                                    <span>{(MODES.find((m) => m.id === mode) || { label: "Chat" }).label}</span>
                                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                                        <path
                                            d="M2 4l3 3 3-3"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                    <select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value)}>
                                        {MODES.map((m) => (
                                            <option key={m.id} value={m.id}>
                                                {m.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <div
                                    className="airt-noscroll"
                                    style={{ display: "flex", alignItems: "center", gap: 6, overflowX: "auto", minWidth: 0, flex: 1, padding: "2px 2px 2px 0" }}
                                >
                                    {PROVIDERS.filter((p) => !!allowedModels(mode, p.id)).map((p) => {
                                        const allowed = allowedModels(mode, p.id)
                                        const off = offline(p.id)
                                        const on = !off && !!selected[p.id]
                                        const model = pickFor(mode, p.id)
                                        const name = p.name + (p.id === "muse" ? " (beta)" : "")
                                        return (
                                            <div key={p.id} className={"rt-pick" + (on ? " on" : "") + (off ? " off" : "")}>
                                                {off ? (
                                                    <button
                                                        onClick={() => !extDown && openSite(p.id)}
                                                        title={offlineWhy(p.id)}
                                                        aria-label={
                                                            extDown
                                                                ? p.name + ", offline — Roundtable Bridge isn’t connected"
                                                                : p.name + ", offline — open " + p.name + " to sign in"
                                                        }
                                                    >
                                                        <AiLogo id={p.id} size={18} />
                                                    </button>
                                                ) : (
                                                    <button
                                                        onClick={() => toggle(p.id)}
                                                        aria-pressed={on}
                                                        aria-label={p.name}
                                                        title={on ? "Asking " + name + " · " + model : "Ask " + name}
                                                    >
                                                        <AiLogo id={p.id} size={18} />
                                                    </button>
                                                )}
                                                {on && (
                                                    <span className="rt-model">
                                                        {model !== "Auto" && <span>{model}</span>}
                                                        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                                                            <path
                                                                d="M2 4l3 3 3-3"
                                                                fill="none"
                                                                stroke="currentColor"
                                                                strokeWidth="1.5"
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                            />
                                                        </svg>
                                                        <select
                                                            aria-label={p.name + " model"}
                                                            value={model}
                                                            onChange={(e) => {
                                                                const v = e.target.value
                                                                if (mode === "chat") setChosenModel((m) => ({ ...m, [p.id]: v }))
                                                                else setModePicks((m) => ({ ...m, [mode + ":" + p.id]: v }))
                                                            }}
                                                        >
                                                            {allowed.concat(allowed.indexOf(model) < 0 ? [model] : []).map((m) => (
                                                                <option key={m} value={m}>
                                                                    {m}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </span>
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>
                                {running && (
                                    <span
                                        style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 6,
                                            color: C.faint,
                                            fontSize: 12,
                                            flexShrink: 0,
                                        }}
                                    >
                                        <Block size={14} state="thinking" />
                                        {narrow ? "" : "Working…"}
                                    </span>
                                )}
                                <button
                                    className={"rt-send" + (canSend ? " ready" : "")}
                                    onClick={send}
                                    disabled={!canSend}
                                    title="Send (Enter)"
                                >
                                    <svg
                                        width="16"
                                        height="16"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.4"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                    >
                                        <path d="M12 19V5M5 12l7-7 7 7" />
                                    </svg>
                                    <span className="rt-sr">Send</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            {renderSheets()}
            {viewing && <FileViewer file={viewing} onClose={() => setViewing(null)} />}
            {showSettings && (
                <>
                    <div
                        onClick={() => setShowSettings(false)}
                        aria-hidden="true"
                        style={{ position: "absolute", inset: 0, zIndex: 11, background: narrow ? "rgba(5,4,10,.45)" : "transparent" }}
                    />
                    <div
                        ref={settingsRef}
                        role="dialog"
                        aria-label="Settings"
                        style={{
                            position: "absolute",
                            ...(narrow ? { bottom: 8, left: 8 } : { top: 62 }),
                            right: narrow ? 8 : 16,
                            width: narrow ? "calc(100% - 16px)" : 400,
                            maxWidth: narrow ? "calc(100% - 16px)" : "calc(100% - 32px)",
                            maxHeight: narrow ? "85%" : "calc(100% - 80px)",
                        overflowY: "auto",
                        background: C.surface,
                        border: 0,
                        borderRadius: 22,
                        padding: 20,
                        display: "flex",
                        flexDirection: "column",
                        gap: 16,
                        boxShadow: C.shadowLg,
                        zIndex: 12,
                    }}
                        className="airt-scroll"
                    >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                            <h2 style={{ fontWeight: 600, fontSize: 16, fontFamily: HEAD, letterSpacing: "-0.01em", margin: 0 }}>
                                Settings
                            </h2>
                            <button className="airt-btn" style={smallBtn} onClick={() => setShowSettings(false)}>
                                Close
                            </button>
                        </div>
                        <div>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    letterSpacing: ".06em",
                                    textTransform: "uppercase",
                                    color: C.faint,
                                    marginBottom: 6,
                                }}
                            >
                                Start links
                            </div>
                        <div
                            style={{
                                color: C.muted,
                                fontSize: 12,
                                lineHeight: 1.5,
                            }}
                        >
                            Optional: paste a project link for each AI (a Claude project, a ChatGPT project, a Gemini Gem). New chats
                            start inside it. Leave empty and Roundtable finds or creates its own “Roundtable” project where the AI supports one.
                        </div>
                    </div>
                    {PROVIDERS.map((p) => (
                        <label
                            key={p.id}
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 6,
                            }}
                        >
                            <span
                                style={{
                                    fontSize: 12,
                                    color: C.muted,
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 6,
                                }}
                            >
                                <AiLogo id={p.id} size={14} />
                                {p.name}
                                {" start link"}
                            </span>
                            <input
                                className="airt-input"
                                type="url"
                                inputMode="url"
                                autoComplete="off"
                                spellCheck={false}
                                value={homeUrls[p.id]}
                                onChange={(e) =>
                                    setHomeUrls((h) => ({
                                        ...h,
                                        [p.id]: e.target.value.trim(),
                                    }))
                                }
                                placeholder={
                                    p.id === "claude"
                                        ? "https://claude.ai/project/…"
                                        : p.id === "chatgpt"
                                          ? "https://chatgpt.com/g/…/project"
                                          : p.id === "gemini"
                                            ? "https://gemini.google.com/gem/…"
                                            : "https://muse.ai/…"
                                }
                                style={inputStyle}
                            />
                        </label>
                    ))}
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            borderTop: "1px solid " + C.border,
                            paddingTop: 16,
                        }}
                    >
                        <div
                            style={{
                                fontSize: 11,
                                fontWeight: 600,
                                letterSpacing: ".06em",
                                textTransform: "uppercase",
                                color: C.faint,
                            }}
                        >
                            AI tabs
                        </div>
                        <Toggle
                            label="Keep chats in a Roundtable project on each AI"
                            on={providerProjectsOn}
                            onChange={setProviderProjectsOn}
                            hint="New chats only — existing chats never move. If a project can't be opened, Roundtable uses a plain chat and says so."
                        />
                        <div style={{ color: C.muted, fontSize: 12, lineHeight: 1.5 }}>
                            {PROVIDERS.map((p) => {
                                const h = providerHomes[p.id]
                                return NAME[p.id] + ": " + (homeUrls[p.id] ? "start link set" : h ? (h.status === "project" ? "Roundtable project" : "plain chat (project unavailable)") : "not set up yet")
                            }).join("  ·  ")}
                        </div>
                        <Toggle
                            label="Keep AI tabs in one window"
                            on={managedWin}
                            onChange={setManagedWindow}
                            disabled={conn !== "connected" || !hasNew}
                            hint={
                                conn !== "connected"
                                    ? "Needs Roundtable Bridge on this computer"
                                    : !hasNew
                                      ? "Update Roundtable Bridge to 0.14.0 to use this"
                                      : "AI tabs stay together in one window that opens without taking focus"
                            }
                        />
                        <div style={{ color: C.muted, fontSize: 12, lineHeight: 1.5 }}>
                            {conn !== "connected"
                                ? "Needs Roundtable Bridge on this computer. On your phone, this is set on each Mac."
                                : !hasNew
                                  ? "Update Roundtable Bridge to 0.14.0 to use this."
                                  : "Claude, ChatGPT, Gemini and Muse tabs stay together in one separate window that opens without taking focus, so Roundtable stays in front while they answer."}
                        </div>
                    </div>
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 10,
                            borderTop: "1px solid " + C.border,
                            borderBottom: "1px solid " + C.border,
                            padding: "16px 0",
                        }}
                    >
                        <div>
                            <div
                                style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    letterSpacing: ".06em",
                                    textTransform: "uppercase",
                                    color: C.faint,
                                    marginBottom: 6,
                                }}
                            >
                                Phone relay
                            </div>
                            <div
                                style={{
                                    color: C.muted,
                                    fontSize: 12,
                                    lineHeight: 1.5,
                                }}
                            >
                                Lets your phone send through your Macs. Enter the same three values on your phone and on each Mac — or fill
                                them in once here and copy a setup link for the other devices — then turn on “This computer answers” on each
                                Mac and give it a name (for example iMac or MacBook Air). Your phone can pick which Mac answers. Everything is
                                encrypted with your passphrase before it leaves the device.
                            </div>
                        </div>
                        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                            Relay URL
                            <input
                                className="airt-input"
                                type="url"
                                inputMode="url"
                                autoComplete="off"
                                spellCheck={false}
                                value={relayCfg.url}
                            onChange={(e) =>
                                setRelayCfg((c) => ({
                                    ...c,
                                    url: e.target.value.trim(),
                                }))
                            }
                                placeholder="Supabase project URL (https://….supabase.co)"
                                style={inputStyle}
                            />
                        </label>
                        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                            Relay key
                            <input
                                className="airt-input"
                                autoComplete="off"
                                spellCheck={false}
                                value={relayCfg.key}
                            onChange={(e) =>
                                setRelayCfg((c) => ({
                                    ...c,
                                    key: e.target.value.trim(),
                                }))
                            }
                                placeholder="sb_publishable_… or legacy anon key"
                                style={inputStyle}
                            />
                            <span style={{ fontSize: 11.5, color: C.faint, lineHeight: 1.45 }}>
                                Use the publishable (sb_publishable_…) or legacy anon key — never the secret/service_role key.
                            </span>
                        </label>
                        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                            Relay passphrase
                            <input
                                className="airt-input"
                                type="password"
                                autoComplete="off"
                                spellCheck={false}
                                value={relayCfg.pass}
                            onChange={(e) =>
                                setRelayCfg((c) => ({
                                    ...c,
                                    pass: e.target.value,
                                }))
                            }
                                placeholder="Passphrase (at least 8 characters)"
                                style={inputStyle}
                            />
                        </label>
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 10,
                                flexWrap: "wrap",
                            }}
                        >
                            <Toggle
                                label="This computer answers for my phone"
                                on={hostMode}
                                onChange={setHostMode}
                                disabled={conn !== "connected"}
                                hint="Needs the Roundtable extension on this computer"
                            />
                            <span
                                role="status"
                                style={{
                                    fontSize: 12,
                                    lineHeight: 1.45,
                                    flex: "1 1 220px",
                                    minWidth: 0,
                                    color: relayState === "open" ? C.accentSoft : relayState === "error" ? C.red : C.faint,
                                }}
                            >
                                {relayState === "open"
                                    ? "Relay on"
                                    : relayState === "error"
                                      ? relayError || "Couldn’t join — check the URL, key and passphrase match on both"
                                      : relayState === "connecting"
                                        ? "Connecting…"
                                        : relayReady
                                          ? "Not connected"
                                          : "Off"}
                            </span>
                        </div>
                        {relayReady && (
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                <button
                                    className="airt-btn"
                                    style={{ ...smallBtn, alignSelf: "flex-start", color: copiedKey === "relay-setup" ? C.accentSoft : C.muted }}
                                    onClick={copyRelaySetupLink}
                                >
                                    {copiedKey === "relay-setup" ? "Copied \u2014 open it on the other device" : "Copy setup link for iPhone / other Mac"}
                                </button>
                                <div style={{ fontSize: 12, color: C.amber, lineHeight: 1.45 }}>
                                    The link contains your passphrase — send it only to yourself, and delete it after use.
                                </div>
                                {setupLink && (
                                    <>
                                        <input
                                            className="airt-input"
                                            readOnly
                                            aria-label="Relay setup link"
                                            value={setupLink}
                                            onFocus={(e) => e.target.select()}
                                            style={inputStyle}
                                        />
                                        <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.45 }}>
                                            Copying didn’t work here, so copy this link by hand instead.
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                        {hostMode && (
                            <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12, color: C.muted }}>
                                This computer’s name (shown on your phone)
                                <input
                                    className="airt-input"
                                    value={relayCfg.hostName}
                                    onChange={(e) => setRelayCfg((c) => ({ ...c, hostName: e.target.value.slice(0, 40) }))}
                                    placeholder="iMac or MacBook Air"
                                    style={inputStyle}
                                />
                            </label>
                        )}
                        {isRemote && Object.keys(hosts).length > 0 && (
                            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                <div style={{ fontSize: 12, color: C.muted }}>Which Mac answers?</div>
                                {renderHostPicker()}
                            </div>
                        )}
                        {isRemote && !Object.keys(hosts).length && relayReady && (
                            <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.5 }}>
                                No Mac has answered yet. On each Mac, open Roundtable in Chrome with the extension and turn on “This computer
                                answers for my phone”.
                            </div>
                        )}
                    </div>
                    {renderGitHubSettings()}
                    <div style={{ borderTop: "1px solid " + C.border, paddingTop: 16 }}>
                        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: C.faint, marginBottom: 8 }}>
                            Keyboard
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "5px 14px", fontSize: 12, color: C.muted }}>
                            {[
                                ["Enter", "Send"],
                                ["Shift + Enter", "New line"],
                                [(isMac ? "⌘K" : "Ctrl+K") + " or /", "Focus the message box"],
                                [isMac ? "⌘B" : "Ctrl+B", "Show or hide chats"],
                                [(isMac ? "⌥" : "Alt+") + "1–4", "Pick Claude, ChatGPT, Gemini, Muse"],
                                ["Esc", "Close"],
                            ].map(([keys, what]) => (
                                <Fragment key={keys}>
                                    <span style={{ color: C.text, fontWeight: 550, whiteSpace: "nowrap" }}>{keys}</span>
                                    <span>{what}</span>
                                </Fragment>
                            ))}
                        </div>
                    </div>
                    <div
                        style={{
                            display: "flex",
                            gap: 8,
                            flexWrap: "wrap",
                        }}
                    >
                        {PROVIDERS.map((p) => (
                            <button
                                key={p.id}
                                className="airt-btn"
                                style={smallBtn}
                                disabled={conn !== "connected"}
                                title={conn === "connected" ? "" : "Needs Roundtable Bridge on this computer"}
                                onClick={() => openSite(p.id)}
                            >
                                {"Open "}
                                {p.name}
                                {" tab"}
                            </button>
                        ))}
                    </div>
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            borderTop: "1px solid " + C.border,
                            paddingTop: 14,
                        }}
                    >
                        <span
                            style={{
                                color: C.faint,
                                fontSize: 12,
                            }}
                        >
                            Saved in this browser only
                        </span>
                        {confirmRemove === "history" ? (
                            <span style={{ display: "inline-flex", gap: 6 }}>
                                <button
                                    className="airt-btn"
                                    style={{ ...smallBtn, color: C.red }}
                                    onClick={() => {
                                        setRuns([])
                                        setChatsNow(() => [])
                                        setActiveChat("")
                                        setTabFor({})
                                        fileDataRef.current = {}
                                        setConfirmRemove("")
                                    }}
                                >
                                    Delete all chats?
                                </button>
                                <button className="airt-btn" style={smallBtn} onClick={() => setConfirmRemove("")}>
                                    Keep
                                </button>
                            </span>
                        ) : (
                            <button className="airt-btn" style={smallBtn} onClick={() => setConfirmRemove("history")}>
                                Clear history
                            </button>
                        )}
                        </div>
                    </div>
                </>
            )}
        </div>
    )
}
const inputStyle = {
    width: "100%",
    boxSizing: "border-box",
    background: "var(--rt-bg)",
    border: "1px solid var(--rt-line)",
    borderRadius: 10,
    color: "var(--rt-text)",
    font: "inherit",
    fontSize: 13,
    padding: "8px 10px",
}
// The Block mark: four seats at the table, in the Iris ramp. "state" animates it
// (thinking, connecting, error and so on) as in the brand's agent states.

// Lightweight, safe markdown for answers: React elements only, never raw HTML.
// Headings, bold/italic/strikethrough, inline + fenced code, nested mixed
// lists (ordered start preserved, task items, continuation lines), https
// links, quotes, aligned tables, footnote definitions, and quiet superscript
// citation markers like [1]. Text blocks sit at a comfortable 72ch; code and
// tables may use the full card width.
function mdInline(text, keyBase, depth) {
const out = []
const d = depth || 0
if (d > 6) return [text]
const re =
/(?<esc>\\[\\`*_{}[\]()#+\-.!|~>])|(?<code>`{1,2}[^`\n]+?`{1,2})|\[(?<linkText>[^\]\n]+)\]\((?<linkUrl>https:\/\/(?:[^\s()]|\([^\s()]*\))+)(?:\s+"[^"]*")?\)|<(?<auto>https:\/\/[^\s<>]+)>|\*\*\*(?<bi1>[^*\n]+)\*\*\*|___(?<bi2>[^_\n]+)___|\*\*(?<b1>(?:[^*\n]|\*(?!\*))+)\*\*|__(?<b2>(?:[^_\n]|_(?!_))+?)__|~~(?<strike>[^~\n]+)~~|\*(?<i1>(?:[^*\n]|\*\*[^*\n]+\*\*)+)\*|(?<![A-Za-z0-9])_(?<i2>[^_\n]+)_(?![A-Za-z0-9])|\[\^?(?<cite>\d+(?:\s*,\s*\d+)*)\]|]*】/g
let last = 0
let m
let i = 0
while ((m = re.exec(text))) {
if (m.index > last) out.push(text.slice(last, m.index))
const k = keyBase + "-" + i++
const g = m.groups
if (g.esc) out.push(g.esc.slice(1))
else if (g.code) {
const ticks = /^`+/.exec(g.code)[0].length
out.push(
<code
key={k}
style={{
fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
fontSize: ".88em",
background: "var(--rt-raised)",
borderRadius: 6,
padding: "1px 5px",
overflowWrap: "anywhere",
}}
>
{g.code.slice(ticks, g.code.length - ticks).trim()}
</code>,
)
} else if (g.linkText)
out.push(
<a
key={k}
href={g.linkUrl}
target="_blank"
rel="noopener noreferrer"
style={{ color: "var(--rt-accent-ink)", textUnderlineOffset: 3, overflowWrap: "anywhere"}}
>
{mdInline(g.linkText, k, d + 1)}
</a>,
)
else if (g.auto)
out.push(
<a
key={k}
href={g.auto}
target="_blank"
rel="noopener noreferrer"
style={{ color: "var(--rt-accent-ink)", textUnderlineOffset: 3, overflowWrap: "anywhere"}}
>
{g.auto}
</a>,
)
else if (g.bi1 || g.bi2)
out.push(
<strong key={k}>
<em>{mdInline(g.bi1 || g.bi2, k, d + 1)}</em>
</strong>,
)
else if (g.b1 || g.b2) out.push(<strong key={k}>{mdInline(g.b1 || g.b2, k, d + 1)}</strong>)
else if (g.strike) out.push(<s key={k}>{mdInline(g.strike, k, d + 1)}</s>)
else if (g.i1 || g.i2) out.push(<em key={k}>{mdInline(g.i1 || g.i2, k, d + 1)}</em>)
else
// Citation marker: quiet superscript number, no brackets, so it
// reads as a source note rather than part of the sentence.
out.push(
<sup
key={k}
style={{
fontSize: ".72em",
lineHeight: 0,
fontWeight: 600,
color: "var(--rt-faint)",
marginLeft: 1,
whiteSpace: "nowrap",
}}
>
{(g.cite || g.cite2).replace(/\s+/g, "")}
</sup>,
)
last = m.index + m[0].length
}
if (last < text.length) out.push(text.slice(last))
return out
}
// One table row split into cells: escaped pipes and pipes inside inline code
// stay in their cell.
function mdCells(row) {
const cells = []
let cur = ""
let code = false
const s = row.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "")
for (let i = 0; i < s.length; i++) {
const ch = s[i]
if (ch === "\\" && s[i + 1] === "|") {
cur += "|"
i++
} else if (ch === "`") {
code =!code
cur += ch
} else if (ch === "|" &&!code) {
cells.push(cur.trim())
cur = ""
} else cur += ch
}
cells.push(cur.trim())
return cells
}
const MD_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/
function mdIndent(line) {
let n = 0
for (const ch of line) {
if (ch === " ") n++
else if (ch === "\t") n += 4
else break
}
return n
}
function AnswerText(props) {
const lines = String(props.text || "").replace(/\r\n?/g, "\n").split("\n")
const blocks = []
let i = 0
let key = 0
const para = (txt) => (
<p key={key++} style={{ margin: "0 0 10px", maxWidth: "72ch"}}>
{txt.split("\n").map((ln, j) => (
<span key={j}>
{j > 0 && <br />}
{mdInline(ln, "p" + key + "-" + j)}
</span>
))}
</p>
)
const isTableStart = (j) => {
if (j + 1 >= lines.length ||!lines[j].includes("|")) return false
const sep = mdCells(lines[j + 1])
return sep.length > 0 && sep.every((c) => /^:?-{1,}:?$/.test(c)) && lines[j + 1].includes("-")
}
// A list block: items at any indent, indented continuation lines, and
// blank lines only when the list plainly continues after them. A blank
// line followed by an ordered item restarting at (or below) the number
// already reached ends the list, so repeated "1." sections from a
// provider stay separate lists; a heading or paragraph between lists
// ends it too, because neither is an item or an indented continuation.
const parseList = () => {
const items = []
let loose = false
while (i < lines.length) {
const line = lines[i]
if (!line.trim()) {
let j = i
while (j < lines.length &&!lines[j].trim()) j++
if (j >= lines.length) break
const next = MD_ITEM.exec(lines[j])
const nextIndent = mdIndent(lines[j])
if (next) {
const indent = mdIndent(lines[j])
const ordered = /\d/.test(next[2])
const num = ordered? parseInt(next[2], 10): 0
const base = items.length? items[0].indent: indent
const prevSame = [...items].reverse().find((it) => it.indent <= indent + 1)
if (ordered && indent <= base + 1 && prevSame && prevSame.ordered && num <= prevSame.num) break
loose = true
i = j
continue
}
if (items.length && nextIndent >= 2 &&!/^\s*(#{1,6}\s|```|~~~)/.test(lines[j])) {
loose = true
items[items.length - 1].parts.push("")
i = j
continue
}
break
}
const m = MD_ITEM.exec(line)
if (m &&!/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
const ordered = /\d/.test(m[2])
let content = m[3]
let task = null
const tm = /^\[([ xX])\]\s+(.*)$/.exec(content)
if (tm) {
task = tm[1].toLowerCase() === "x"
content = tm[2]
}
items.push({
indent: mdIndent(line),
ordered,
num: ordered? parseInt(m[2], 10): 0,
task,
parts: [content],
children: [],
parent: null,
})
i++
continue
}
// Indented continuation of the last item (wrapped text or a
// second paragraph). Unindented text is a new paragraph and
// ends the list.
if (items.length && mdIndent(line) >= 2 &&!/^\s*(#{1,6}\s|```|~~~)/.test(line)) {
const lastItem = items[items.length - 1]
const txt = line.trim()
if (lastItem.parts[lastItem.parts.length - 1] === "") lastItem.parts[lastItem.parts.length - 1] = txt
else lastItem.parts[lastItem.parts.length - 1] += "\n" + txt
i++
continue
}
break
}
// Nest by indent, tolerating the 2-space (ul) and 3-space (ol)
// steps providers mix: within a space of the previous item's indent
// is the same level, deeper is its child, shallower pops back up.
const root = { children: [], indent: -Infinity, parent: null}
const stack = [root]
items.forEach((item) => {
let parent = root
while (stack.length > 1) {
const top = stack[stack.length - 1]
if (item.indent > top.indent + 1) {
parent = top
break
}
if (item.indent >= top.indent - 1) {
parent = top.parent || root
stack.pop()
break
}
stack.pop()
}
item.parent = parent
parent.children.push(item)
stack.push(item)
})
const renderItems = (children, keyBase, top) => {
const out = []
let j = 0
while (j < children.length) {
const ordered = children[j].ordered
const group = []
while (j < children.length && children[j].ordered === ordered) group.push(children[j++])
const Tag = ordered? "ol": "ul"
out.push(
<Tag
key={keyBase + "-" + out.length}
start={ordered? group[0].num: undefined}
style={{
margin: top? "0 0 12px": "5px 0 3px",
paddingLeft: ordered? 26: 22,
maxWidth: top? "72ch": undefined,
}}
>
{group.map((item, gi) => (
<li
key={gi}
style={{
marginBottom: loose? 7: 3,
listStyle: item.task!== null? "none": undefined,
marginLeft: item.task!== null? (ordered? -26: -22): undefined,
}}
>
{item.task!== null && (
<span
aria-label={item.task? "Done": "Not done"}
style={{
display: "inline-flex",
alignItems: "center",
justifyContent: "center",
width: 16,
height: 16,
borderRadius: 5,
marginRight: 7,
verticalAlign: -2,
fontSize: 11,
fontWeight: 700,
lineHeight: 1,
background: item.task? "var(--rt-accent-bg)": "var(--rt-chip)",
color: "var(--rt-accent-ink)",
}}
>
{item.task? "✓": ""}
</span>
)}
{item.parts.map((part, pi) =>
pi === 0? (
<span key={pi}>
{part.split("\n").map((ln, lj) => (
<span key={lj}>
{lj > 0 && <br />}
{mdInline(ln, keyBase + "-li" + gi + "-" + lj)}
</span>
))}
</span>
): (
<div key={pi} style={{ marginTop: 6}}>
{part.split("\n").map((ln, lj) => (
<span key={lj}>
{lj > 0 && <br />}
{mdInline(ln, keyBase + "-li" + gi + "p" + pi + "-" + lj)}
</span>
))}
</div>
),
)}
{item.children.length > 0 && renderItems(item.children, keyBase + "-n" + gi, false)}
</li>
))}
</Tag>,
)
}
return out
}
return <div key={key++}>{renderItems(root.children, "list" + key, true)}</div>
}
while (i < lines.length) {
const line = lines[i]
if (!line.trim()) {
i++
continue
}
const fence = /^\s*(```+|~~~+)/.exec(line)
if (fence) {
const mark = fence[1][0]
const buf = []
i++
while (i < lines.length &&!new RegExp("^\\s*" + (mark === "`"? "```": "~~~")).test(lines[i])) buf.push(lines[i++])
i++
blocks.push(
<pre
key={key++}
className="airt-scroll"
style={{
margin: "0 0 12px",
padding: "12px 14px",
background: "var(--rt-bg)",
borderRadius: 12,
overflowX: "auto",
fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
fontSize: 13,
lineHeight: 1.55,
whiteSpace: "pre",
}}
>
{buf.join("\n")}
</pre>,
)
continue
}
const head = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line.trim())
const setext =
!head && i + 1 < lines.length &&!MD_ITEM.test(line) && /^(=+|-+)\s*$/.test(lines[i + 1].trim()) && line.trim().length > 0
? lines[i + 1].trim()[0] === "="
? 1
: 2
: 0
if (head || setext) {
const lvl = head? head[1].length: setext
const Tag = lvl <= 2? "h3": lvl === 3? "h4": lvl === 4? "h5": "h6"
blocks.push(
<Tag
key={key++}
style={{
margin: blocks.length? (lvl <= 2? "20px 0 8px": "16px 0 6px"): "0 0 8px",
fontSize: lvl === 1? 20: lvl === 2? 18: lvl === 3? 16: lvl === 4? 15: 14,
lineHeight: 1.35,
fontWeight: 650,
fontFamily: HEAD,
letterSpacing: "-0.01em",
maxWidth: "72ch",
}}
>
{mdInline(head? head[2]: line.trim(), "h" + key)}
</Tag>,
)
i += setext? 2: 1
continue
}
if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
blocks.push(<hr key={key++} style={{ border: 0, borderTop: "1px solid var(--rt-line)", margin: "16px 0"}} />)
i++
continue
}
const footnote = /^\[\^(\d+)\]:\s*(.*)$/.exec(line.trim())
if (footnote) {
const notes = []
while (i < lines.length) {
const fm = /^\[\^(\d+)\]:\s*(.*)$/.exec(lines[i].trim())
if (!fm) break
notes.push(fm)
i++
}
blocks.push(
<div key={key++} style={{ margin: "0 0 12px", maxWidth: "72ch", fontSize: 13, lineHeight: 1.55, color: "var(--rt-muted)"}}>
{notes.map((fm, j) => (
<div key={j} style={{ marginBottom: 3}}>
<sup style={{ fontSize: ".78em", fontWeight: 600, color: "var(--rt-faint)", marginRight: 5}}>{fm[1]}</sup>
{mdInline(fm[2], "fn" + key + "-" + j)}
</div>
))}
</div>,
)
continue
}
if (isTableStart(i)) {
const headCells = mdCells(line)
const aligns = mdCells(lines[i + 1]).map((c) =>
c.startsWith(":") && c.endsWith(":")? "center": c.endsWith(":")? "right": "left",
)
i += 2
const rows = []
while (i < lines.length && lines[i].trim() && lines[i].includes("|")) rows.push(mdCells(lines[i++]))
const cellStyle = (j, headRow) => ({
textAlign: aligns[j] || "left",
padding: headRow? "7px 14px 7px 0": "6px 14px 6px 0",
paddingLeft: j === 0? 0: undefined,
paddingRight: j === headCells.length - 1? 0: 14,
borderBottom: "1px solid " + (headRow? "var(--rt-line2)": "var(--rt-line)"),
fontWeight: headRow? 650: undefined,
verticalAlign: "top",
minWidth: 72,
})
blocks.push(
<div key={key++} className="airt-scroll" style={{ overflowX: "auto", margin: "0 0 14px"}}>
<table style={{ borderCollapse: "collapse", fontSize: 13.5, lineHeight: 1.5}}>
<thead>
<tr>
{headCells.map((c, j) => (
<th key={j} style={cellStyle(j, true)}>
{mdInline(c, "th" + key + "-" + j)}
</th>
))}
</tr>
</thead>
<tbody>
{rows.map((r, ri) => (
<tr key={ri}>
{headCells.map((_, j) => (
<td key={j} style={cellStyle(j, false)}>
{mdInline(r[j] || "", "td" + key + "-" + ri + "-" + j)}
</td>
))}
</tr>
))}
</tbody>
</table>
</div>,
)
continue
}
if (/^\s*>\s?/.test(line)) {
const buf = []
while (i < lines.length && /^\s*>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ""))
blocks.push(
<blockquote
key={key++}
style={{
margin: "0 0 12px",
padding: "2px 0 2px 14px",
borderLeft: "3px solid var(--rt-accent-soft)",
color: "var(--rt-muted)",
maxWidth: "72ch",
}}
>
<AnswerText text={buf.join("\n")} />
</blockquote>,
)
continue
}
if (MD_ITEM.test(line)) {
blocks.push(parseList())
continue
}
const buf = [line]
i++
while (
i < lines.length &&
lines[i].trim() &&
!/^(#{1,6}\s|```|~~~|\s*>\s?)/.test(lines[i]) &&
!MD_ITEM.test(lines[i]) &&
!isTableStart(i) &&
!/^\[\^\d+\]:/.test(lines[i].trim())
)
buf.push(lines[i++])
blocks.push(para(buf.join("\n")))
}
return <div style={{ minWidth: 0}}>{blocks}</div>
}
// Quiet Sources row under an answer: numbered soft-fill chips, no stroke.
// Renders nothing when the answer cited nothing.
function CitationsRow(props) {
const citations = cleanCitations(props.citations) || []
if (!citations.length) return null
return (
<div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, padding: "2px 16px 10px"}}>
<span
style={{
fontSize: 11,
fontWeight: 650,
letterSpacing: ".06em",
textTransform: "uppercase",
color: C.faint,
marginRight: 2,
}}
>
Sources
</span>
{citations.map((c, j) => {
let domain = ""
try {
domain = new URL(c.url).hostname.replace(/^www\./, "")
} catch (e) {}
const label = c.title && c.title.toLowerCase()!== domain.toLowerCase()? c.title: domain
return (
<a
key={c.url}
className="airt-btn"
href={c.url}
target="_blank"
rel="noopener noreferrer"
title={c.title? c.title + " — " + c.url: c.url}
style={{
display: "inline-flex",
alignItems: "center",
gap: 6,
maxWidth: "100%",
boxSizing: "border-box",
background: C.chip,
border: "1px solid transparent",
borderRadius: 999,
padding: "5px 11px",
fontSize: 12,
lineHeight: 1.35,
color: C.muted,
textDecoration: "none",
}}
>
<span style={{ color: C.accentInk, fontWeight: 700, flexShrink: 0}}>{j + 1}</span>
<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 260}}>{label}</span>
{label!== domain && domain && <span style={{ color: C.faint, flexShrink: 0}}>{domain}</span>}
</a>
)
})}
</div>
)
}
const BLOCK_POS = [
    [29, 29],
    [71, 29],
    [71, 71],
    [29, 71],
]
const TO_CENTRE = [
    ["21px", "21px"],
    ["-21px", "21px"],
    ["-21px", "-21px"],
    ["21px", "-21px"],
]
function Block(props) {
    const s = props.size || 22
    const state = props.state || "still"
    const dim = "#3B3557"
    let fills = IRIS
    let cls = ["", "", "", ""]
    let group = ""
    let goo = false
    if (state === "idle") group = "rtb-breathe"
    if (state === "connecting") cls = ["rtb-appear", "rtb-appear", "rtb-appear", "rtb-appear"]
    if (state === "thinking") {
        group = "rtb-spin"
        cls = ["rtb-lean", "rtb-lean", "rtb-lean", "rtb-lean"]
        goo = true
    }
    if (state === "answering") {
        // Dots unfold toward a line, gently, while text streams in.
        cls = ["rtb-answer", "rtb-answer", "rtb-answer", "rtb-answer"]
        goo = true
    }
    if (state === "listening") cls = ["rtb-listen", "rtb-listen", "rtb-listen", "rtb-listen"]
    if (state === "done") {
        cls = ["rtb-done", "rtb-done", "rtb-done", "rtb-done"]
        goo = true
    }
    if (state === "needs") {
        fills = [dim, C.amber, dim, dim]
        cls = ["", "rtb-blink", "", ""]
    }
    if (state === "error") {
        fills = [dim, dim, C.red, dim]
        cls = ["", "", "rtb-drop", ""]
    }
    const delays = state === "connecting" || state === "listening" ? [0, 0.25, 0.5, 0.75] : null
    const dots =
        state === "offline"
            ? BLOCK_POS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="16" fill="none" strokeWidth="5" style={{ stroke: C.faint }} />)
            : BLOCK_POS.map(([x, y], i) => (
                  <circle
                      key={i}
                      className={cls[i]}
                      cx={x}
                      cy={y}
                      r="19"
                      style={{
                          fill: fills[i],
                          "--dx": TO_CENTRE[i][0],
                          "--dy": TO_CENTRE[i][1],
                          animationDelay: delays ? delays[i] + "s" : undefined,
                      }}
                  />
              ))
    const inner = group ? <g className={group}>{dots}</g> : dots
    return (
        <svg viewBox="0 0 100 100" width={s} height={s} aria-hidden="true" style={{ display: "block", flexShrink: 0, overflow: "visible" }}>
            {goo ? <g filter="url(#rt-goo)">{inner}</g> : inner}
        </svg>
    )
}
// Each AI's own product logo. The name stays in the label for screen readers.
function AiLogo(props) {
    const s = props.size || 16
    return (
        <img
            src={LOGO[props.id]}
            className={"rt-logo-" + props.id}
            alt=""
            width={s}
            height={s}
            draggable={false}
            style={{ display: "block", flexShrink: 0, width: s, height: s }}
        />
    )
}
const BRAND_CSS =
    ".rtb-breathe,.rtb-spin{transform-box:view-box;transform-origin:50px 50px}" +
    "circle[class^=rtb-]{transform-box:fill-box;transform-origin:center}" +
    ".rtb-breathe{animation:rtbBreathe 4s ease-in-out infinite}.rtb-appear{animation:rtbAppear 2.4s ease-out infinite}" +
    ".rtb-spin{animation:rtbSpin 3.2s linear infinite}.rtb-lean{animation:rtbLean 1.6s ease-in-out infinite}" +
    ".rtb-done{animation:rtbDone 1.2s cubic-bezier(.5,0,.3,1.4) 1}.rtb-blink{animation:rtbBlink 1.4s ease-in-out infinite}" +
    ".rtb-drop{animation:rtbDrop 2.4s ease-in-out infinite}" +
    ".rtb-answer{animation:rtbAnswer 1.8s ease-in-out infinite}.rtb-listen{animation:rtbListen 2s ease-in-out infinite}" +
    "@keyframes rtbBreathe{50%{transform:scale(.92)}}@keyframes rtbAppear{0%{transform:scale(0)}25%,100%{transform:scale(1)}}" +
    "@keyframes rtbSpin{to{transform:rotate(360deg)}}@keyframes rtbLean{50%{transform:translate(calc(var(--dx)*.45),calc(var(--dy)*.45))}}" +
    "@keyframes rtbDone{40%{transform:translate(var(--dx),var(--dy)) scale(1.2)}75%{transform:translate(0,0) scale(1.06)}}" +
    "@keyframes rtbBlink{50%{opacity:.2}}@keyframes rtbDrop{15%{transform:translateX(-3px)}25%{transform:translateX(3px)}40%,70%{transform:translate(8px,14px);opacity:.7}}" +
    "@keyframes rtbAnswer{50%{transform:translate(calc(var(--dx)*.55),calc(var(--dy)*.2)) scale(.94)}}" +
    "@keyframes rtbListen{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}" +
    "@media (prefers-reduced-motion: reduce){.rtb-breathe,.rtb-spin,circle[class^=rtb-]{animation:none !important}}"
function Toggle(props) {
    const { label, on, onChange, disabled } = props
    return (
        <button
            onClick={() => !disabled && onChange(!on)}
            aria-pressed={on}
            title={disabled ? props.hint || "Not available right now" : props.hint}
            style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "transparent",
                border: 0,
                minHeight: 40,
                padding: "6px 0",
                color: disabled ? "var(--rt-faint)" : "var(--rt-muted)",
                font: "inherit",
                fontSize: 13,
                cursor: disabled ? "default" : "pointer",
            }}
        >
            <span
                style={{
                    width: 34,
                    height: 20,
                    borderRadius: 16,
                    background: on && !disabled ? "#6E55F5" : "var(--rt-line)",
                    display: "flex",
                    alignItems: "center",
                    padding: 2,
                    boxSizing: "border-box",
                    justifyContent: on && !disabled ? "flex-end" : "flex-start",
                    transition: "all .15s ease",
                }}
            >
                <span
                    style={{
                        width: 16,
                        height: 16,
                        borderRadius: 16,
                        background: on && !disabled ? "#FFFFFF" : "var(--rt-faint)",
                    }}
                />
            </span>
            {label}
        </button>
    )
}
function Chip(props) {
    return (
        <span
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                maxWidth: 320,
                background: "var(--rt-raised)",
                border: "1px solid var(--rt-line)",
                borderRadius: 999,
                padding: "2px 2px 2px 12px",
                fontSize: 12,
                color: "var(--rt-text)",
            }}
        >
            <span
                role={props.onOpen ? "button" : undefined}
                tabIndex={props.onOpen ? 0 : undefined}
                onClick={props.onOpen}
                onKeyDown={(e) => props.onOpen && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), props.onOpen())}
                title={props.onOpen ? "Open" : undefined}
                style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    cursor: props.onOpen ? "pointer" : "default",
                }}
            >
                {props.label}
            </span>
            <button
                onClick={props.onRemove}
                aria-label={"Remove " + props.label}
                style={{
                    background: "transparent",
                    border: 0,
                    color: "var(--rt-muted)",
                    cursor: "pointer",
                    fontSize: 15,
                    lineHeight: 1,
                    width: 36,
                    height: 36,
                    padding: 0,
                }}
            >
                ×
            </button>
        </span>
    )
}
// ---------- Opening files in place ----------

const EXT_KIND = {
    image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp", "ico", "heic"],
    video: ["mp4", "webm", "mov", "m4v", "ogv"],
    audio: ["mp3", "wav", "m4a", "aac", "ogg", "oga", "flac", "opus"],
    pdf: ["pdf"],
    html: ["html", "htm"],
    table: ["csv", "tsv"],
    markdown: ["md", "markdown", "mdx"],
    code: [
        "txt",
        "json",
        "js",
        "jsx",
        "mjs",
        "cjs",
        "ts",
        "tsx",
        "py",
        "css",
        "scss",
        "less",
        "java",
        "c",
        "h",
        "cpp",
        "hpp",
        "cs",
        "go",
        "rs",
        "rb",
        "php",
        "sh",
        "bash",
        "zsh",
        "yml",
        "yaml",
        "xml",
        "sql",
        "swift",
        "kt",
        "kts",
        "dart",
        "lua",
        "r",
        "log",
        "ini",
        "toml",
        "cfg",
        "conf",
        "env",
        "gitignore",
        "dockerfile",
        "makefile",
        "vue",
        "svelte",
        "graphql",
        "gql",
        "ipynb",
        "rtf",
        "srt",
        "vtt",
    ],
    office: ["doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "key", "pages", "numbers"],
}
function extOf(name) {
    const m = /\.([A-Za-z0-9]+)$/.exec(name || "")
    return m ? m[1].toLowerCase() : (name || "").toLowerCase()
}
const MIME = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    avif: "image/avif",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    m4v: "video/mp4",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    m4a: "audio/mp4",
    ogg: "audio/ogg",
    pdf: "application/pdf",
    html: "text/html",
    htm: "text/html",
    csv: "text/csv",
    md: "text/markdown",
    json: "application/json",
}
function guessMime(name) {
    return MIME[extOf(name)] || ""
}
function mimeOf(file) {
    if (file.type) return file.type.toLowerCase()
    const m = /^data:([^;,]+)/.exec(file.data || "")
    return m ? m[1].toLowerCase() : ""
}
function viewKind(file) {
    const ext = extOf(file.name)
    const mime = mimeOf(file)
    for (const k of Object.keys(EXT_KIND)) if (EXT_KIND[k].includes(ext)) return k
    if (mime.startsWith("image/")) return "image"
    if (mime.startsWith("video/")) return "video"
    if (mime.startsWith("audio/")) return "audio"
    if (mime === "application/pdf") return "pdf"
    if (mime === "text/html") return "html"
    if (mime === "text/csv") return "table"
    if (mime === "text/markdown") return "markdown"
    if (mime.startsWith("text/") || /json|javascript|xml|yaml/.test(mime)) return "code"
    if (/officedocument|msword|ms-excel|ms-powerpoint|opendocument/.test(mime)) return "office"
    return "other"
}
function dataToBlob(data) {
    const comma = data.indexOf(",")
    const head = data.slice(0, comma)
    const body = data.slice(comma + 1)
    const type = (/^data:([^;,]+)/.exec(head) || [])[1] || "application/octet-stream"
    const bin = /;base64/.test(head) ? atob(body) : decodeURIComponent(body)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new Blob([bytes], { type })
}
function dataToText(data) {
    try {
        const comma = data.indexOf(",")
        const head = data.slice(0, comma)
        const body = data.slice(comma + 1)
        if (!/;base64/.test(head)) return decodeURIComponent(body)
        const bin = atob(body)
        const bytes = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
        return new TextDecoder("utf-8").decode(bytes)
    } catch (e) {
        return null
    }
}
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
const KEYWORDS = new Set(
    (
        "abstract and as async await break case catch class const continue def default del delete do elif else enum export extends false final finally for from func function " +
        "go if import in interface is lambda let match module new nil none not null of or package pass private protected public raise return self static struct super switch " +
        "this throw true try type typeof undefined var void when where while with yield True False None SELECT FROM WHERE INSERT UPDATE DELETE JOIN ON GROUP BY ORDER LIMIT AND OR"
    ).split(" "),
)
// A small, safe highlighter: everything is escaped first, then wrapped in spans.
function highlight(text, ext) {
    const hashComments = [
        "py",
        "sh",
        "bash",
        "zsh",
        "yml",
        "yaml",
        "rb",
        "r",
        "toml",
        "ini",
        "cfg",
        "conf",
        "env",
        "dockerfile",
        "makefile",
    ].includes(ext)
    const re = hashComments
        ? /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w$]*)/g
        : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g
    let out = ""
    let last = 0
    let m
    while ((m = re.exec(text))) {
        out += escapeHtml(text.slice(last, m.index))
        const cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "n" : KEYWORDS.has(m[4]) ? "k" : ""
        out += cls ? '<span class="rt-tok-' + cls + '">' + escapeHtml(m[0]) + "</span>" : escapeHtml(m[0])
        last = m.index + m[0].length
    }
    return out + escapeHtml(text.slice(last))
}
function parseTable(text, sep) {
    const rows = []
    let row = []
    let cell = ""
    let q = false
    for (let i = 0; i < text.length && rows.length < 500; i++) {
        const ch = text[i]
        if (q) {
            if (ch === '"' && text[i + 1] === '"') {
                cell += '"'
                i++
            } else if (ch === '"') q = false
            else cell += ch
        } else if (ch === '"') q = true
        else if (ch === sep) {
            row.push(cell)
            cell = ""
        } else if (ch === "\n") {
            row.push(cell.replace(/\r$/, ""))
            rows.push(row)
            row = []
            cell = ""
        } else cell += ch
    }
    if (cell || row.length) rows.push(row.concat(cell))
    return rows
}

function FileViewer(props) {
    const { file, onClose } = props
    const [loaded, setLoaded] = useState(file.data ? file : null)
    const [error, setError] = useState("")
    useEffect(() => {
        let alive = true
        if (!file.data && file.load)
            file.load().then(
                (data) => alive && setLoaded({ ...file, data }),
                (e) => alive && setError(e.message || "Couldn’t open this file."),
            )
        return () => {
            alive = false
        }
    }, [file])
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose()
        window.addEventListener("keydown", onKey)
        return () => window.removeEventListener("keydown", onKey)
    }, [onClose])
    const f = loaded || file
    const kind = viewKind(f)
    const ext = extOf(f.name)
    const blobUrl = useMemo(() => {
        if (!f.data) return ""
        try {
            return URL.createObjectURL(dataToBlob(f.data))
        } catch (e) {
            return ""
        }
    }, [f.data])
    useEffect(() => () => blobUrl && URL.revokeObjectURL(blobUrl), [blobUrl])
    const text = useMemo(() => {
        if (!f.data || !["code", "markdown", "table", "html", "other"].includes(kind)) return null
        const t = dataToText(f.data)
        if (t === null) return null
        // "Other" files open as text only when they read as text.
        if (kind === "other" && /[\u0000-\u0008\u000E-\u001F]/.test(t.slice(0, 2000))) return null
        return t.length > 400000 ? t.slice(0, 400000) + "\n\n… (cut here; download for the rest)" : t
    }, [f.data, kind])
    const href = blobUrl || httpsLink(f.url) || ""
    const box = { maxWidth: "100%", maxHeight: "100%", display: "block", margin: "0 auto" }
    let body
    if (error) body = <div className="rt-view-note">{error}</div>
    else if (!f.data && !f.url) body = <div className="rt-view-note">Opening…</div>
    else if (kind === "image") body = <img src={f.data || f.url} alt={f.name} style={{ ...box, objectFit: "contain", borderRadius: 12 }} />
    else if (kind === "video")
        body = <video src={f.data || f.url} controls autoPlay playsInline style={{ ...box, borderRadius: 12, background: "#000" }} />
    else if (kind === "audio")
        body = (
            <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
                <audio src={f.data || f.url} controls autoPlay style={{ width: "min(520px, 100%)" }} />
            </div>
        )
    else if (kind === "pdf" && blobUrl)
        body = (
            <iframe
                title={f.name}
                src={blobUrl}
                style={{ width: "100%", height: "100%", border: 0, borderRadius: 12, background: "#fff" }}
            />
        )
    else if (kind === "html" && text !== null)
        body = (
            <iframe
                title={f.name}
                sandbox="allow-scripts allow-forms allow-modals allow-popups"
                srcDoc={text}
                style={{ width: "100%", height: "100%", border: 0, borderRadius: 12, background: "#fff" }}
            />
        )
    else if (kind === "table" && text !== null) {
        const rows = parseTable(text, ext === "tsv" ? "\t" : ",")
        body = (
            <div className="rt-view-scroll">
                <table className="rt-view-table">
                    <tbody>
                        {rows.map((r, i) => (
                            <tr key={i}>{r.map((c, j) => (i === 0 ? <th key={j}>{c}</th> : <td key={j}>{c}</td>))}</tr>
                        ))}
                    </tbody>
                </table>
                {rows.length >= 500 && <div className="rt-view-note">Showing the first 500 rows. Download for the rest.</div>}
            </div>
        )
    } else if ((kind === "code" || kind === "markdown" || kind === "other") && text !== null) {
        let shown = text
        if (ext === "json") {
            try {
                shown = JSON.stringify(JSON.parse(text), null, 2)
            } catch (e) {}
        }
        body = (
            <div className="rt-view-scroll">
                <pre
                    className="rt-view-code"
                    dangerouslySetInnerHTML={{ __html: kind === "markdown" ? escapeHtml(shown) : highlight(shown, ext) }}
                />
            </div>
        )
    } else
        body = (
            <div className="rt-view-note">
                {kind === "office"
                    ? "Word, Excel and PowerPoint files can’t be shown inside the browser. Download it to open it in its app."
                    : "This kind of file can’t be shown here. Download it to open it."}
            </div>
        )
    return (
        <div
            className="rt-view"
            role="dialog"
            aria-modal="true"
            aria-label={f.name}
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <div className="rt-view-card">
                <div className="rt-view-head">
                    <div className="rt-view-name" title={f.name}>
                        {f.name}
                    </div>
                    {href && (
                        <a
                            className="rt-view-btn"
                            href={href}
                            download={f.name || "file"}
                            target={blobUrl ? undefined : "_blank"}
                            rel="noopener noreferrer"
                        >
                            Download
                        </a>
                    )}
                    <button className="rt-view-btn" onClick={onClose} aria-label="Close">
                        Close
                    </button>
                </div>
                <div className="rt-view-body">{body}</div>
            </div>
        </div>
    )
}
const VIEWER_CSS =
    ".rt-view{position:fixed;inset:0;z-index:100;background:rgba(8,7,16,.62);backdrop-filter:blur(6px);display:grid;place-items:center;padding:24px}" +
    ".rt-view-card{width:min(1100px,100%);height:min(86vh,100%);display:flex;flex-direction:column;background:var(--rt-surface);border-radius:22px;box-shadow:var(--rt-shadow-lg);overflow:hidden}" +
    ".rt-view-head{display:flex;align-items:center;gap:8px;padding:12px 14px 12px 18px}" +
    ".rt-view-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;font-size:14px;color:var(--rt-text)}" +
    ".rt-view-btn{border:0;border-radius:999px;background:var(--rt-chip);color:var(--rt-text);font:inherit;font-size:13px;font-weight:550;min-height:40px;box-sizing:border-box;display:inline-flex;align-items:center;padding:9px 16px;cursor:pointer;text-decoration:none}" +
    ".rt-view-btn:hover{background:var(--rt-chip2)}" +
    ".rt-view-body{flex:1;min-height:0;padding:0 14px 14px}" +
    ".rt-view-scroll{height:100%;overflow:auto;border-radius:14px;background:var(--rt-raised)}" +
    ".rt-view-code{margin:0;padding:16px 18px;font:12.5px/1.6 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--rt-text);white-space:pre-wrap;word-break:break-word}" +
    ".rt-tok-k{color:var(--rt-accent-soft);font-weight:600}.rt-tok-s{color:#1E7A4F}.rt-tok-n{color:#9A5410}.rt-tok-c{color:var(--rt-faint);font-style:italic}" +
    ".rt-root:not([data-theme=light]) .rt-tok-s{color:#7EE0A8}.rt-root:not([data-theme=light]) .rt-tok-n{color:#FFB98A}" +
    ".rt-view-table{border-collapse:collapse;font-size:12.5px;color:var(--rt-text)}.rt-view-table td,.rt-view-table th{padding:6px 12px;text-align:left;white-space:nowrap;box-shadow:inset 0 -1px 0 var(--rt-line)}" +
    ".rt-view-table th{position:sticky;top:0;background:var(--rt-raised);font-weight:600}" +
    ".rt-view-note{display:grid;place-items:center;height:100%;padding:24px;text-align:center;color:var(--rt-muted);font-size:14px}" +
    ".rt-file{display:inline-flex;align-items:center;gap:6px;max-width:260px;min-height:36px;box-sizing:border-box;border:0;border-radius:999px;background:var(--rt-chip);color:var(--rt-text);font:inherit;font-size:12px;padding:8px 12px;cursor:pointer}" +
    ".rt-file:hover{background:var(--rt-chip2)}.rt-file span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"

// Small accent glyphs for the answer action row: icon-only, tooltip + aria-label
// carry the words. currentColor, so the Iris accent comes from .rt-act.
const ACT_PATHS = {
    external: <><path d="M14 4h6v6" /><path d="M20 4L11 13" /><path d="M19 13.5V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4 19V7A1.5 1.5 0 0 1 5.5 5.5H11" /></>,
    copy: <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" /></>,
    check: <path d="M4.5 12.5l5 5L19.5 6.5" />,
    refresh: <><path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 3.5V8h-4.5" /></>,
    fetch: <><path d="M12 4v10" /><path d="M6.5 10L12 15.5 17.5 10" /><path d="M4.5 19.5h15" /></>,
    sparkle: <><path d="M12 3.5l1.9 5.6 5.6 1.9-5.6 1.9L12 18.5l-1.9-5.6L4.5 11l5.6-1.9z" /><path d="M18.8 15.8l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" /></>,
    columns: <><rect x="3.5" y="5" width="7" height="14" rx="2" /><rect x="13.5" y="5" width="7" height="14" rx="2" /></>,
    plus: <path d="M12 5v14M5 12h14" />,
    quote: <><path d="M5 17c0-4 2-7.5 6-9l.7 1.6C9.4 10.8 8.2 12.3 8 14h3v6H5z" /><path d="M14 17c0-4 2-7.5 6-9l.7 1.6c-2.3 1.2-3.5 2.7-3.7 4.4h3v6h-6z" /></>,
    x: <path d="M6 6l12 12M18 6L6 18" />,
    chevL: <path d="M14.5 5.5L8 12l6.5 6.5" />,
    chevR: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
}
function ActIcon(props) {
    if (props.name === "stop")
        return (
            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
                <rect x="5" y="5" width="14" height="14" rx="3" />
            </svg>
        )
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
            {ACT_PATHS[props.name]}
        </svg>
    )
}
function FileIcon() {
    return (
        <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ flexShrink: 0 }}
        >
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
            <path d="M14 3v5h5" />
        </svg>
    )
}
function MediaList(props) {
    const [failed, setFailed] = useState({})
    const pill = {
        fontSize: 12,
        color: "var(--rt-muted)",
        background: "var(--rt-chip)",
        borderRadius: 999,
        padding: "5px 11px",
        textDecoration: "none",
        border: 0,
        font: "inherit",
        cursor: "pointer",
    }
    const nameFor = (m, i) => {
        const base = (m.name || "roundtable-" + (m.kind || "file") + "-" + (i + 1)).replace(/[^\w.-]+/g, "-").slice(0, 60)
        if (/\.[A-Za-z0-9]{2,5}$/.test(base)) return base
        const ext = ((/^data:[a-z]+\/([\w+.-]+)/.exec(m.data || "") || [])[1] || "")
            .replace("jpeg", "jpg")
            .replace("svg+xml", "svg")
            .replace("quicktime", "mov")
        return ext ? base + "." + ext : base
    }
    return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, padding: "0 14px 12px" }}>
            {props.media.map((m, i) => {
                const name = nameFor(m, i)
                const open = () => props.onOpen && props.onOpen({ name, data: m.data, url: m.url })
                if ((m.data || httpsLink(m.url)) && m.kind === "video")
                    return (
                        <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: "100%" }}>
                            <video
                                src={m.data || httpsLink(m.url)}
                                controls
                                playsInline
                                preload="metadata"
                                style={{
                                    display: "block",
                                    maxWidth: "100%",
                                    maxHeight: 360,
                                    borderRadius: 14,
                                    background: "#000",
                                    boxShadow: "var(--rt-shadow)",
                                }}
                            />
                            <div style={{ display: "flex", gap: 6 }}>
                                <button className="airt-btn" style={pill} onClick={open}>
                                    Open
                                </button>
                                <a className="airt-btn" style={pill} href={m.data} download={name}>
                                    Download
                                </a>
                            </div>
                        </div>
                    )
                const src = m.data || (!failed[i] && httpsLink(m.url)) || ""
                if (src && (m.kind === "image" || m.kind === "gif"))
                    return (
                        <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: "100%" }}>
                            <button
                                onClick={open}
                                title="Open"
                                style={{
                                    display: "block",
                                    padding: 0,
                                    border: 0,
                                    borderRadius: 14,
                                    overflow: "hidden",
                                    boxShadow: "var(--rt-shadow)",
                                    maxWidth: "100%",
                                    cursor: "zoom-in",
                                    background: "var(--rt-bg)",
                                }}
                            >
                                <img
                                    src={src}
                                    onError={() => setFailed((f) => ({ ...f, [i]: true }))}
                                    alt={m.name || "Generated picture"}
                                    style={{ display: "block", maxWidth: "100%", maxHeight: 360, objectFit: "contain" }}
                                />
                            </button>
                            {m.data && (
                                <div style={{ display: "flex", gap: 6 }}>
                                    <a className="airt-btn" style={pill} href={m.data} download={name}>
                                        Download
                                    </a>
                                </div>
                            )}
                        </div>
                    )
                if (m.data)
                    return (
                        <button key={i} className="rt-file" onClick={open} title={"Open " + name}>
                            <FileIcon />
                            <span>{name}</span>
                        </button>
                    )
                const link = httpsLink(m.url) || props.chatUrl
                const label = m.kind === "video" ? "video" : m.kind === "gif" ? "GIF" : m.kind === "image" ? "picture" : "file"
                return link ? (
                    <a key={i} href={link} target="_blank" rel="noopener noreferrer" className="rt-file" style={{ textDecoration: "none" }}>
                        <FileIcon />
                        <span>{"Open " + label + (m.name ? ": " + m.name : "") + " on the site"}</span>
                    </a>
                ) : (
                    <span key={i} className="rt-file" style={{ color: "var(--rt-muted)", cursor: "default" }}>
                        <span>{"The " + label + " is in the chat on the site"}</span>
                    </span>
                )
            })}
        </div>
    )
}
function EmptyState(props) {
    const { conn, narrow, viaMac, hostPicker, hostName, pickedName, relayReady, listening } = props
    const steps = [
        ["Install the extension", "Load the Roundtable Bridge folder in chrome://extensions with Developer mode on."],
        ["Sign in once", "Open ChatGPT, Claude, Gemini and Muse in this browser and sign in to each."],
        ["Pick and ask", "Pick one AI or several below, then send. Each answer gets its own tab."],
    ]
    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                padding: narrow ? "min(9vh, 64px) 0 12px" : "min(9vh, 64px) 0 24px",
                gap: 16,
            }}
        >
            <Block
                size={narrow ? 56 : 72}
                state={
                    conn === "connected" || viaMac
                        ? listening
                            ? "listening"
                            : "idle"
                        : conn === "denied"
                          ? "needs"
                          : conn === "missing"
                            ? "offline"
                            : "connecting"
                }
            />
            <h1
                style={{
                    fontSize: narrow ? 28 : 42,
                    fontWeight: 600,
                    fontFamily: HEAD,
                    letterSpacing: "-0.035em",
                    lineHeight: 1.05,
                    margin: "8px 0 0",
                }}
            >
                Ask once. Pick who answers.
            </h1>
            <div style={{ color: C.muted, maxWidth: 480, lineHeight: 1.6, fontSize: 15 }}>
                Your own AI accounts, side by side in one place. Pick one or several; each answer gets its own tab.
            </div>
            {narrow && conn !== "connected" && (
                <div
                    style={{
                        marginTop: 8,
                        background: C.surface,
                        boxShadow: C.shadow,
                        borderRadius: 16,
                        padding: "12px 16px",
                        fontSize: 13,
                        lineHeight: 1.5,
                        maxWidth: 520,
                        textAlign: "left",
                    }}
                >
                    <div>
                        {viaMac
                            ? "Messages go through " +
                              (hostName || "your Mac") +
                              (pickedName && pickedName !== hostName ? " (" + pickedName + " is offline)" : "") +
                              ". Keep it awake with Roundtable open in Chrome."
                            : relayReady
                              ? "Waiting for " + (pickedName || "your Mac") + ". Keep it awake with Roundtable open in Chrome."
                              : "To use Roundtable on your phone, turn on Phone relay in Settings here and on each Mac."}
                    </div>
                    {hostPicker && <div style={{ marginTop: 10 }}>{hostPicker}</div>}
                </div>
            )}
            {conn !== "connected" && !narrow && (
                <div
                    style={{
                        marginTop: 28,
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                        gap: 12,
                        width: "100%",
                        maxWidth: 760,
                        textAlign: "left",
                    }}
                >
                    {steps.map((s, i) => (
                        <div key={i} style={{ background: C.surface, borderRadius: 20, padding: 18, boxShadow: C.shadow }}>
                            <div
                                style={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 22,
                                    display: "grid",
                                    placeItems: "center",
                                    background: C.accentBg,
                                    color: C.accentInk,
                                    fontSize: 12,
                                    fontWeight: 600,
                                    marginBottom: 10,
                                }}
                            >
                                {i + 1}
                            </div>
                            <div style={{ fontWeight: 600, marginBottom: 6 }}>{s[0]}</div>
                            <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.5 }}>{s[1]}</div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
