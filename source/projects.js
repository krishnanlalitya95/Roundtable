// Roundtable projects.
//
// A project is a piece of work you do across several AIs. Each one has a log,
// ROUNDTABLE.md, that records what was asked and what came of it. Whichever AI
// you use next gets that log as context, so every model knows what has been
// done so far.
//
// The log lives in a GitHub repository of its own: new projects get a new
// private repo under your account, or you can point a project at a repo you
// already have. Without a GitHub token, projects stay in this browser only and
// can be moved to a repo later.
//
// Everything here talks to api.github.com straight from the page, with a token
// you paste into Settings. The token stays in this browser's local storage.

export const LOG_FILE = "ROUNDTABLE.md"
const LOG_MARK = "<!-- roundtable:log -->"
const CONTEXT_LIMIT = 14000 // characters of log sent as context

export function slugify(name) {
    return (
        (name || "")
            .toLowerCase()
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 60) || "project"
    )
}

// ---------- The log file ----------

export function newLog(name, brief) {
    return (
        "# " +
        name.trim() +
        "\n\n" +
        (brief && brief.trim() ? brief.trim() + "\n\n" : "") +
        "This file is kept by Roundtable. Every AI used in this project (Claude, ChatGPT, Gemini, Muse) is given it as context, " +
        "so each one knows what has been done so far. You can edit it by hand.\n\n" +
        "## Log\n\n" +
        LOG_MARK +
        "\n"
    )
}

// Entries are the "### " sections after the Log heading.
export function parseEntries(text) {
    const i = (text || "").indexOf(LOG_MARK)
    const body = i >= 0 ? text.slice(i + LOG_MARK.length) : (text || "").split(/\n## Log\n/)[1] || ""
    return body
        .split(/\n(?=### )/)
        .map((s) => s.trim())
        .filter((s) => s.startsWith("### "))
}

export function headerOf(text) {
    const i = (text || "").indexOf(LOG_MARK)
    return i >= 0 ? text.slice(0, i).trim() : (text || "").trim()
}

function oneLine(s, max) {
    const t = (s || "").replace(/\s+/g, " ").trim()
    return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t
}

export function formatEntry({ at, provider, model, mode, asked, outcome }) {
    const d = new Date(at || Date.now())
    const when = d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    const who = provider + (model && model !== "Auto" ? " (" + model + ")" : "")
    return (
        "### " +
        when +
        " · " +
        who +
        (mode && mode !== "chat" ? " · " + mode : "") +
        "\n\n" +
        "**Asked:** " +
        oneLine(asked, 400) +
        "\n\n" +
        "**Outcome:** " +
        oneLine(outcome, 700)
    )
}

export function appendEntry(text, entry) {
    const base =
        text && text.includes(LOG_MARK) ? text.replace(/\s*$/, "\n") : (text || "").replace(/\s*$/, "\n\n## Log\n\n" + LOG_MARK + "\n")
    return base + "\n" + entry + "\n"
}

// What a model is told about the project. On a new chat it gets the header and
// as many recent entries as fit (sinceCount null); when it carries on its
// earlier chat it gets only the entries after the first sinceCount.
export function contextFor(text, sinceCount) {
    const entries = parseEntries(text)
    const header = headerOf(text)
    if (sinceCount != null) {
        const fresh = entries.slice(sinceCount)
        if (!fresh.length) return ""
        return "Project log, entries added since we last talked (from " + LOG_FILE + "):\n\n" + fresh.join("\n\n")
    }
    const picked = []
    let size = header.length
    for (let i = entries.length - 1; i >= 0; i--) {
        if (size + entries[i].length > CONTEXT_LIMIT) break
        picked.unshift(entries[i])
        size += entries[i].length + 2
    }
    const skipped = entries.length - picked.length
    return (
        "This message is part of a project I run across several AIs. Here is the project log so far (" +
        LOG_FILE +
        "), so you know what has been done:\n\n" +
        header +
        "\n\n" +
        (skipped ? "[" + skipped + " older entries left out]\n\n" : "") +
        (picked.length ? picked.join("\n\n") : "(No entries yet: this is the first message.)")
    )
}

export const LOG_ASK =
    "\n\n(When you finish, add one last line that starts with “Log:” and says in one sentence what you did or decided. I save it to the project log.)"

// Pulls the "Log:" line out of a reply. Returns the reply without it, and the line.
export function splitLogLine(reply) {
    const lines = (reply || "").split("\n")
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 6); i--) {
        const m = lines[i].match(/^\s*[*_>]*\s*Log\s*[:：]\s*[*_]*\s*(.+?)\s*[*_]*\s*$/i)
        if (m) {
            const rest = lines
                .slice(0, i)
                .concat(lines.slice(i + 1))
                .join("\n")
                .replace(/\s+$/, "")
            return { text: rest, log: m[1] }
        }
    }
    return { text: reply || "", log: "" }
}

// ---------- GitHub ----------

async function gh(token, path, opts = {}) {
    const res = await fetch("https://api.github.com" + path, {
        ...opts,
        headers: {
            Accept: "application/vnd.github+json",
            Authorization: "Bearer " + token,
            "X-GitHub-Api-Version": "2022-11-28",
            ...(opts.body ? { "Content-Type": "application/json" } : {}),
        },
    })
    let data = null
    try {
        data = await res.json()
    } catch (e) {}
    if (!res.ok) {
        const msg = (data && data.message) || "GitHub said " + res.status
        const err = new Error(
            res.status === 401
                ? "GitHub didn’t accept the token. Check it in Settings."
                : res.status === 403 || res.status === 404
                  ? msg + ". The token may not have access to this repository."
                  : msg,
        )
        err.status = res.status
        throw err
    }
    return data
}

function b64encode(text) {
    const bytes = new TextEncoder().encode(text)
    let s = ""
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
    return btoa(s)
}
function b64decode(b64) {
    const bin = atob((b64 || "").replace(/\s/g, ""))
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new TextDecoder().decode(bytes)
}

export async function whoAmI(token) {
    const u = await gh(token, "/user")
    return u.login
}

export function parseRepo(s) {
    const m = (s || "")
        .trim()
        .replace(/^https:\/\/github\.com\//, "")
        .replace(/\.git$/, "")
        .match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/)
    return m ? m[1] + "/" + m[2] : ""
}

// Makes a new private repository under the token's account.
export async function createRepo(token, name, description) {
    const repo = await gh(token, "/user/repos", {
        method: "POST",
        body: JSON.stringify({ name, description: (description || "").slice(0, 300), private: true, auto_init: false }),
    })
    return repo.full_name
}

export async function readLog(token, fullName) {
    try {
        const f = await gh(token, "/repos/" + fullName + "/contents/" + LOG_FILE)
        return { text: b64decode(f.content), sha: f.sha }
    } catch (e) {
        if (e.status === 404) return { text: "", sha: "" }
        throw e
    }
}

export async function writeLog(token, fullName, text, sha, message) {
    const res = await gh(token, "/repos/" + fullName + "/contents/" + LOG_FILE, {
        method: "PUT",
        body: JSON.stringify({ message: message || "Update project log", content: b64encode(text), ...(sha ? { sha } : {}) }),
    })
    return res.content.sha
}

// Appends one entry, re-reading the file first so edits made on GitHub are kept.
export async function appendToRepo(token, fullName, entry, fallbackHeader) {
    for (let attempt = 0; attempt < 3; attempt++) {
        const cur = await readLog(token, fullName)
        const next = appendEntry(cur.text || fallbackHeader, entry)
        try {
            const sha = await writeLog(token, fullName, next, cur.sha, "Roundtable: " + entry.split("\n")[0].replace(/^### /, ""))
            return { text: next, sha }
        } catch (e) {
            if (e.status !== 409 && e.status !== 422) throw e
        }
    }
    throw new Error("Someone else was editing the log at the same time. Try again.")
}
