// Roundtable: one box for Claude, ChatGPT, Gemini and Muse, sent through the Roundtable Bridge extension.
// Started as a Framer code component; this is now the source of truth. Build with source/build.sh.
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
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
} from "./projects.js"
const PROVIDERS = [
    {
        id: "claude",
        name: "Claude",
        tint: "#D97757",
    },
    {
        id: "chatgpt",
        name: "ChatGPT",
        tint: "#10A37F",
    },
    {
        id: "gemini",
        name: "Gemini",
        tint: "#5B8DEF",
    },
    {
        id: "muse",
        name: "Muse",
        tint: "#F472B6",
    },
]
const NAME = {
    claude: "Claude",
    chatgpt: "ChatGPT",
    gemini: "Gemini",
    muse: "Muse",
}
const TINT = {
    claude: "#D97757",
    chatgpt: "#10A37F",
    gemini: "#5B8DEF",
    muse: "#F472B6",
}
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
const STATUS_LABEL = {
    queued: "Queued",
    opening: "Opening tab…",
    starting: "Getting ready…",
    attaching: "Attaching files…",
    sent: "Waiting for reply…",
    writing: "Writing…",
    done: "Done",
    error: "Didn’t finish",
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
function newerOrSame(v, want) {
    const a = (v || "0").split(".").map(Number)
    const b = want.split(".").map(Number)
    for (let i = 0; i < 3; i++) {
        if ((a[i] || 0) > (b[i] || 0)) return true
        if ((a[i] || 0) < (b[i] || 0)) return false
    }
    return true
}
function loadStore() {
    try {
        if (typeof window === "undefined") return {}
        return JSON.parse(window.localStorage.getItem(STORE_KEY) || "{}")
    } catch (e) {
        return {}
    }
}
function saveStore(data) {
    try {
        window.localStorage.setItem(STORE_KEY, JSON.stringify(data))
    } catch (e) {}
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
function isBusy(s) {
    return s !== "done" && s !== "error"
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
class Relay {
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
        let ws
        try {
            ws = new WebSocket("wss://" + host + "/realtime/v1/websocket?apikey=" + encodeURIComponent(this.cfg.key) + "&vsn=1.0.0")
        } catch (e) {
            this.onState("closed")
            return
        }
        this.ws = ws
        ws.onopen = () => {
            this.push(this.topic, "phx_join", {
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
                access_token: this.cfg.key,
            })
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
    push(topic, event, payload) {
        if (!this.ws || this.ws.readyState !== 1) return false
        this.ws.send(
            JSON.stringify({
                topic,
                event,
                payload,
                ref: String(++this.ref),
            }),
        )
        return true
    }
    async send(obj) {
        if (!this.key || !this.joined) return false
        const box = await seal(this.key, obj)
        return this.push(this.topic, "broadcast", {
            type: "broadcast",
            event: "box",
            payload: {
                box,
            },
        })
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
        this.topic = ""
        this.key = null
        this.cfg = void 0
        this.onMsg = void 0
        this.onState = void 0
        this.cfg = cfg
        this.onMsg = onMsg
        this.onState = onState
    }
} /**
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function Roundtable(props) {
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
    const [freshChat, setFreshChat] = useState(false)
    const [notes, setNotes] = useState("")
    const [useNotes, setUseNotes] = useState(false)
    const [prompt, setPrompt] = useState("")
    const [runs, setRuns] = useState([])
    const [showSettings, setShowSettings] = useState(false)
    const [loaded, setLoaded] = useState(false)
    const [mode, setMode] = useState("chat")
    const [modePicks, setModePicks] = useState({})
    const [files, setFiles] = useState([])
    const [fileNote, setFileNote] = useState("")
    const [dragging, setDragging] = useState(false)
    const fileInputRef = useRef(null)
    const [extVersion, setExtVersion] = useState("")
    // One AI at a time unless "Compare" is on; then answers show as tabs.
    const [multi, setMulti] = useState(false)
    // Projects keep a log (ROUNDTABLE.md) that every AI is given as context.
    const [projects, setProjects] = useState([])
    const [activeProject, setActiveProject] = useState("")
    const [threadFor, setThreadFor] = useState({}) // project id -> the chat open in it
    const [ghToken, setGhToken] = useState("")
    const [ghLogin, setGhLogin] = useState("")
    const [ghNote, setGhNote] = useState("")
    const [sheet, setSheet] = useState("") // "", "projects", "connectors" or "log"
    const [newProj, setNewProj] = useState({ name: "", brief: "", repoMode: "new", existing: "" })
    const [projNote, setProjNote] = useState("")
    const [projBusy, setProjBusy] = useState(false)
    const [confirmRemove, setConfirmRemove] = useState("")
    const [connectors, setConnectors] = useState({})
    const [connBusy, setConnBusy] = useState({})
    const [tabFor, setTabFor] = useState({})
    const logQueue = useRef(Promise.resolve())
    const projectsRef = useRef([])
    const pendingRef = useRef({})
    const portRef = useRef(null)
    const connRef = useRef("checking")
    const retryRef = useRef(null)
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
    })
    const [hostMode, setHostMode] = useState(false)
    const [relayState, setRelayState] = useState("off")
    const [macOnline, setMacOnline] = useState(false)
    const relayRef = useRef(null)
    const relayOnMsgRef = useRef(() => {})
    const relayReadyRef = useRef(false)
    const runsRef = useRef([])
    const remoteRuns = useRef(new Set())
    const sentRef = useRef({})
    const ackedRef = useRef(new Set())
    const macTimerRef = useRef(null)
    const relayReady = !!(relayCfg.url && relayCfg.key && relayCfg.pass.length >= 8)
    relayReadyRef.current = relayReady // Restore saved choices and history (browser only).
    useEffect(() => {
        const s = loadStore()
        if (s.selected)
            setSelected((v) => {
                const merged = { ...v, ...s.selected }
                if (s.multi) return merged
                const one = PROVIDERS.map((p) => p.id).find((id) => merged[id]) || "claude"
                return { claude: false, chatgpt: false, gemini: false, muse: false, [one]: true }
            })
        if (typeof s.multi === "boolean") setMulti(s.multi)
        if (Array.isArray(s.projects)) {
            setProjects(s.projects)
            projectsRef.current = s.projects
        }
        if (typeof s.activeProject === "string") setActiveProject(s.activeProject)
        if (s.threadFor && typeof s.threadFor === "object") setThreadFor(s.threadFor)
        if (typeof s.ghToken === "string") setGhToken(s.ghToken)
        if (typeof s.ghLogin === "string") setGhLogin(s.ghLogin)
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
        if (typeof s.freshChat === "boolean") setFreshChat(s.freshChat)
        if (typeof s.notes === "string") setNotes(s.notes)
        if (typeof s.useNotes === "boolean") setUseNotes(s.useNotes)
        if (Array.isArray(s.runs)) setRuns(s.runs)
        if (s.relayCfg && typeof s.relayCfg === "object")
            setRelayCfg((v) => ({
                ...v,
                ...s.relayCfg,
            }))
        if (typeof s.hostMode === "boolean") setHostMode(s.hostMode)
        if (s.mode && MODES.some((m) => m.id === s.mode)) setMode(s.mode)
        if (s.modePicks && typeof s.modePicks === "object") setModePicks(s.modePicks)
        setLoaded(true)
    }, [])
    useEffect(() => {
        if (!loaded) return
        const keep = runs.slice(-80).map((r) => {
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
                if (base.logging) base = { ...base, logging: false, logError: "Page was closed before this was saved to the log." } // Pictures are kept for this visit only, so saved history stays small.
                results[k] = base.media
                    ? {
                          ...base,
                          media: base.media.map((m) => ({
                              kind: m.kind,
                              name: m.name,
                              url: m.url,
                          })),
                      }
                    : base
            })
            return {
                ...r,
                results,
            }
        })
        saveStore({
            selected,
            chosenModel,
            homeUrls,
            freshChat,
            notes,
            useNotes,
            runs: keep,
            relayCfg,
            hostMode,
            mode,
            modePicks,
            multi,
            projects,
            activeProject,
            threadFor,
            ghToken,
            ghLogin,
            connectors,
        })
    }, [
        loaded,
        selected,
        chosenModel,
        homeUrls,
        freshChat,
        notes,
        useNotes,
        runs,
        relayCfg,
        hostMode,
        mode,
        modePicks,
        multi,
        projects,
        activeProject,
        threadFor,
        ghToken,
        ghLogin,
        connectors,
    ])
    useEffect(() => {
        if (!loaded || !relayReady) {
            setRelayState("off")
            return
        }
        const r = new Relay(
            relayCfg,
            (m) => relayOnMsgRef.current(m),
            (st) => setRelayState(st),
        )
        relayRef.current = r
        r.start()
        return () => {
            r.stop()
            if (relayRef.current === r) relayRef.current = null
        }
    }, [loaded, relayReady, relayCfg.url, relayCfg.key, relayCfg.pass])
    const updateResult = useCallback((jobId, provider, patch) => {
        setRuns((prev) =>
            prev.map((r) => {
                if (r.id !== jobId || !r.results[provider]) return r
                return {
                    ...r,
                    results: {
                        ...r.results,
                        [provider]: {
                            ...r.results[provider],
                            ...patch,
                        },
                    },
                }
            }),
        )
    }, [])
    const updateResultIf = useCallback((jobId, provider, ifStatus, patch) => {
        setRuns((prev) =>
            prev.map((r) => {
                if (r.id !== jobId || !r.results[provider] || r.results[provider].status !== ifStatus) return r
                return {
                    ...r,
                    results: {
                        ...r.results,
                        [provider]: {
                            ...r.results[provider],
                            ...patch,
                        },
                    },
                }
            }),
        )
    }, [])
    const onMessage = useCallback(
        (msg) => {
            if (!msg || !msg.type) return
            if (msg.type === "hello") {
                connRef.current = "connected"
                setConn("connected")
                setExtVersion(typeof msg.version === "string" ? msg.version : "")
            } else if (msg.type === "denied") {
                connRef.current = "denied"
                setConn("denied")
            } else if (msg.type === "progress") {
                const patch = {
                    status: msg.status,
                }
                if (msg.text) patch.text = msg.text
                if (msg.warning) patch.warning = msg.warning
                updateResult(msg.jobId, msg.provider, patch)
            } else if (msg.type === "done") {
                updateResult(msg.jobId, msg.provider, {
                    status: "done",
                    text: msg.text || "",
                    warning: msg.warning || undefined,
                    media: Array.isArray(msg.media) ? msg.media : undefined,
                    chatUrl: typeof msg.chatUrl === "string" ? msg.chatUrl : undefined,
                })
            } else if (msg.type === "error") {
                updateResult(msg.jobId, msg.provider, {
                    status: "error",
                    error: msg.error,
                    chatUrl: typeof msg.chatUrl === "string" ? msg.chatUrl : undefined,
                })
            } else if (msg.type === "reply" && msg.reqId) {
                const done = pendingRef.current[msg.reqId]
                if (done) done(msg)
            }
        },
        [updateResult],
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
            port.postMessage({
                type: "hello",
            })
        } catch (e) {
            connRef.current = "missing"
            setConn("missing")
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
                port.postMessage({
                    ...msg,
                    reqId,
                })
            }),
        [],
    )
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
    const allowedModels = useCallback((m, p) => (m === "chat" ? models[p] : modeModels[m][p] || null), [models, modeModels])
    const pickFor = useCallback(
        (m, p) => {
            if (m === "chat") return chosenModel[p] || "Auto"
            const list = allowedModels(m, p) || ["Auto"]
            const v = modePicks[m + ":" + p]
            return v && list.indexOf(v) >= 0 ? v : list[0]
        },
        [chosenModel, modePicks, allowedModels],
    )
    const startRun = useCallback(
        (text, shown, targets, fresh, opts) => {
            if (!targets.length || !text.trim()) return
            if (!portRef.current) connect()
            const port = portRef.current
            const relay = relayRef.current
            const viaMac = !port && !!relay && relay.joined
            const id = (opts && (opts.id || opts.appendTo)) || newId()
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
                        }
                      : {
                            status: "error",
                            text: "",
                            model: modelFor(t),
                            error: relayReadyRef.current
                                ? "Can’t reach the relay right now. Check your connection and try again."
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
                                    results: { ...r.results, ...results },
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
            if (port && perTarget) {
                // In a project each AI gets its own text: the whole log on a new chat,
                // or only what's new when it carries on its earlier chat on that site.
                targets.forEach((t) =>
                    port.postMessage({
                        type: "run",
                        jobId: id,
                        prompt: perTarget[t].prompt,
                        targets: [
                            {
                                provider: t,
                                model: modelFor(t),
                                newChat: perTarget[t].newChat,
                                chatUrl: perTarget[t].chatUrl,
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
                port.postMessage({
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
                relay.send({
                    t: "req",
                    id,
                    prompt: text,
                    shown,
                    fresh,
                    mode: runMode,
                    targets: targets.map((t) => ({
                        provider: t,
                        model: modelFor(t),
                    })),
                })
                setTimeout(() => {
                    if (ackedRef.current.has(id)) return
                    targets.forEach((t) =>
                        updateResultIf(id, t, "queued", {
                            status: "error",
                            error: "Your Mac didn’t answer. Is it awake with Roundtable open in Chrome?",
                        }),
                    )
                }, 15e3)
            }
        },
        [pickFor, homeUrls, connect, updateResultIf],
    )
    const isHost = hostMode && conn === "connected" && relayState === "open"
    const isRemote = conn !== "connected" && relayReady
    runsRef.current = runs
    const markMac = () => {
        setMacOnline(true)
        clearTimeout(macTimerRef.current)
        macTimerRef.current = setTimeout(() => setMacOnline(false), 75e3)
    }
    relayOnMsgRef.current = (m) => {
        const relay = relayRef.current
        if (!m || !m.t || !relay) return
        if (hostMode && connRef.current === "connected") {
            if (m.t === "ping") {
                relay.send({
                    t: "pong",
                })
            } else if (m.t === "req" && typeof m.id === "string" && typeof m.prompt === "string" && Array.isArray(m.targets)) {
                relay.send({
                    t: "ack",
                    id: m.id,
                })
                if (remoteRuns.current.has(m.id)) return
                remoteRuns.current.add(m.id)
                const models = {}
                const targets = []
                m.targets.forEach((x) => {
                    if (x && NAME[x.provider]) {
                        targets.push(x.provider)
                        models[x.provider] = typeof x.model === "string" ? x.model : "Auto"
                    }
                })
                startRun(m.prompt, typeof m.shown === "string" ? m.shown : m.prompt, targets, !!m.fresh, {
                    id: m.id,
                    models,
                    mode: MODES.some((x) => x.id === m.mode) ? m.mode : "chat",
                })
            } else if (m.t === "sync" && Array.isArray(m.ids)) {
                m.ids.forEach((id) => {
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
                updateResult(m.id, m.provider, {
                    status: m.status,
                    text: m.text || "",
                    warning: m.warning || undefined,
                    error: m.error || undefined,
                })
            }
        }
    } // iMac side: pass progress on remote requests back to the phone.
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
                    relay.send({
                        t: "res",
                        id: run.id,
                        provider: t,
                        status: r.status,
                        text: r.text,
                        warning: r.warning,
                        error: r.error,
                    })
                })
            })
        }, 1500)
        return () => clearInterval(timer)
    }, [isHost]) // Phone side: check the Mac is there, and catch up after a reconnect.
    useEffect(() => {
        if (!isRemote || relayState !== "open") return
        const relay = relayRef.current
        if (!relay) return
        const busy = runsRef.current.filter((r) => r.targets.some((t) => isBusy(r.results[t].status))).map((r) => r.id)
        relay.send({
            t: "ping",
        })
        if (busy.length)
            relay.send({
                t: "sync",
                ids: busy,
            })
        const timer = setInterval(
            () =>
                relay.send({
                    t: "ping",
                }),
            3e4,
        )
        return () => clearInterval(timer)
    }, [isRemote, relayState])
    const activeTargets = PROVIDERS.map((p) => p.id).filter((id) => selected[id] && !!allowedModels(mode, id))
    const running = runs.some((r) => r.targets.some((t) => isBusy(r.results[t].status)))
    const hasNew = newerOrSame(extVersion, "0.5.0")
    const canSend = (!!prompt.trim() || files.length > 0) && activeTargets.length > 0
    const addFiles = async (list) => {
        if (!list) return
        const incoming = Array.from(list)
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
    }
    // ---------- Projects ----------
    // A project has a shared log (ROUNDTABLE.md) and any number of chats. Each chat
    // keeps its own conversation on each AI's site; the log is shared by all of them.
    const project = projects.find((p) => p.id === activeProject) || null
    projectsRef.current = projects
    const threadsOf = (p) => (p && Array.isArray(p.threads) ? p.threads : [])
    const thread = project ? threadsOf(project).find((t) => t.id === threadFor[project.id]) || null : null
    const visibleRuns = project
        ? runs.filter((r) => r.projectId === project.id && !!thread && r.threadId === thread.id)
        : runs.filter((r) => !r.projectId)
    const entryCount = (p) => parseEntries((p && p.log) || "").length
    const setProjectsNow = (fn) => {
        // Keeps the ref in step at once, so back-to-back writes see each other.
        projectsRef.current = fn(projectsRef.current)
        setProjects(projectsRef.current)
    }
    const patchThread = (pid, tid, fn) =>
        setProjectsNow((ps) => ps.map((p) => (p.id !== pid ? p : { ...p, threads: threadsOf(p).map((t) => (t.id === tid ? fn(t) : t)) })))
    // Repo writes run one at a time, in order.
    const queue = (job) => {
        logQueue.current = logQueue.current.then(job).catch(() => {})
        return logQueue.current
    }

    // What each AI is sent. Outside a project, just the message. In a project,
    // each AI gets the project log: all of it when it starts a new chat, or only
    // the entries added since it last saw the log when it carries on this chat's
    // conversation on its site.
    const plan = (body, runMode, targets, hasFiles, proj, th, fresh) => {
        const base = MODE_PREFIX[runMode] + body
        if (!proj) return { text: base, perTarget: null, seen: {} }
        const count = entryCount(proj)
        const perTarget = {}
        const seen = {}
        targets.forEach((t) => {
            const site = th && th.site ? th.site[t] : null
            const resume = !fresh && runMode === "chat" && !hasFiles && !!(site && site.url)
            const ctx = contextFor(proj.log, resume ? site.seen || 0 : null)
            perTarget[t] = {
                prompt: (ctx ? ctx + "\n\n---\n\n" : "") + base + LOG_ASK,
                chatUrl: resume ? site.url : "",
                newChat: !resume,
            }
            seen[t] = count
        })
        // The phone relay sends one text to every AI, so it always carries the whole log.
        return { text: contextFor(proj.log, null) + "\n\n---\n\n" + base + LOG_ASK, perTarget, seen }
    }
    const newThread = (proj, title) => {
        const at = Date.now()
        const th = {
            id: newId(),
            title: title.replace(/\s+/g, " ").trim().slice(0, 60) || "New chat",
            createdAt: at,
            site: {},
            file: chatFilePath(title, at),
        }
        setProjectsNow((ps) => ps.map((p) => (p.id === proj.id ? { ...p, threads: [th].concat(threadsOf(p)) } : p)))
        setThreadFor((m) => ({ ...m, [proj.id]: th.id }))
        return th
    }
    const startNewChat = () => {
        if (project) setThreadFor((m) => ({ ...m, [project.id]: "" }))
    }
    // Saves files you attach in a GitHub project to uploads/.
    const uploadFiles = (proj, list) => {
        const day = dayStamp()
        return list.map((f) => {
            const path = "uploads/" + day + "-" + safeFileName(f.name)
            const b64 = dataUrlToBase64(f.data)
            if (b64) queue(() => putFile(ghToken, proj.repo, path, b64, "Upload " + f.name).catch(() => {}))
            return path
        })
    }
    const send = () => {
        if (!canSend) return
        const body = prompt.trim() || "Please look at the attached file" + (files.length > 1 ? "s." : ".")
        const th = project ? thread || newThread(project, body) : null
        const p = plan(body, mode, activeTargets, files.length > 0, project, th, freshChat)
        const paths = project && project.repo && ghToken && files.length ? uploadFiles(project, files) : []
        startRun(p.text, body, activeTargets, freshChat, {
            mode,
            files,
            paths,
            body,
            projectId: project ? project.id : "",
            threadId: th ? th.id : "",
            perTarget: p.perTarget,
            seen: p.seen,
        })
        setPrompt("")
        setFiles([])
        setFileNote("")
    }
    const runContext = (run) => {
        const proj = run.projectId ? projects.find((x) => x.id === run.projectId) : null
        const th = proj ? threadsOf(proj).find((t) => t.id === run.threadId) || null : null
        return { proj, th }
    }
    // Sends the same message to one more AI and shows its answer as a new tab.
    const askAnother = (run, t) => {
        const { proj, th } = runContext(run)
        const runMode = run.mode || "chat"
        const body = run.body || run.shown
        const p = plan(body, runMode, [t], false, proj, th, freshChat)
        startRun(p.text, run.shown, [t], freshChat, {
            mode: runMode,
            body,
            projectId: run.projectId || "",
            threadId: run.threadId || "",
            perTarget: p.perTarget,
            seen: p.seen,
            appendTo: run.id,
        })
        setTabFor((m) => ({ ...m, [run.id]: t }))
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
            "’s answer to this question:\n\n“" +
            (run.body || run.shown) +
            "”\n\n---\n\n" +
            answer +
            "\n\n---\n\nReview it. Point out anything wrong or missing, then give an improved answer."
        const { proj, th } = runContext(run)
        const p = plan(text, "chat", [to], false, proj, th, false)
        startRun(p.text, "Review " + NAME[from] + "’s answer → " + NAME[to], [to], false, {
            body: text,
            projectId: run.projectId || "",
            threadId: run.threadId || "",
            perTarget: p.perTarget,
            seen: p.seen,
        })
    }

    // Rewrites chats/<chat>.md in the project's repo from what's on screen.
    const saveTranscript = (proj, th, latest) => {
        const list = runsRef.current
            .filter((r) => r.projectId === proj.id && r.threadId === th.id)
            .map((r) => (latest && r.id === latest.id ? latest : r))
        const md = chatTranscript({
            project: proj.name,
            title: th.title,
            startedAt: th.createdAt,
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
        return putFile(ghToken, proj.repo, th.file, textToBase64(md), "Chat: " + th.title)
    }

    // After an answer: adds it to the log, saves what it made to generated/, and
    // updates the chat's file. One write at a time.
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
            const th = threadsOf(proj).find((x) => x.id === run.threadId) || null
            try {
                let text
                let sha = proj.sha || ""
                let generated = []
                if (proj.repo) {
                    if (!ghToken) throw new Error("Add your GitHub token in Settings to save to " + proj.repo + ".")
                    const res = await appendToRepo(ghToken, proj.repo, entry, newLog(proj.name, proj.brief))
                    text = res.text
                    sha = res.sha
                    for (const [i, m] of (r.media || []).entries()) {
                        const b64 = dataUrlToBase64(m.data)
                        if (!b64) continue
                        const path = generatedPath(NAME[t], m, Date.now(), i)
                        try {
                            await putFile(ghToken, proj.repo, path, b64, "Made by " + NAME[t])
                            generated.push(path)
                        } catch (e) {}
                    }
                } else {
                    text = appendEntry(proj.log || newLog(proj.name, proj.brief), entry)
                }
                const url = chatLink(r.chatUrl, t)
                setProjectsNow((ps) => ps.map((p) => (p.id === proj.id ? { ...p, log: text, sha, updatedAt: Date.now() } : p)))
                if (th)
                    patchThread(proj.id, th.id, (x) => {
                        const prev = (x.site || {})[t] || {}
                        // "seen" is how many log entries this AI had been given, so next time it gets only newer ones.
                        const seen = typeof r.seen === "number" ? r.seen : prev.seen || 0
                        return { ...x, site: { ...(x.site || {}), [t]: { url: url || prev.url || "", seen } } }
                    })
                updateResult(run.id, t, { logging: false, logged: true, generated })
                if (proj.repo && th) {
                    const latest = { ...run, results: { ...run.results, [t]: { ...r, generated } } }
                    await saveTranscript(proj, th, latest).catch(() => {})
                }
            } catch (e) {
                updateResult(run.id, t, { logging: false, logError: e.message || String(e) })
            }
        })
    }
    useEffect(() => {
        if (!loaded) return
        runs.forEach((run) => {
            if (!run.projectId) return
            run.targets.forEach((t) => {
                const r = run.results[t]
                if (!r || r.status !== "done" || r.logged || r.logging || r.logError) return
                updateResult(run.id, t, { logging: true })
                logAnswer(run, t, r)
            })
        })
    }, [runs, loaded])

    const checkToken = async (tok) => {
        if (!tok) {
            setGhLogin("")
            setGhNote("")
            return
        }
        setGhNote("Checking…")
        try {
            const login = await whoAmI(tok)
            setGhLogin(login)
            setGhNote("")
        } catch (e) {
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
                await putFile(ghToken, repo, "README.md", textToBase64(repoReadme(name, newProj.brief)), "Start the Roundtable project")
                sha = await writeLog(ghToken, repo, log, "", "Start the Roundtable project log")
            } else if (newProj.repoMode === "existing") {
                repo = parseRepo(newProj.existing)
                if (!repo) throw new Error("Write the repository as owner/name, for example " + (ghLogin || "you") + "/my-app.")
                const cur = await readLog(ghToken, repo)
                if (cur.text) {
                    log = cur.text
                    sha = cur.sha
                } else sha = await writeLog(ghToken, repo, log, "", "Start the Roundtable project log")
            }
            const proj = { id: newId(), name, brief: newProj.brief.trim(), repo, log, sha, threads: [], createdAt: Date.now() }
            setProjectsNow((ps) => [proj].concat(ps))
            setActiveProject(proj.id)
            setNewProj({ name: "", brief: "", repoMode: newProj.repoMode, existing: "" })
            setSheet("")
        } catch (e) {
            setProjNote(e.message || String(e))
        }
        setProjBusy(false)
    }
    const refreshLog = async (proj) => {
        if (!proj.repo || !ghToken) return
        setProjNote("")
        try {
            const cur = await readLog(ghToken, proj.repo)
            setProjectsNow((ps) => ps.map((p) => (p.id === proj.id ? { ...p, log: cur.text || p.log, sha: cur.sha } : p)))
        } catch (e) {
            setProjNote(e.message || String(e))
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
        setProjectsNow((ps) => ps.filter((p) => p.id !== proj.id))
        setRuns((rs) => rs.filter((r) => r.projectId !== proj.id))
        if (activeProject === proj.id) setActiveProject("")
        setConfirmRemove("")
    }

    // ---------- Connectors ----------
    // The extension opens each site's own connectors page in a background tab and
    // reads the list. It only reads: nothing is connected or removed.
    const canReadConnectors = conn === "connected" && newerOrSame(extVersion, "0.5.0")
    const checkConnectors = async (p) => {
        setConnBusy((b) => ({ ...b, [p]: true }))
        const res = await request({ type: "listConnectors", provider: p })
        setConnBusy((b) => ({ ...b, [p]: false }))
        setConnectors((c) => {
            if (res && res.ok) {
                const items = (Array.isArray(res.data && res.data.items) ? res.data.items : []).slice(0, 80).map((i) => ({
                    name: String((i && i.name) || "").slice(0, 60),
                    state: i && (i.state === "on" || i.state === "off") ? i.state : "listed",
                }))
                return {
                    ...c,
                    [p]: { items: items.filter((i) => i.name), note: String((res.data && res.data.note) || ""), at: Date.now() },
                }
            }
            return {
                ...c,
                [p]: { items: (c[p] && c[p].items) || [], error: (res && res.error) || "Couldn’t read connectors.", at: Date.now() },
            }
        })
    }
    const toggle = (id) =>
        setSelected((s) =>
            multi
                ? {
                      ...s,
                      [id]: !s[id],
                  }
                : { claude: false, chatgpt: false, gemini: false, muse: false, [id]: true },
        )
    const setCompare = (on) => {
        setMulti(on)
        if (!on)
            setSelected((s) => {
                const one = activeTargets[0] || PROVIDERS.map((p) => p.id).find((id) => s[id]) || "claude"
                return { claude: false, chatgpt: false, gemini: false, muse: false, [one]: true }
            })
    } // ---------- UI ----------
    const pill = (on) => ({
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
    const smallBtn = {
        background: "transparent",
        border: "1px solid " + C.border,
        color: C.muted,
        borderRadius: 8,
        padding: "5px 9px",
        fontSize: 12,
        cursor: "pointer",
        fontFamily: "inherit",
    }
    const timeAgo = (at) => {
        const m = Math.round((Date.now() - at) / 60000)
        return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"
    }
    const sheetStyle = (w) => ({
        position: "absolute",
        top: narrow ? 54 : 62,
        right: narrow ? 8 : 16,
        width: narrow ? "calc(100% - 16px)" : w,
        maxWidth: "calc(100% - 32px)",
        maxHeight: "calc(100% - 80px)",
        overflowY: "auto",
        background: C.surface,
        border: "1px solid " + C.borderStrong,
        borderRadius: 16,
        padding: 18,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        boxShadow: "0 2px 4px rgba(0,0,0,.4), 0 16px 40px rgba(0,0,0,.45)",
        zIndex: 5,
        boxSizing: "border-box",
    })
    const helpText = { color: C.muted, fontSize: 12, lineHeight: 1.5 }
    const sheetTitle = (title, extra) => (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ fontWeight: 650, fontSize: 15 }}>{title}</div>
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
        const text = shownText(run, t)
        const logLine = run.projectId ? splitLogLine(r.text).log : ""
        const link = chatLink(r.chatUrl, t)
        return (
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                <div
                    className="airt-scroll"
                    style={{
                        padding: "14px 16px 10px",
                        whiteSpace: "pre-wrap",
                        lineHeight: 1.6,
                        maxHeight: 560,
                        overflowY: "auto",
                        overflowWrap: "anywhere",
                        color: text ? C.text : C.faint,
                    }}
                >
                    {text || (r.status === "error" ? r.error : "…")}
                </div>
                {r.media && r.media.length > 0 && <MediaList media={r.media} chatUrl={link} />}
                {r.warning && <div style={{ padding: "0 16px 8px", fontSize: 12, color: "#FBBF24" }}>{r.warning}</div>}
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
                    {dot(TINT[t], 7)}
                    <span>
                        <span style={{ color: C.text, fontWeight: 600 }}>{NAME[t]}</span>
                        {"’s response"}
                        {r.model && r.model !== "Auto" ? " · " + r.model : " · Auto"}
                    </span>
                    {r.status !== "done" && (
                        <span
                            style={{
                                color: r.status === "error" ? "#F87171" : C.muted,
                                animation: isBusy(r.status) ? "airtPulse 1.4s ease-in-out infinite" : "none",
                            }}
                        >
                            {"· " + STATUS_LABEL[r.status]}
                        </span>
                    )}
                    {run.projectId && r.status === "done" && (
                        <span style={{ color: r.logError ? "#FBBF24" : C.faint }}>
                            {r.logError
                                ? "· Not saved to the log: " + r.logError
                                : r.logged
                                  ? "· Saved to the project log"
                                  : "· Saving to the project log…"}
                        </span>
                    )}
                    {run.projectId && r.logError && (
                        <button className="airt-btn" style={smallBtn} onClick={() => updateResult(run.id, t, { logError: undefined })}>
                            Try again
                        </button>
                    )}
                </div>
                {logLine && r.logged && (
                    <div style={{ padding: "0 16px 12px", fontSize: 12, color: C.faint, lineHeight: 1.5 }}>{"Log: " + logLine}</div>
                )}
                {(r.status === "done" || r.status === "error") && (!!text || (!!r.media && r.media.length > 0) || !!link) && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "10px 16px", borderTop: "1px solid " + C.border }}>
                        {link && (
                            <a
                                className="airt-btn"
                                style={{ ...smallBtn, textDecoration: "none" }}
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {"Open on " + NAME[t]}
                            </a>
                        )}
                        {text && r.status === "done" && (
                            <button
                                className="airt-btn"
                                style={smallBtn}
                                onClick={() => navigator.clipboard && navigator.clipboard.writeText(text)}
                            >
                                Copy
                            </button>
                        )}
                        {!!text &&
                            r.status === "done" &&
                            PROVIDERS.filter((p) => p.id !== t).map((p) => (
                                <button
                                    key={p.id}
                                    className="airt-btn"
                                    style={smallBtn}
                                    onClick={() => relay(run, t, p.id)}
                                    title={"Send this answer to " + p.name + " to review"}
                                >
                                    {"Ask " + p.name + " to review"}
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
        const others = PROVIDERS.filter((p) => run.targets.indexOf(p.id) < 0 && !!allowedModels(run.mode || "chat", p.id))
        const canAsk = !(run.files && run.files.length) && others.length > 0
        const many = run.targets.length > 1
        const label = [
            run.mode && run.mode !== "chat" ? (MODES.find((m) => m.id === run.mode) || { label: "" }).label : "",
            run.files && run.files.length ? "Files: " + run.files.map((f) => f.name).join(", ") : "",
        ]
            .filter(Boolean)
            .join(" · ")
        return (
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
                        {label && <div style={{ marginTop: 6, fontSize: 12, color: C.muted, whiteSpace: "normal" }}>{label}</div>}
                    </div>
                </div>
                <div style={{ background: C.surface, border: "1px solid " + C.border, borderRadius: 14, minWidth: 0, overflow: "hidden" }}>
                    {(many || canAsk) && (
                        <div
                            role="tablist"
                            className="airt-scroll"
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "6px 8px",
                                borderBottom: "1px solid " + C.border,
                                background: C.bg,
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
                                            role="tab"
                                            aria-selected={on}
                                            onClick={() => setTabFor((m) => ({ ...m, [run.id]: t }))}
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: 7,
                                                background: on ? C.raised : "transparent",
                                                color: on ? C.text : C.muted,
                                                border: "1px solid " + (on ? C.borderStrong : "transparent"),
                                                borderRadius: 9,
                                                padding: "5px 11px",
                                                font: "inherit",
                                                fontSize: 13,
                                                fontWeight: 550,
                                                cursor: "pointer",
                                                flexShrink: 0,
                                            }}
                                        >
                                            {dot(TINT[t], 7)}
                                            {NAME[t]}
                                            {r && isBusy(r.status) && (
                                                <span
                                                    style={{
                                                        animation: "airtPulse 1.4s ease-in-out infinite",
                                                        color: C.faint,
                                                        fontSize: 11,
                                                    }}
                                                >
                                                    •••
                                                </span>
                                            )}
                                            {r && r.status === "error" && <span style={{ color: "#F87171", fontSize: 11 }}>!</span>}
                                        </button>
                                    )
                                })}
                            {canAsk && (
                                <select
                                    className="airt-select"
                                    value=""
                                    onChange={(e) => e.target.value && askAnother(run, e.target.value)}
                                    aria-label="Ask another AI the same thing"
                                    title="Ask another AI the same thing. Its answer opens as a new tab."
                                    style={{ marginLeft: many ? 6 : 0 }}
                                >
                                    <option value="">{many ? "+ Add" : "+ Ask another AI"}</option>
                                    {others.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                    )}
                    {renderResult(run, active)}
                </div>
            </div>
        )
    }

    // The open project: its chats, a New chat button and links to its log and repo.
    const renderProjectBar = () => {
        const n = entryCount(project)
        const chats = threadsOf(project)
        return (
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    padding: "12px 14px",
                    border: "1px solid " + C.border,
                    borderRadius: 14,
                    background: C.surface,
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
                        <span style={{ fontWeight: 650 }}>{project.name}</span>
                        <span style={{ color: C.faint, fontSize: 12 }}>
                            {(project.repo ? project.repo : "Saved in this browser only") +
                                " · " +
                                chats.length +
                                (chats.length === 1 ? " chat · " : " chats · ") +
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
                <div className="airt-scroll" style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
                    <button
                        className="airt-btn"
                        onClick={startNewChat}
                        style={{
                            ...smallBtn,
                            flexShrink: 0,
                            color: !thread ? C.text : C.muted,
                            borderColor: !thread ? C.borderStrong : C.border,
                            background: !thread ? C.raised : "transparent",
                        }}
                    >
                        + New chat
                    </button>
                    {chats.map((c) => {
                        const on = thread && thread.id === c.id
                        return (
                            <button
                                key={c.id}
                                className="airt-btn"
                                onClick={() => setThreadFor((m) => ({ ...m, [project.id]: c.id }))}
                                title={c.title}
                                style={{
                                    ...smallBtn,
                                    flexShrink: 0,
                                    maxWidth: 220,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    color: on ? C.text : C.muted,
                                    borderColor: on ? C.borderStrong : C.border,
                                    background: on ? C.raised : "transparent",
                                }}
                            >
                                {c.title}
                            </button>
                        )
                    })}
                </div>
                {!thread && (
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

    const renderGitHubSettings = () => (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid " + C.border, paddingTop: 16 }}>
            <div>
                <div style={{ fontWeight: 650, marginBottom: 4 }}>GitHub</div>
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
            <input
                className="airt-input"
                type="password"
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
            <div style={{ fontSize: 12, color: ghLogin ? "#4ADE80" : ghNote && ghNote !== "Checking…" ? "#F87171" : C.faint }}>
                {ghLogin
                    ? "Signed in to GitHub as @" + ghLogin
                    : ghNote || (ghToken ? "Click outside the box to check it" : "No token yet")}
            </div>
        </div>
    )

    const renderProjectsSheet = () => (
        <div style={sheetStyle(440)} className="airt-scroll">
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
                                    setActiveProject(p.id)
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
                                    <button className="airt-btn" style={{ ...smallBtn, color: "#F87171" }} onClick={() => removeProject(p)}>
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
                <div style={{ fontWeight: 650 }}>New project</div>
                <input
                    className="airt-input"
                    value={newProj.name}
                    onChange={(e) => setNewProj((v) => ({ ...v, name: e.target.value }))}
                    placeholder="Name, for example Portfolio copy"
                    style={inputStyle}
                />
                <textarea
                    className="airt-input"
                    value={newProj.brief}
                    onChange={(e) => setNewProj((v) => ({ ...v, brief: e.target.value }))}
                    rows={3}
                    placeholder="What it’s for (optional): goal, audience, links"
                    style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
                />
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
                        <label key={id} style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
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
                    <input
                        className="airt-input"
                        value={newProj.existing}
                        onChange={(e) => setNewProj((v) => ({ ...v, existing: e.target.value }))}
                        placeholder="owner/repository"
                        style={inputStyle}
                    />
                )}
                {projNote && <div style={{ fontSize: 12, color: "#F87171" }}>{projNote}</div>}
                <button
                    onClick={createProject}
                    disabled={!newProj.name.trim() || projBusy}
                    style={{
                        background: newProj.name.trim() && !projBusy ? C.text : C.raised,
                        color: newProj.name.trim() && !projBusy ? C.bg : C.faint,
                        border: 0,
                        borderRadius: 10,
                        padding: "9px 14px",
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
            <div style={sheetStyle(560)} className="airt-scroll">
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
                {projNote && <div style={{ fontSize: 12, color: "#F87171" }}>{projNote}</div>}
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

    const renderConnectorsSheet = () => (
        <div style={sheetStyle(480)} className="airt-scroll">
            {sheetTitle(
                "Connectors",
                canReadConnectors ? (
                    <button
                        className="airt-btn"
                        style={smallBtn}
                        onClick={() => PROVIDERS.forEach((p) => checkConnectors(p.id))}
                        disabled={PROVIDERS.some((p) => connBusy[p.id])}
                    >
                        Check all
                    </button>
                ) : null,
            )}
            <div style={helpText}>
                The apps each AI can use on your accounts. Roundtable opens each site’s own connectors page in a background tab and reads
                the list. It only reads: it never connects or removes anything.
                {!canReadConnectors &&
                    (conn === "connected"
                        ? " Update Roundtable Bridge to 0.5.0 to check them from here."
                        : " Connect the Roundtable extension to check them from here.")}
            </div>
            {PROVIDERS.map((p) => {
                const c = connectors[p.id]
                const busy = !!connBusy[p.id]
                const on = c ? c.items.filter((i) => i.state !== "off") : []
                const off = c ? c.items.filter((i) => i.state === "off") : []
                return (
                    <div
                        key={p.id}
                        style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid " + C.border, paddingTop: 12 }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            {dot(p.tint)}
                            <span style={{ fontWeight: 600, flex: 1 }}>{p.name}</span>
                            {c && c.at && <span style={{ fontSize: 12, color: C.faint }}>{timeAgo(c.at)}</span>}
                            <a
                                className="airt-btn"
                                style={{ ...smallBtn, textDecoration: "none" }}
                                href={CONNECTOR_PAGES[p.id]}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                Manage
                            </a>
                            {canReadConnectors && (
                                <button className="airt-btn" style={smallBtn} disabled={busy} onClick={() => checkConnectors(p.id)}>
                                    {busy ? "Checking…" : c ? "Check again" : "Check"}
                                </button>
                            )}
                        </div>
                        {c && on.length > 0 && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                {on.map((i) => (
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
                                        }}
                                    >
                                        {i.state === "on" && dot("#4ADE80", 6)}
                                        {i.name}
                                    </span>
                                ))}
                            </div>
                        )}
                        {c && off.length > 0 && (
                            <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.5 }}>
                                {"Not connected: " + off.map((i) => i.name).join(", ")}
                            </div>
                        )}
                        {c && (c.error || c.note) && <div style={{ fontSize: 12, color: "#FBBF24" }}>{c.error || c.note}</div>}
                        <div style={{ fontSize: 12, color: C.faint, lineHeight: 1.5 }}>{CONNECTOR_HOW[p.id]}</div>
                    </div>
                )
            })}
        </div>
    )

    const renderSheets = () =>
        sheet === "projects"
            ? renderProjectsSheet()
            : sheet === "connectors"
              ? renderConnectorsSheet()
              : sheet === "log"
                ? renderLogSheet()
                : null

    const connLabel = isRemote
        ? relayState !== "open"
            ? "Connecting to your Mac…"
            : macOnline
              ? "Via your Mac"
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
            <style>
                {"@keyframes airtPulse{0%,100%{opacity:.35}50%{opacity:1}}" +
                    ".airt-scroll::-webkit-scrollbar{width:10px}.airt-scroll::-webkit-scrollbar-thumb{background:#26262C;border-radius:10px;border:3px solid #0D0D0F}" +
                    ".airt-select{appearance:none;-webkit-appearance:none;background:#0D0D0F;color:#EDEDEF;border:1px solid #26262C;border-radius:999px;padding:4px 22px 4px 10px;font:inherit;font-size:12px;cursor:pointer;background-image:linear-gradient(45deg,transparent 50%,#8B8B94 50%),linear-gradient(135deg,#8B8B94 50%,transparent 50%);background-position:calc(100% - 11px) 50%,calc(100% - 7px) 50%;background-size:4px 4px;background-repeat:no-repeat}" +
                    ".airt-select:disabled{opacity:.4;cursor:default}" +
                    ".airt-input:focus{outline:none;border-color:#4A4A52 !important}" +
                    ".airt-btn:hover{border-color:#34343B !important;color:#EDEDEF !important}"}
            </style>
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
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                    }}
                >
                    <Mark size={22} />
                    <div
                        style={{
                            fontSize: 17,
                            fontWeight: 650,
                            letterSpacing: "-0.02em",
                        }}
                    >
                        Roundtable
                    </div>
                    <button
                        className="airt-btn"
                        onClick={() => {
                            setShowSettings(false)
                            setSheet((v) => (v === "projects" ? "" : "projects"))
                        }}
                        title="Pick or start a project"
                        style={{
                            ...smallBtn,
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            maxWidth: narrow ? 130 : 240,
                            color: project ? C.text : C.muted,
                        }}
                    >
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {project ? project.name : narrow ? "Project" : "No project"}
                        </span>
                        <span aria-hidden="true" style={{ color: C.faint }}>
                            ▾
                        </span>
                    </button>
                </div>
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                    }}
                >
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
                    {conn !== "connected" && !narrow && !isRemote && (
                        <button className="airt-btn" style={smallBtn} onClick={connect}>
                            Retry
                        </button>
                    )}
                    <button
                        className="airt-btn"
                        style={smallBtn}
                        onClick={() => {
                            setShowSettings(false)
                            setSheet((v) => (v === "connectors" ? "" : "connectors"))
                        }}
                    >
                        {sheet === "connectors" ? "Close" : narrow ? "Apps" : "Connectors"}
                    </button>
                    <button
                        className="airt-btn"
                        style={smallBtn}
                        onClick={() => {
                            setSheet("")
                            setShowSettings((v) => !v)
                        }}
                    >
                        {showSettings ? (narrow ? "Close" : "Close settings") : "Settings"}
                    </button>
                </div>
            </div>
            <div
                ref={scrollRef}
                className="airt-scroll"
                style={{
                    flex: 1,
                    overflowY: "auto",
                    overflowX: "hidden",
                }}
            >
                <div
                    style={{
                        maxWidth: 1180,
                        margin: "0 auto",
                        padding: narrow ? "18px 14px 14px" : "28px 24px 24px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 28,
                    }}
                >
                    {project && renderProjectBar()}
                    {visibleRuns.length === 0 && !project && (
                        <EmptyState conn={conn} extensionId={extensionId} narrow={narrow} viaMac={isRemote} />
                    )}
                    {visibleRuns.map(renderRun)}
                </div>
            </div>
            <div
                style={{
                    flexShrink: 0,
                    padding: narrow ? "0 10px 10px" : "0 24px 20px",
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
                    style={{
                        maxWidth: 1180,
                        margin: "0 auto",
                        background: C.surface,
                        border: "1px solid " + (dragging ? "#4A4A52" : C.border),
                        borderRadius: 18,
                        padding: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                        boxShadow: "0 1px 2px rgba(0,0,0,.4), 0 8px 24px rgba(0,0,0,.25)",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            flexWrap: "wrap",
                        }}
                    >
                        <div
                            role="radiogroup"
                            aria-label="Mode"
                            className="airt-scroll"
                            style={{
                                display: "flex",
                                gap: 2,
                                padding: 3,
                                background: C.bg,
                                border: "1px solid " + C.border,
                                borderRadius: 999,
                                overflowX: "auto",
                                maxWidth: "100%",
                            }}
                        >
                            {MODES.map((m) => (
                                <button
                                    key={m.id}
                                    role="radio"
                                    aria-checked={mode === m.id}
                                    title={m.hint}
                                    onClick={() => setMode(m.id)}
                                    style={{
                                        background: mode === m.id ? C.raised : "transparent",
                                        color: mode === m.id ? C.text : C.muted,
                                        border: "1px solid " + (mode === m.id ? C.borderStrong : "transparent"),
                                        borderRadius: 999,
                                        padding: "4px 12px",
                                        font: "inherit",
                                        fontSize: 12,
                                        fontWeight: 550,
                                        cursor: "pointer",
                                        flexShrink: 0,
                                    }}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </div>
                        {MODE_NOTE[mode] && !narrow && (
                            <span
                                style={{
                                    color: C.faint,
                                    fontSize: 12,
                                }}
                            >
                                {MODE_NOTE[mode]}
                            </span>
                        )}
                    </div>
                    <div
                        className="airt-scroll"
                        style={{
                            display: "flex",
                            flexWrap: narrow ? "nowrap" : "wrap",
                            overflowX: narrow ? "auto" : "visible",
                            gap: 8,
                            paddingBottom: narrow ? 2 : 0,
                        }}
                    >
                        {PROVIDERS.map((p) => {
                            const allowed = allowedModels(mode, p.id)
                            if (!allowed) {
                                return (
                                    <div
                                        key={p.id}
                                        style={{
                                            ...pill(false),
                                            opacity: 0.5,
                                            padding: "6px 12px",
                                        }}
                                        title={p.name + " can’t do " + MODE_WORD[mode] + " from Roundtable"}
                                    >
                                        <span
                                            style={{
                                                width: 14,
                                                height: 14,
                                                borderRadius: 4,
                                                border: "1.5px solid " + C.faint,
                                                boxSizing: "border-box",
                                            }}
                                        />
                                        <span
                                            style={{
                                                fontWeight: 550,
                                            }}
                                        >
                                            {p.name}
                                        </span>
                                        <span
                                            style={{
                                                fontSize: 12,
                                                color: C.faint,
                                            }}
                                        >
                                            {"No "}
                                            {MODE_WORD[mode]}
                                        </span>
                                    </div>
                                )
                            }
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
                                                borderRadius: multi ? 4 : 14,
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
                                        <span
                                            style={{
                                                fontWeight: 550,
                                            }}
                                        >
                                            {p.name}
                                        </span>
                                        {p.id === "muse" && (
                                            <span
                                                style={{
                                                    fontSize: 10,
                                                    color: C.faint,
                                                    border: "1px solid " + C.border,
                                                    borderRadius: 6,
                                                    padding: "1px 5px",
                                                }}
                                            >
                                                beta
                                            </span>
                                        )}
                                    </button>
                                    <select
                                        className="airt-select"
                                        disabled={!on}
                                        value={pickFor(mode, p.id)}
                                        onChange={(e) => {
                                            const v = e.target.value
                                            if (mode === "chat")
                                                setChosenModel((m) => ({
                                                    ...m,
                                                    [p.id]: v,
                                                }))
                                            else
                                                setModePicks((m) => ({
                                                    ...m,
                                                    [mode + ":" + p.id]: v,
                                                }))
                                        }}
                                        aria-label={p.name + " model"}
                                    >
                                        {allowed.concat(allowed.indexOf(pickFor(mode, p.id)) < 0 ? [pickFor(mode, p.id)] : []).map((m) => (
                                            <option key={m} value={m}>
                                                {m}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )
                        })}
                    </div>
                    {(files.length > 0 || !!fileNote || (conn === "connected" && !!extVersion && !hasNew)) && (
                        <div
                            style={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: 6,
                                alignItems: "center",
                            }}
                        >
                            {files.map((f, i) => (
                                <Chip
                                    key={i + f.name}
                                    label={f.name + " \xb7 " + fmtSize(f.size)}
                                    onRemove={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                                />
                            ))}
                            {fileNote && (
                                <span
                                    style={{
                                        fontSize: 12,
                                        color: "#FBBF24",
                                    }}
                                >
                                    {fileNote}
                                </span>
                            )}
                            {conn === "connected" && !!extVersion && !hasNew && (
                                <span
                                    style={{
                                        fontSize: 12,
                                        color: "#FBBF24",
                                    }}
                                >
                                    Update Roundtable Bridge to 0.5.0 to see connectors and keep project chats going on each site.
                                </span>
                            )}
                        </div>
                    )}
                    <textarea
                        className="airt-input"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        onPaste={(e) => {
                            const fl = e.clipboardData && e.clipboardData.files
                            if (fl && fl.length) {
                                e.preventDefault()
                                addFiles(fl)
                            }
                        }}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                                e.preventDefault()
                                send()
                            }
                        }}
                        placeholder={
                            activeTargets.length
                                ? MODE_ASK[mode] + activeTargets.map((t) => NAME[t]).join(", ") + "…"
                                : mode === "chat"
                                  ? "Pick at least one AI above"
                                  : "Pick at least one AI that can do " + MODE_WORD[mode]
                        }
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
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 14,
                            flexWrap: "wrap",
                        }}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple={true}
                            style={{
                                display: "none",
                            }}
                            onChange={(e) => {
                                addFiles(e.target.files)
                                e.target.value = ""
                            }}
                        />
                        <button
                            className="airt-btn"
                            onClick={() => fileInputRef.current && fileInputRef.current.click()}
                            disabled={isRemote}
                            title={
                                isRemote
                                    ? "Files can only be sent from the computer that has the extension"
                                    : "Attach files (or drop or paste them here)"
                            }
                            aria-label="Attach files"
                            style={{
                                ...smallBtn,
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                                padding: "5px 9px",
                                opacity: isRemote ? 0.4 : 1,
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
                                <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                            </svg>
                            {narrow ? null : "Attach"}
                        </button>
                        <Toggle label="Fresh chat" on={freshChat} onChange={setFreshChat} />
                        <Toggle
                            label="Compare"
                            on={multi}
                            onChange={setCompare}
                            hint="Ask several AIs at once. Their answers show as tabs."
                        />
                        <div
                            style={{
                                flex: 1,
                            }}
                        />
                        <span
                            style={{
                                color: C.faint,
                                fontSize: 12,
                            }}
                        >
                            {running ? "Working…" : narrow ? "" : "⌘ Enter to send"}
                        </span>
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
            {renderSheets()}
            {showSettings && (
                <div
                    style={{
                        position: "absolute",
                        top: narrow ? 54 : 62,
                        right: narrow ? 8 : 16,
                        width: narrow ? "calc(100% - 16px)" : 400,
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
                        <div
                            style={{
                                fontWeight: 650,
                                marginBottom: 4,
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
                            Paste a project link for each AI (a Claude project, a ChatGPT project, a Gemini Gem, a Muse goal). With “Fresh
                            chat” on, new chats start inside it. Leave empty for a normal new chat.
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
                                <span
                                    style={{
                                        width: 7,
                                        height: 7,
                                        borderRadius: 7,
                                        background: p.tint,
                                    }}
                                />
                                {p.name}
                                {" start link"}
                            </span>
                            <input
                                className="airt-input"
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
                            gap: 10,
                            borderTop: "1px solid " + C.border,
                            borderBottom: "1px solid " + C.border,
                            padding: "16px 0",
                        }}
                    >
                        <div>
                            <div
                                style={{
                                    fontWeight: 650,
                                    marginBottom: 4,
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
                                Lets your iPhone send through your iMac. Enter the same three values on both, then turn on “This computer
                                answers” on the iMac. Everything is encrypted with your passphrase before it leaves the device.
                            </div>
                        </div>
                        <input
                            className="airt-input"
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
                        <input
                            className="airt-input"
                            value={relayCfg.key}
                            onChange={(e) =>
                                setRelayCfg((c) => ({
                                    ...c,
                                    key: e.target.value.trim(),
                                }))
                            }
                            placeholder="Supabase publishable (anon) key"
                            style={inputStyle}
                        />
                        <input
                            className="airt-input"
                            type="password"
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
                                style={{
                                    fontSize: 12,
                                    color: relayState === "open" ? "#4ADE80" : C.faint,
                                }}
                            >
                                {relayState === "open"
                                    ? "Relay on"
                                    : relayState === "connecting"
                                      ? "Connecting…"
                                      : relayReady
                                        ? "Not connected"
                                        : "Off"}
                            </span>
                        </div>
                    </div>
                    {renderGitHubSettings()}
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
                                onClick={() =>
                                    portRef.current &&
                                    portRef.current.postMessage({
                                        type: "openSite",
                                        provider: p.id,
                                    })
                                }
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
                        <button className="airt-btn" style={smallBtn} onClick={() => setRuns([])}>
                            Clear history
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
const inputStyle = {
    width: "100%",
    boxSizing: "border-box",
    background: "#0D0D0F",
    border: "1px solid #26262C",
    borderRadius: 10,
    color: "#EDEDEF",
    font: "inherit",
    fontSize: 13,
    padding: "8px 10px",
} // Roundtable mark: four-point star with an angular blue, orange and violet gradient.
function Mark(props) {
    const s = props.size || 22
    return (
        <span
            aria-hidden="true"
            style={{
                width: s,
                height: s,
                display: "inline-block",
                flexShrink: 0,
                position: "relative",
            }}
        >
            <span
                style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    width: 38,
                    height: 38,
                    transform: "scale(" + s / 38 + ")",
                    transformOrigin: "0 0",
                    background:
                        "conic-gradient(from 225.6deg at 50% 48%, #0175EF 0deg, #0076F0 1.4deg, #E8704E 132.4deg, #8046D9 239.5deg, #0175EF 360deg)",
                    clipPath:
                        "path('M19 0C19 10.4934 27.5066 19 38 19C27.5066 19 19 27.5066 19 38C19 27.5066 10.4934 19 0 19C10.4934 19 19 10.4934 19 0Z')",
                }}
            />
        </span>
    )
}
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
                <span
                    style={{
                        width: 12,
                        height: 12,
                        borderRadius: 12,
                        background: on && !disabled ? "#0D0D0F" : "#5E5E66",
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
                background: "#1B1B1F",
                border: "1px solid #26262C",
                borderRadius: 999,
                padding: "3px 4px 3px 10px",
                fontSize: 12,
                color: "#EDEDEF",
            }}
        >
            <span
                style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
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
                    color: "#8B8B94",
                    cursor: "pointer",
                    fontSize: 14,
                    lineHeight: 1,
                    padding: "0 4px",
                }}
            >
                ×
            </button>
        </span>
    )
}
function MediaList(props) {
    return (
        <div
            style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                padding: "0 14px 12px",
            }}
        >
            {props.media.map((m, i) => {
                if (m.data) {
                    const base = (m.name || "roundtable-" + (i + 1)).replace(/[^\w.-]+/g, "-").slice(0, 60)
                    return (
                        <a
                            key={i}
                            href={m.data}
                            download={base + (m.kind === "gif" && !/\.gif$/i.test(base) ? ".gif" : "")}
                            title="Download"
                            style={{
                                display: "block",
                                borderRadius: 10,
                                overflow: "hidden",
                                border: "1px solid #26262C",
                                maxWidth: "100%",
                            }}
                        >
                            <img
                                src={m.data}
                                alt={m.name || "Generated picture"}
                                style={{
                                    display: "block",
                                    maxWidth: "100%",
                                    maxHeight: 360,
                                    objectFit: "contain",
                                    background: "#0D0D0F",
                                }}
                            />
                        </a>
                    )
                }
                const link = httpsLink(m.url) || props.chatUrl
                const label = m.kind === "video" ? "video" : m.kind === "gif" ? "GIF" : m.kind === "image" ? "picture" : "file"
                const look = {
                    fontSize: 12,
                    color: "#EDEDEF",
                    border: "1px solid #26262C",
                    borderRadius: 8,
                    padding: "6px 10px",
                    textDecoration: "none",
                }
                return link ? (
                    <a key={i} href={link} target="_blank" rel="noopener noreferrer" style={look}>
                        {"Open "}
                        {label}
                        {m.name ? ": " + m.name : ""}
                    </a>
                ) : (
                    <span
                        key={i}
                        style={{
                            ...look,
                            color: "#8B8B94",
                        }}
                    >
                        {"The "}
                        {label}
                        {" is in the chat on the site"}
                    </span>
                )
            })}
        </div>
    )
}
function EmptyState(props) {
    const { conn, narrow, viaMac } = props
    const steps = [
        ["Install the extension", "Load the Roundtable Bridge folder in chrome://extensions with Developer mode on."],
        ["Sign in once", "Open ChatGPT, Claude, Gemini and Muse in this browser and sign in to each."],
        ["Pick and ask", "Pick an AI and its model, then send. Turn on Compare to ask several: you get one reply with a tab for each AI, named under its answer."],
    ]
    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                padding: narrow ? "28px 0 12px" : "64px 0 24px",
                gap: 14,
            }}
        >
            <Mark size={narrow ? 40 : 52} />
            <div
                style={{
                    fontSize: narrow ? 26 : 34,
                    fontWeight: 650,
                    letterSpacing: "-0.03em",
                    lineHeight: 1.1,
                }}
            >
                Ask once. Pick who answers.
            </div>
            <div
                style={{
                    color: "#8B8B94",
                    maxWidth: 520,
                    lineHeight: 1.6,
                }}
            >
                Your Claude, ChatGPT, Gemini and Muse accounts, working from one box. Ask one AI, or turn on Compare to ask several and
                switch between their answers with tabs.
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
                        <div
                            key={i}
                            style={{
                                background: "#151518",
                                border: "1px solid #26262C",
                                borderRadius: 14,
                                padding: 16,
                            }}
                        >
                            <div
                                style={{
                                    color: "#5E5E66",
                                    fontSize: 12,
                                    marginBottom: 8,
                                }}
                            >
                                {"Step "}
                                {i + 1}
                            </div>
                            <div
                                style={{
                                    fontWeight: 600,
                                    marginBottom: 6,
                                }}
                            >
                                {s[0]}
                            </div>
                            <div
                                style={{
                                    color: "#8B8B94",
                                    fontSize: 13,
                                    lineHeight: 1.5,
                                }}
                            >
                                {s[1]}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
