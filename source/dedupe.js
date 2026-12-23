// "Have I asked this before?" — local, conservative duplicate detection over
// Roundtable's own chats. Exact normalised matches and strong near matches
// only; short generic prompts ("make it shorter") never trigger, and the
// current chat is exempt (follow-ups may legitimately repeat themselves).

const STOP = new Set(
    (
        "a an the and or but if then else for to of in on at by with from as is are was were be been being " +
        "i you he she it we they me my your our their this that these those do does did can could should would " +
        "how what why when where which who whom please give tell show make made get got use using used " +
        "into about over under more most other some such only own same so than too very just"
    ).split(" "),
)

export function normalizePrompt(text) {
    return String(text || "")
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .replace(/\s+/g, " ")
}

export function promptTokens(text) {
    const seen = new Set()
    const out = []
    for (const w of normalizePrompt(text).split(" ")) {
        if (!w || STOP.has(w) || seen.has(w)) continue
        // Light stemming so "improving"/"improve", "roles"/"role" meet.
        const stem = w.length > 5 ? w.replace(/(ing|edly|edly|ed|es|s)$/, "") : w
        if (seen.has(stem)) continue
        seen.add(w)
        seen.add(stem)
        out.push(stem)
    }
    return out
}

function jaccard(a, b) {
    if (!a.length || !b.length) return 0
    const setB = new Set(b)
    let hit = 0
    for (const w of a) if (setB.has(w)) hit += 1
    return hit / (a.length + b.length - hit)
}

function containment(a, b) {
    if (!a.length || !b.length) return 0
    const setB = new Set(b)
    let hit = 0
    for (const w of a) if (setB.has(w)) hit += 1
    return hit / Math.min(a.length, b.length)
}

// runs: Roundtable runs (prompt/body/shown, threadId, at, results).
// chats: chat records for titles. currentChatId: exempt chat ("" = new chat).
// Returns null, or { kind: "exact"|"near", score, run, chat, preview }.
export function findDuplicate(prompt, runs, chats, currentChatId) {
    const norm = normalizePrompt(prompt)
    const tokens = promptTokens(prompt)
    // Too short/generic to call a duplicate: zero friction for small asks.
    if (norm.length < 24 || tokens.length < 4) return null
    const chatById = new Map((chats || []).map((c) => [c.id, c]))
    let best = null
    for (const run of runs || []) {
        if (!run || !run.threadId) continue
        if (currentChatId && run.threadId === currentChatId) continue
        if (run.kind && run.kind !== "send") continue
        const other = run.body || run.shown || run.prompt || ""
        const otherNorm = normalizePrompt(other)
        if (!otherNorm) continue
        let kind = null
        let score = 0
        if (otherNorm === norm) {
            kind = "exact"
            score = 1
        } else {
            const otherTokens = promptTokens(other)
            if (otherTokens.length < 4) continue
            const j = jaccard(tokens, otherTokens)
            const c = containment(tokens, otherTokens)
            // Conservative: reworded same question, not merely same topic.
            if (j >= 0.62 && c >= 0.8) {
                kind = "near"
                score = j
            }
        }
        if (!kind) continue
        if (!best || score > best.score || (score === best.score && (run.at || 0) > (best.run.at || 0))) {
            const answers = Object.values(run.results || {})
            const done = answers.find((r) => r && r.status === "done" && r.text && r.text.trim())
            best = {
                kind,
                score,
                run,
                chat: chatById.get(run.threadId) || null,
                preview: done ? done.text.replace(/\s+/g, " ").trim().slice(0, 220) : "",
            }
        }
    }
    return best
}
