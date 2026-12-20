import * as React from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { addPropertyControls, ControlType } from "framer"

declare const chrome: any

type ProviderId = "chatgpt" | "claude" | "gemini" | "muse"
type Status = "queued" | "opening" | "starting" | "sent" | "writing" | "done" | "error"
type Result = { status: Status; text: string; warning?: string; error?: string; model: string }
type Run = { id: string; prompt: string; shown: string; at: number; targets: ProviderId[]; results: Record<string, Result> }
type Conn = "checking" | "connected" | "missing" | "denied"

const PROVIDERS: { id: ProviderId; name: string; tint: string }[] = [
    { id: "claude", name: "Claude", tint: "#D97757" },
    { id: "chatgpt", name: "ChatGPT", tint: "#10A37F" },
    { id: "gemini", name: "Gemini", tint: "#5B8DEF" },
    { id: "muse", name: "Muse", tint: "#F472B6" },
]
const NAME: Record<ProviderId, string> = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", muse: "Muse" }
const TINT: Record<ProviderId, string> = { claude: "#D97757", chatgpt: "#10A37F", gemini: "#5B8DEF", muse: "#F472B6" }

const C = {
    bg: "#0D0D0F",
    surface: "#151518",
    raised: "#1B1B1F",
    border: "#26262C",
    borderStrong: "#34343B",
    text: "#EDEDEF",
    muted: "#8B8B94",
    faint: "#5E5E66",
}

const STATUS_LABEL: Record<Status, string> = {
    queued: "Queued",
    opening: "Opening tab…",
    starting: "Getting ready…",
    sent: "Waiting for reply…",
    writing: "Writing…",
    done: "Done",
    error: "Didn’t finish",
}

const STORE_KEY = "airt.v1"

function loadStore(): any {
    try {
        if (typeof window === "undefined") return {}
        return JSON.parse(window.localStorage.getItem(STORE_KEY) || "{}")
    } catch (e) {
        return {}
    }
}
function saveStore(data: any) {
    try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(data))
    } catch (e) {}
}
function parseModels(list: string): string[] {
    const items = (list || "").split(",").map((s) => s.trim()).filter(Boolean)
    const rest = items.filter((m) => m.toLowerCase() !== "auto")
    return ["Auto"].concat(rest)
}
function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}
function isBusy(s: Status) {
    return s !== "done" && s !== "error"
}

// ---------- Phone relay: end-to-end encrypted messages via Supabase Realtime ----------
type RelayConfig = { url: string; key: string; pass: string }

function b64(buf: ArrayBuffer | Uint8Array): string {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
    let s = ""
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
    return btoa(s)
}
function unb64(s: string): any {
    const bin = atob(s)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
}
async function relaySecrets(pass: string) {
    const enc = new TextEncoder()
    const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"])
    const key = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: enc.encode("roundtable-relay-v1"), iterations: 150000, hash: "SHA-256" },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    )
    const digest = await crypto.subtle.digest("SHA-256", enc.encode("roundtable-topic:" + pass))
    const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
    return { key, topic: "airt-" + hex.slice(0, 32) }
}
async function seal(key: CryptoKey, obj: any): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(obj)))
    return b64(iv) + "." + b64(ct)
}
async function unseal(key: CryptoKey, box: string): Promise<any> {
    const parts = box.split(".")
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(parts[0]) }, key, unb64(parts[1]))
    return JSON.parse(new TextDecoder().decode(pt))
}

class Relay {
    ws: WebSocket | null = null
    ref = 0
    hb: any = null
    retry: any = null
    closed = false
    joined = false
    topic = ""
    key: CryptoKey | null = null
    cfg: RelayConfig
    onMsg: (m: any) => void
    onState: (s: "connecting" | "open" | "closed") => void
    constructor(cfg: RelayConfig, onMsg: (m: any) => void, onState: (s: "connecting" | "open" | "closed") => void) {
        this.cfg = cfg
        this.onMsg = onMsg
        this.onState = onState
    }
    async start() {
        try {
            const s = await relaySecrets(this.cfg.pass)
            this.key = s.key
            this.topic = "realtime:" + s.topic
        } catch (e) {
            this.onState("closed")
            return
        }
        this.open()
    }
    open() {
        if (this.closed) return
        this.onState("connecting")
        const host = this.cfg.url.replace(/^https?:\/\//, "").replace(/\/+$/, "")
        let ws: WebSocket
        try {
            ws = new WebSocket("wss://" + host + "/realtime/v1/websocket?apikey=" + encodeURIComponent(this.cfg.key) + "&vsn=1.0.0")
        } catch (e) {
            this.onState("closed")
            return
        }
        this.ws = ws
        ws.onopen = () => {
            this.push(this.topic, "phx_join", {
                config: { broadcast: { self: false, ack: false }, presence: { key: "" }, postgres_changes: [], private: false },
                access_token: this.cfg.key,
            })
            clearInterval(this.hb)
            this.hb = setInterval(() => this.push("phoenix", "heartbeat", {}), 20000)
        }
        ws.onmessage = async (ev: MessageEvent) => {
            let m: any
            try {
                m = JSON.parse(ev.data)
            } catch (e) {
                return
            }
            if (m.topic !== this.topic) return
            if (m.event === "phx_reply" && m.payload && m.payload.status === "ok" && !this.joined) {
                this.joined = true
                this.onState("open")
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
            this.onState("connecting")
            clearTimeout(this.retry)
            this.retry = setTimeout(() => this.open(), 2500)
        }
        ws.onerror = () => {
            try {
                ws.close()
            } catch (e) {}
        }
    }
    push(topic: string, event: string, payload: any) {
        if (!this.ws || this.ws.readyState !== 1) return false
        this.ws.send(JSON.stringify({ topic, event, payload, ref: String(++this.ref) }))
        return true
    }
    async send(obj: any) {
        if (!this.key || !this.joined) return false
        const box = await seal(this.key, obj)
        return this.push(this.topic, "broadcast", { type: "broadcast", event: "box", payload: { box } })
    }
    stop() {
        this.closed = true
        clearInterval(this.hb)
        clearTimeout(this.retry)
        try {
            this.ws && this.ws.close()
        } catch (e) {}
    }
}

interface Props {
    extensionId: string
    claudeModels: string
    chatgptModels: string
    geminiModels: string
    museModels: string
    style?: React.CSSProperties
}

/**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function Roundtable(props: Props) {
    const { extensionId, style } = props
    const models: Record<ProviderId, string[]> = useMemo(
        () => ({
            claude: parseModels(props.claudeModels),
            chatgpt: parseModels(props.chatgptModels),
            gemini: parseModels(props.geminiModels),
            muse: parseModels(props.museModels),
        }),
        [props.claudeModels, props.chatgptModels, props.geminiModels, props.museModels]
    )

    const [conn, setConn] = useState<Conn>("checking")
    const [selected, setSelected] = useState<Record<ProviderId, boolean>>({ claude: true, chatgpt: true, gemini: true, muse: false })
    const [chosenModel, setChosenModel] = useState<Record<ProviderId, string>>({ claude: "Auto", chatgpt: "Auto", gemini: "Auto", muse: "Auto" })
    const [homeUrls, setHomeUrls] = useState<Record<ProviderId, string>>({ claude: "", chatgpt: "", gemini: "", muse: "" })
    const [freshChat, setFreshChat] = useState(false)
    const [notes, setNotes] = useState("")
    const [useNotes, setUseNotes] = useState(false)
    const [prompt, setPrompt] = useState("")
    const [runs, setRuns] = useState<Run[]>([])
    const [showSettings, setShowSettings] = useState(false)
    const [loaded, setLoaded] = useState(false)

    const portRef = useRef<any>(null)
    const connRef = useRef<Conn>("checking")
    const retryRef = useRef<any>(null)
    const scrollRef = useRef<HTMLDivElement>(null)
    const rootRef = useRef<HTMLDivElement>(null)
    const [narrow, setNarrow] = useState(false)

    // Phone layout under 640px, measured from the component itself.
    useEffect(() => {
        const el = rootRef.current
        if (!el || typeof ResizeObserver === "undefined") return
        const ro = new ResizeObserver((entries) => setNarrow(entries[0].contentRect.width < 640))
        ro.observe(el)
        return () => ro.disconnect()
    }, [])

    // Phone relay state
    const [relayCfg, setRelayCfg] = useState<RelayConfig>({ url: "", key: "", pass: "" })
    const [hostMode, setHostMode] = useState(false)
    const [relayState, setRelayState] = useState<"off" | "connecting" | "open" | "closed">("off")
    const [macOnline, setMacOnline] = useState(false)
    const relayRef = useRef<Relay | null>(null)
    const relayOnMsgRef = useRef<(m: any) => void>(() => {})
    const relayReadyRef = useRef(false)
    const runsRef = useRef<Run[]>([])
    const remoteRuns = useRef<Set<string>>(new Set())
    const sentRef = useRef<Record<string, string>>({})
    const ackedRef = useRef<Set<string>>(new Set())
    const macTimerRef = useRef<any>(null)
    const relayReady = !!(relayCfg.url && relayCfg.key && relayCfg.pass.length >= 8)
    relayReadyRef.current = relayReady

    // Restore saved choices and history (browser only).
    useEffect(() => {
        const s = loadStore()
        if (s.selected) setSelected((v) => ({ ...v, ...s.selected }))
        if (s.chosenModel) setChosenModel((v) => ({ ...v, ...s.chosenModel }))
        if (s.homeUrls) setHomeUrls((v) => ({ ...v, ...s.homeUrls }))
        if (typeof s.freshChat === "boolean") setFreshChat(s.freshChat)
        if (typeof s.notes === "string") setNotes(s.notes)
        if (typeof s.useNotes === "boolean") setUseNotes(s.useNotes)
        if (Array.isArray(s.runs)) setRuns(s.runs)
        if (s.relayCfg && typeof s.relayCfg === "object") setRelayCfg((v) => ({ ...v, ...s.relayCfg }))
        if (typeof s.hostMode === "boolean") setHostMode(s.hostMode)
        setLoaded(true)
    }, [])

    useEffect(() => {
        if (!loaded) return
        const keep = runs.slice(-20).map((r) => {
            const results: Record<string, Result> = {}
            Object.keys(r.results).forEach((k) => {
                const v = r.results[k]
                results[k] = isBusy(v.status) ? { ...v, status: "error", error: "Page was closed before this finished." } : v
            })
            return { ...r, results }
        })
        saveStore({ selected, chosenModel, homeUrls, freshChat, notes, useNotes, runs: keep, relayCfg, hostMode })
    }, [loaded, selected, chosenModel, homeUrls, freshChat, notes, useNotes, runs, relayCfg, hostMode])

    useEffect(() => {
        if (!loaded || !relayReady) {
            setRelayState("off")
            return
        }
        const r = new Relay(relayCfg, (m) => relayOnMsgRef.current(m), (st) => setRelayState(st))
        relayRef.current = r
        r.start()
        return () => {
            r.stop()
            if (relayRef.current === r) relayRef.current = null
        }
    }, [loaded, relayReady, relayCfg.url, relayCfg.key, relayCfg.pass])

    const updateResult = useCallback((jobId: string, provider: string, patch: Partial<Result>) => {
        setRuns((prev) =>
            prev.map((r) => {
                if (r.id !== jobId || !r.results[provider]) return r
                return { ...r, results: { ...r.results, [provider]: { ...r.results[provider], ...patch } } }
            })
        )
    }, [])

    const updateResultIf = useCallback((jobId: string, provider: string, ifStatus: Status, patch: Partial<Result>) => {
        setRuns((prev) =>
            prev.map((r) => {
                if (r.id !== jobId || !r.results[provider] || r.results[provider].status !== ifStatus) return r
                return { ...r, results: { ...r.results, [provider]: { ...r.results[provider], ...patch } } }
            })
        )
    }, [])

    const onMessage = useCallback(
        (msg: any) => {
            if (!msg || !msg.type) return
            if (msg.type === "hello") {
                connRef.current = "connected"
                setConn("connected")
            } else if (msg.type === "denied") {
                connRef.current = "denied"
                setConn("denied")
            } else if (msg.type === "progress") {
                const patch: Partial<Result> = { status: msg.status }
                if (msg.text) patch.text = msg.text
                if (msg.warning) patch.warning = msg.warning
                updateResult(msg.jobId, msg.provider, patch)
            } else if (msg.type === "done") {
                updateResult(msg.jobId, msg.provider, { status: "done", text: msg.text || "", warning: msg.warning || undefined })
            } else if (msg.type === "error") {
                updateResult(msg.jobId, msg.provider, { status: "error", error: msg.error })
            }
        },
        [updateResult]
    )

    const connect = useCallback(() => {
        if (typeof window === "undefined") return
        const rt = typeof chrome !== "undefined" ? chrome.runtime : undefined
        if (!rt || !rt.connect || !extensionId) {
            connRef.current = "missing"
            setConn("missing")
            return
        }
        try {
            const port = rt.connect(extensionId.trim())
            port.onMessage.addListener(onMessage)
            port.onDisconnect.addListener(() => {
                void (rt.lastError && rt.lastError.message)
                const was = connRef.current
                portRef.current = null
                if (was === "denied") return
                connRef.current = "missing"
                setConn("missing")
                if (was === "connected") {
                    clearTimeout(retryRef.current)
                    retryRef.current = setTimeout(connect, 1200)
                }
            })
            portRef.current = port
            port.postMessage({ type: "hello" })
        } catch (e) {
            connRef.current = "missing"
            setConn("missing")
        }
    }, [extensionId, onMessage])

    useEffect(() => {
        connect()
        return () => {
            clearTimeout(retryRef.current)
            try {
                portRef.current && portRef.current.disconnect()
            } catch (e) {}
            portRef.current = null
        }
    }, [connect])

    useEffect(() => {
        const el = scrollRef.current
        if (el && runs.length) el.scrollTop = el.scrollHeight
    }, [runs.length])

    const startRun = useCallback(
        (text: string, shown: string, targets: ProviderId[], fresh: boolean, opts?: { id?: string; models?: Record<string, string> }) => {
            if (!targets.length || !text.trim()) return
            if (!portRef.current) connect()
            const port = portRef.current
            const relay = relayRef.current
            const viaMac = !port && !!relay && relay.joined
            const id = (opts && opts.id) || newId()
            const modelFor = (t: ProviderId) => (opts && opts.models && opts.models[t]) || chosenModel[t] || "Auto"
            const results: Record<string, Result> = {}
            targets.forEach((t) => {
                results[t] =
                    port || viaMac
                        ? { status: "queued", text: "", model: modelFor(t) }
                        : {
                              status: "error",
                              text: "",
                              model: modelFor(t),
                              error: relayReadyRef.current
                                  ? "Can’t reach the relay right now. Check your connection and try again."
                                  : "The Roundtable extension isn’t connected.",
                          }
            })
            setRuns((prev) => prev.concat([{ id, prompt: text, shown, at: Date.now(), targets, results }]))
            if (port) {
                port.postMessage({
                    type: "run",
                    jobId: id,
                    prompt: text,
                    targets: targets.map((t) => ({ provider: t, model: modelFor(t), newChat: fresh, homeUrl: homeUrls[t] || "" })),
                })
            } else if (viaMac && relay) {
                relay.send({ t: "req", id, prompt: text, shown, fresh, targets: targets.map((t) => ({ provider: t, model: modelFor(t) })) })
                setTimeout(() => {
                    if (ackedRef.current.has(id)) return
                    targets.forEach((t) =>
                        updateResultIf(id, t, "queued", { status: "error", error: "Your Mac didn’t answer. Is it awake with Roundtable open in Chrome?" })
                    )
                }, 15000)
            }
        },
        [chosenModel, homeUrls, connect, updateResultIf]
    )

    const isHost = hostMode && conn === "connected" && relayState === "open"
    const isRemote = conn !== "connected" && relayReady
    runsRef.current = runs

    const markMac = () => {
        setMacOnline(true)
        clearTimeout(macTimerRef.current)
        macTimerRef.current = setTimeout(() => setMacOnline(false), 75000)
    }

    relayOnMsgRef.current = (m: any) => {
        const relay = relayRef.current
        if (!m || !m.t || !relay) return
        if (hostMode && connRef.current === "connected") {
            if (m.t === "ping") {
                relay.send({ t: "pong" })
            } else if (m.t === "req" && typeof m.id === "string" && typeof m.prompt === "string" && Array.isArray(m.targets)) {
                relay.send({ t: "ack", id: m.id })
                if (remoteRuns.current.has(m.id)) return
                remoteRuns.current.add(m.id)
                const models: Record<string, string> = {}
                const targets: ProviderId[] = []
                m.targets.forEach((x: any) => {
                    if (x && NAME[x.provider as ProviderId]) {
                        targets.push(x.provider)
                        models[x.provider] = typeof x.model === "string" ? x.model : "Auto"
                    }
                })
                startRun(m.prompt, typeof m.shown === "string" ? m.shown : m.prompt, targets, !!m.fresh, { id: m.id, models })
            } else if (m.t === "sync" && Array.isArray(m.ids)) {
                m.ids.forEach((id: string) => {
                    if (!remoteRuns.current.has(id)) return
                    Object.keys(sentRef.current).forEach((k) => {
                        if (k.indexOf(id + ":") === 0) delete sentRef.current[k]
                    })
                })
            }
        } else if (connRef.current !== "connected") {
            if (m.t === "pong") {
                markMac()
            } else if (m.t === "ack" && typeof m.id === "string") {
                ackedRef.current.add(m.id)
                markMac()
            } else if (m.t === "res" && typeof m.id === "string" && typeof m.provider === "string") {
                ackedRef.current.add(m.id)
                markMac()
                updateResult(m.id, m.provider, { status: m.status, text: m.text || "", warning: m.warning || undefined, error: m.error || undefined })
            }
        }
    }

    // iMac side: pass progress on remote requests back to the phone.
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
                    const sig = r.status + ":" + r.text.length + ":" + (r.warning || "") + ":" + (r.error || "")
                    const k = run.id + ":" + t
                    if (sentRef.current[k] === sig) return
                    sentRef.current[k] = sig
                    relay.send({ t: "res", id: run.id, provider: t, status: r.status, text: r.text, warning: r.warning, error: r.error })
                })
            })
        }, 1500)
        return () => clearInterval(timer)
    }, [isHost])

    // Phone side: check the Mac is there, and catch up after a reconnect.
    useEffect(() => {
        if (!isRemote || relayState !== "open") return
        const relay = relayRef.current
        if (!relay) return
        const busy = runsRef.current.filter((r) => r.targets.some((t) => isBusy(r.results[t].status))).map((r) => r.id)
        relay.send({ t: "ping" })
        if (busy.length) relay.send({ t: "sync", ids: busy })
        const timer = setInterval(() => relay.send({ t: "ping" }), 30000)
        return () => clearInterval(timer)
    }, [isRemote, relayState])

    const activeTargets = PROVIDERS.map((p) => p.id).filter((id) => selected[id])
    const running = runs.some((r) => r.targets.some((t) => isBusy(r.results[t].status)))
    const canSend = !!prompt.trim() && activeTargets.length > 0

    const send = () => {
        if (!canSend) return
        const body = prompt.trim()
        const full = useNotes && notes.trim() ? "Project context:\n" + notes.trim() + "\n\n---\n\n" + body : body
        startRun(full, body, activeTargets, freshChat)
        setPrompt("")
    }

    const relay = (run: Run, from: ProviderId, to: ProviderId) => {
        const answer = run.results[from].text
        const text =
            "Here is " + NAME[from] + "’s answer to this question:\n\n“" + run.shown + "”\n\n---\n\n" + answer +
            "\n\n---\n\nReview it. Point out anything wrong or missing, then give an improved answer."
        startRun(text, "Review " + NAME[from] + "’s answer → " + NAME[to], [to], false)
    }

    const toggle = (id: ProviderId) => setSelected((s) => ({ ...s, [id]: !s[id] }))

    // ---------- UI ----------

    const pill = (on: boolean): React.CSSProperties => ({
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "6px 6px 6px 12px",
        borderRadius: 999,
        border: "1px solid " + (on ? C.borderStrong : C.border),
        background: on ? C.raised : "transparent",
        color: on ? C.text : C.muted,
        transition: "all .15s ease",
        flexShrink: 0,
    })

    const smallBtn: React.CSSProperties = {
        background: "transparent",
        border: "1px solid " + C.border,
        color: C.muted,
        borderRadius: 8,
        padding: "5px 9px",
        fontSize: 12,
        cursor: "pointer",
        fontFamily: "inherit",
    }

    const connLabel = isRemote
        ? relayState !== "open"
            ? "Connecting to your Mac…"
            : macOnline
            ? "Via your Mac"
            : "Mac offline"
        : conn === "connected"
        ? isHost
            ? "Connected · phone relay on"
            : "Connected"
        : conn === "checking"
        ? "Checking…"
        : conn === "denied"
        ? "Blocked by extension"
        : "Extension not found"
    const connColor = isRemote
        ? relayState === "open" && macOnline
            ? "#4ADE80"
            : relayState === "open"
            ? "#F87171"
            : C.muted
        : conn === "connected"
        ? "#4ADE80"
        : conn === "checking"
        ? C.muted
        : "#F87171"

    return (
        <div
            ref={rootRef}
            style={{
                ...style,
                position: "relative",
                width: "100%",
                height: "100%",
                minHeight: 560,
                display: "flex",
                flexDirection: "column",
                background: C.bg,
                color: C.text,
                fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif",
                fontSize: 14,
                overflow: "hidden",
            }}
        >
            <style>{
                "@keyframes airtPulse{0%,100%{opacity:.35}50%{opacity:1}}" +
                ".airt-scroll::-webkit-scrollbar{width:10px}.airt-scroll::-webkit-scrollbar-thumb{background:#26262C;border-radius:10px;border:3px solid #0D0D0F}" +
                ".airt-select{appearance:none;-webkit-appearance:none;background:#0D0D0F;color:#EDEDEF;border:1px solid #26262C;border-radius:999px;padding:4px 22px 4px 10px;font:inherit;font-size:12px;cursor:pointer;background-image:linear-gradient(45deg,transparent 50%,#8B8B94 50%),linear-gradient(135deg,#8B8B94 50%,transparent 50%);background-position:calc(100% - 11px) 50%,calc(100% - 7px) 50%;background-size:4px 4px;background-repeat:no-repeat}" +
                ".airt-select:disabled{opacity:.4;cursor:default}" +
                ".airt-input:focus{outline:none;border-color:#4A4A52 !important}" +
                ".airt-btn:hover{border-color:#34343B !important;color:#EDEDEF !important}"
            }</style>

            {/* Header */}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: narrow ? "12px 14px" : "16px 24px",
                    borderBottom: "1px solid " + C.border,
                    flexShrink: 0,
                }}
            >
                <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                    <div style={{ fontSize: 17, fontWeight: 650, letterSpacing: "-0.02em" }}>Roundtable</div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {PROVIDERS.map((p) => (
                            <span key={p.id} title={p.name} style={{ width: 7, height: 7, borderRadius: 7, background: p.tint, display: "inline-block" }} />
                        ))}
                    </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            fontSize: 12,
                            color: C.muted,
                            padding: "6px 10px",
                            border: "1px solid " + C.border,
                            borderRadius: 999,
                        }}
                    >
                        <span style={{ width: 7, height: 7, borderRadius: 7, background: connColor }} />
                        {narrow ? null : connLabel}
                    </div>
                    {conn !== "connected" && !narrow && !isRemote && (
                        <button className="airt-btn" style={smallBtn} onClick={connect}>
                            Retry
                        </button>
                    )}
                    <button className="airt-btn" style={smallBtn} onClick={() => setShowSettings((v) => !v)}>
                        {showSettings ? (narrow ? "Close" : "Close settings") : "Settings"}
                    </button>
                </div>
            </div>

            {/* Conversation */}
            <div ref={scrollRef} className="airt-scroll" style={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
                <div style={{ maxWidth: 1180, margin: "0 auto", padding: narrow ? "18px 14px 14px" : "28px 24px 24px", display: "flex", flexDirection: "column", gap: 28 }}>
                    {runs.length === 0 && <EmptyState conn={conn} extensionId={extensionId} narrow={narrow} viaMac={isRemote} />}
                    {runs.map((run) => (
                        <div key={run.id} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                            <div style={{ display: "flex", justifyContent: "flex-end" }}>
                                <div
                                    style={{
                                        maxWidth: narrow ? "88%" : "70%",
                                        background: C.raised,
                                        border: "1px solid " + C.border,
                                        borderRadius: 14,
                                        padding: "10px 14px",
                                        whiteSpace: "pre-wrap",
                                        lineHeight: 1.5,
                                    }}
                                >
                                    {run.shown}
                                </div>
                            </div>
                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                                    gap: 12,
                                    alignItems: "start",
                                }}
                            >
                                {run.targets.map((t) => {
                                    const r = run.results[t]
                                    return (
                                        <div
                                            key={t}
                                            style={{
                                                background: C.surface,
                                                border: "1px solid " + C.border,
                                                borderRadius: 14,
                                                display: "flex",
                                                flexDirection: "column",
                                                minWidth: 0,
                                            }}
                                        >
                                            <div
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    justifyContent: "space-between",
                                                    padding: "10px 14px",
                                                    borderBottom: "1px solid " + C.border,
                                                    gap: 8,
                                                }}
                                            >
                                                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                                                    <span style={{ width: 8, height: 8, borderRadius: 8, background: TINT[t], flexShrink: 0 }} />
                                                    <span style={{ fontWeight: 600 }}>{NAME[t]}</span>
                                                    <span style={{ color: C.faint, fontSize: 12 }}>{r.model}</span>
                                                </div>
                                                <span
                                                    style={{
                                                        fontSize: 12,
                                                        color: r.status === "error" ? "#F87171" : C.muted,
                                                        animation: isBusy(r.status) ? "airtPulse 1.4s ease-in-out infinite" : "none",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {STATUS_LABEL[r.status]}
                                                </span>
                                            </div>
                                            <div
                                                style={{
                                                    padding: "12px 14px",
                                                    whiteSpace: "pre-wrap",
                                                    lineHeight: 1.6,
                                                    maxHeight: 460,
                                                    overflowY: "auto",
                                                    overflowWrap: "anywhere",
                                                    color: r.text ? C.text : C.faint,
                                                }}
                                                className="airt-scroll"
                                            >
                                                {r.text || (r.status === "error" ? r.error : "…")}
                                            </div>
                                            {r.warning && (
                                                <div style={{ padding: "0 14px 10px", fontSize: 12, color: "#FBBF24" }}>{r.warning}</div>
                                            )}
                                            {r.status === "done" && r.text && (
                                                <div
                                                    style={{
                                                        display: "flex",
                                                        flexWrap: "wrap",
                                                        gap: 6,
                                                        padding: "10px 14px",
                                                        borderTop: "1px solid " + C.border,
                                                    }}
                                                >
                                                    <button
                                                        className="airt-btn"
                                                        style={smallBtn}
                                                        onClick={() => navigator.clipboard && navigator.clipboard.writeText(r.text)}
                                                    >
                                                        Copy
                                                    </button>
                                                    {PROVIDERS.filter((p) => p.id !== t).map((p) => (
                                                        <button
                                                            key={p.id}
                                                            className="airt-btn"
                                                            style={smallBtn}
                                                            onClick={() => relay(run, t, p.id)}
                                                            title={"Send this answer to " + p.name + " to review"}
                                                        >
                                                            Ask {p.name} to review
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Composer */}
            <div style={{ flexShrink: 0, padding: narrow ? "0 10px 10px" : "0 24px 20px" }}>
                <div
                    style={{
                        maxWidth: 1180,
                        margin: "0 auto",
                        background: C.surface,
                        border: "1px solid " + C.border,
                        borderRadius: 18,
                        padding: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                        boxShadow: "0 1px 2px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.25)",
                    }}
                >
                    <div
                        className="airt-scroll"
                        style={{ display: "flex", flexWrap: narrow ? "nowrap" : "wrap", overflowX: narrow ? "auto" : "visible", gap: 8, paddingBottom: narrow ? 2 : 0 }}
                    >
                        {PROVIDERS.map((p) => {
                            const on = !!selected[p.id]
                            return (
                                <div key={p.id} style={pill(on)}>
                                    <button
                                        onClick={() => toggle(p.id)}
                                        aria-pressed={on}
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 8,
                                            background: "transparent",
                                            border: 0,
                                            color: "inherit",
                                            font: "inherit",
                                            cursor: "pointer",
                                            padding: 0,
                                        }}
                                    >
                                        <span
                                            style={{
                                                width: 14,
                                                height: 14,
                                                borderRadius: 4,
                                                border: "1.5px solid " + (on ? p.tint : C.faint),
                                                background: on ? p.tint : "transparent",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                color: "#0D0D0F",
                                                fontSize: 10,
                                                fontWeight: 800,
                                            }}
                                        >
                                            {on ? "✓" : ""}
                                        </span>
                                        <span style={{ fontWeight: 550 }}>{p.name}</span>
                                        {p.id === "muse" && (
                                            <span style={{ fontSize: 10, color: C.faint, border: "1px solid " + C.border, borderRadius: 6, padding: "1px 5px" }}>
                                                beta
                                            </span>
                                        )}
                                    </button>
                                    <select
                                        className="airt-select"
                                        disabled={!on}
                                        value={chosenModel[p.id]}
                                        onChange={(e) => setChosenModel((m) => ({ ...m, [p.id]: e.target.value }))}
                                        aria-label={p.name + " model"}
                                    >
                                        {models[p.id].concat(models[p.id].indexOf(chosenModel[p.id]) < 0 ? [chosenModel[p.id]] : []).map((m) => (
                                            <option key={m} value={m}>
                                                {m}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )
                        })}
                    </div>
                    <textarea
                        className="airt-input"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                                e.preventDefault()
                                send()
                            }
                        }}
                        placeholder={activeTargets.length ? "Ask " + activeTargets.map((t) => NAME[t]).join(", ") + "…" : "Pick at least one AI above"}
                        rows={narrow ? 2 : 3}
                        style={{
                            width: "100%",
                            boxSizing: "border-box",
                            resize: "none",
                            background: "transparent",
                            border: "1px solid transparent",
                            borderRadius: 10,
                            color: C.text,
                            font: "inherit",
                            fontSize: narrow ? 16 : 15,
                            lineHeight: 1.5,
                            padding: "6px 8px",
                        }}
                    />
                    <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                        <Toggle label="Fresh chat" on={freshChat} onChange={setFreshChat} />
                        <Toggle label="Add project notes" on={useNotes} onChange={setUseNotes} disabled={!notes.trim()} />
                        <div style={{ flex: 1 }} />
                        <span style={{ color: C.faint, fontSize: 12 }}>{running ? "Working…" : narrow ? "" : "⌘ Enter to send"}</span>
                        <button
                            onClick={send}
                            disabled={!canSend}
                            style={{
                                background: canSend ? C.text : C.raised,
                                color: canSend ? C.bg : C.faint,
                                border: 0,
                                borderRadius: 10,
                                padding: "9px 18px",
                                fontWeight: 650,
                                fontFamily: "inherit",
                                fontSize: 14,
                                cursor: canSend ? "pointer" : "default",
                                marginLeft: "auto",
                            }}
                        >
                            Send
                        </button>
                    </div>
                </div>
            </div>

            {/* Settings sheet */}
            {showSettings && (
                <div
                    style={{
                        position: "absolute",
                        top: narrow ? 54 : 62,
                        right: narrow ? 8 : 16,
                        width: narrow ? "calc(100% - 16px)" : 400,
                        boxSizing: "border-box",
                        maxWidth: "calc(100% - 32px)",
                        maxHeight: "calc(100% - 80px)",
                        overflowY: "auto",
                        background: C.surface,
                        border: "1px solid " + C.borderStrong,
                        borderRadius: 16,
                        padding: 18,
                        display: "flex",
                        flexDirection: "column",
                        gap: 16,
                        boxShadow: "0 2px 4px rgba(0,0,0,.4), 0 16px 40px rgba(0,0,0,.45)",
                        zIndex: 5,
                    }}
                    className="airt-scroll"
                >
                    <div>
                        <div style={{ fontWeight: 650, marginBottom: 4 }}>Shared project</div>
                        <div style={{ color: C.muted, fontSize: 12, lineHeight: 1.5 }}>
                            Paste a project link for each AI (a Claude project, a ChatGPT project, a Gemini Gem, a Muse goal). With “Fresh chat” on, new chats start
                            inside it. Leave empty for a normal new chat.
                        </div>
                    </div>
                    {PROVIDERS.map((p) => (
                        <label key={p.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            <span style={{ fontSize: 12, color: C.muted, display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ width: 7, height: 7, borderRadius: 7, background: p.tint }} />
                                {p.name} start link
                            </span>
                            <input
                                className="airt-input"
                                value={homeUrls[p.id]}
                                onChange={(e) => setHomeUrls((h) => ({ ...h, [p.id]: e.target.value.trim() }))}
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
                    <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid " + C.border, borderBottom: "1px solid " + C.border, padding: "16px 0" }}>
                        <div>
                            <div style={{ fontWeight: 650, marginBottom: 4 }}>Phone relay</div>
                            <div style={{ color: C.muted, fontSize: 12, lineHeight: 1.5 }}>
                                Lets your iPhone send through your iMac. Enter the same three values on both, then turn on “This computer answers” on the
                                iMac. Everything is encrypted with your passphrase before it leaves the device.
                            </div>
                        </div>
                        <input
                            className="airt-input"
                            value={relayCfg.url}
                            onChange={(e) => setRelayCfg((c) => ({ ...c, url: e.target.value.trim() }))}
                            placeholder="Supabase project URL (https://….supabase.co)"
                            style={inputStyle}
                        />
                        <input
                            className="airt-input"
                            value={relayCfg.key}
                            onChange={(e) => setRelayCfg((c) => ({ ...c, key: e.target.value.trim() }))}
                            placeholder="Supabase publishable (anon) key"
                            style={inputStyle}
                        />
                        <input
                            className="airt-input"
                            type="password"
                            value={relayCfg.pass}
                            onChange={(e) => setRelayCfg((c) => ({ ...c, pass: e.target.value }))}
                            placeholder="Passphrase (at least 8 characters)"
                            style={inputStyle}
                        />
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                            <Toggle
                                label="This computer answers for my phone"
                                on={hostMode}
                                onChange={setHostMode}
                                disabled={conn !== "connected"}
                                hint="Needs the Roundtable extension on this computer"
                            />
                            <span style={{ fontSize: 12, color: relayState === "open" ? "#4ADE80" : C.faint }}>
                                {relayState === "open" ? "Relay on" : relayState === "connecting" ? "Connecting…" : relayReady ? "Not connected" : "Off"}
                            </span>
                        </div>
                    </div>
                    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <span style={{ fontWeight: 650 }}>Project notes</span>
                        <span style={{ color: C.muted, fontSize: 12, lineHeight: 1.5 }}>
                            Context added to the top of a message when “Add project notes” is on, so they all start from the same brief.
                        </span>
                        <textarea
                            className="airt-input"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows={5}
                            placeholder="Goal, audience, constraints, links…"
                            style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
                        />
                    </label>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {PROVIDERS.map((p) => (
                            <button
                                key={p.id}
                                className="airt-btn"
                                style={smallBtn}
                                onClick={() => portRef.current && portRef.current.postMessage({ type: "openSite", provider: p.id })}
                            >
                                Open {p.name} tab
                            </button>
                        ))}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid " + C.border, paddingTop: 14 }}>
                        <span style={{ color: C.faint, fontSize: 12 }}>Saved in this browser only</span>
                        <button className="airt-btn" style={smallBtn} onClick={() => setRuns([])}>
                            Clear history
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}

const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    background: "#0D0D0F",
    border: "1px solid #26262C",
    borderRadius: 10,
    color: "#EDEDEF",
    font: "inherit",
    fontSize: 13,
    padding: "8px 10px",
}

function Toggle(props: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: string }) {
    const { label, on, onChange, disabled } = props
    return (
        <button
            onClick={() => !disabled && onChange(!on)}
            aria-pressed={on}
            title={disabled ? props.hint || "Add notes in Settings first" : undefined}
            style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "transparent",
                border: 0,
                padding: 0,
                color: disabled ? "#5E5E66" : "#8B8B94",
                font: "inherit",
                fontSize: 13,
                cursor: disabled ? "default" : "pointer",
            }}
        >
            <span
                style={{
                    width: 28,
                    height: 16,
                    borderRadius: 16,
                    background: on && !disabled ? "#EDEDEF" : "#26262C",
                    display: "flex",
                    alignItems: "center",
                    padding: 2,
                    boxSizing: "border-box",
                    justifyContent: on && !disabled ? "flex-end" : "flex-start",
                    transition: "all .15s ease",
                }}
            >
                <span style={{ width: 12, height: 12, borderRadius: 12, background: on && !disabled ? "#0D0D0F" : "#5E5E66" }} />
            </span>
            {label}
        </button>
    )
}

function EmptyState(props: { conn: Conn; extensionId: string; narrow?: boolean; viaMac?: boolean }) {
    const { conn, narrow, viaMac } = props
    const steps = [
        ["Install the extension", "Load the Roundtable Bridge folder in chrome://extensions with Developer mode on."],
        ["Sign in once", "Open ChatGPT, Claude, Gemini and Muse in this browser and sign in to each."],
        ["Pick and ask", "Choose who answers and which model, then send. Replies appear side by side."],
    ]
    return (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: narrow ? "28px 0 12px" : "64px 0 24px", gap: 14 }}>
            <div style={{ fontSize: narrow ? 26 : 34, fontWeight: 650, letterSpacing: "-0.03em", lineHeight: 1.1 }}>Ask once. Pick who answers.</div>
            <div style={{ color: "#8B8B94", maxWidth: 520, lineHeight: 1.6 }}>
                Your Claude, ChatGPT, Gemini and Muse accounts, working from one box. Send to one or all of them, then pass an answer to another for a
                second opinion.
            </div>
            {narrow && conn !== "connected" && (
                <div
                    style={{
                        marginTop: 8,
                        background: "#1B1B1F",
                        border: "1px solid #34343B",
                        borderRadius: 12,
                        padding: "10px 14px",
                        fontSize: 13,
                        lineHeight: 1.5,
                        maxWidth: 520,
                        textAlign: "left",
                    }}
                >
                    {viaMac
                        ? "Messages go through your iMac. Keep it awake with Roundtable open in Chrome."
                        : "To use Roundtable on your phone, turn on Phone relay in Settings, here and on your iMac."}
                </div>
            )}
            {conn !== "connected" && !narrow && (
                <div
                    style={{
                        marginTop: 24,
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                        gap: 12,
                        width: "100%",
                        maxWidth: 820,
                        textAlign: "left",
                    }}
                >
                    {steps.map((s, i) => (
                        <div key={i} style={{ background: "#151518", border: "1px solid #26262C", borderRadius: 14, padding: 16 }}>
                            <div style={{ color: "#5E5E66", fontSize: 12, marginBottom: 8 }}>Step {i + 1}</div>
                            <div style={{ fontWeight: 600, marginBottom: 6 }}>{s[0]}</div>
                            <div style={{ color: "#8B8B94", fontSize: 13, lineHeight: 1.5 }}>{s[1]}</div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

addPropertyControls(Roundtable, {
    extensionId: { type: ControlType.String, title: "Extension ID", defaultValue: "bahhgndokmgocepfnomapdnopbicpbgk" },
    claudeModels: { type: ControlType.String, title: "Claude models", defaultValue: "Auto, Opus, Sonnet, Haiku", description: "Comma separated. Matched against the names in Claude’s model menu." },
    chatgptModels: { type: ControlType.String, title: "ChatGPT models", defaultValue: "Auto, Instant, Thinking, Pro" },
    geminiModels: { type: ControlType.String, title: "Gemini models", defaultValue: "Auto, Fast, Thinking, Pro" },
    museModels: { type: ControlType.String, title: "Muse models", defaultValue: "Auto" },
})
