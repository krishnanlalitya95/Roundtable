import * as React from "react"
import { createRoot } from "react-dom/client"
// Built from the Roundtable component in Framer (same code, compiled).
import Roundtable from "./Roundtable.compiled.js"

const R: any = Roundtable

function App() {
    return (
        <div style={{ position: "fixed", top: "env(safe-area-inset-top)", right: "env(safe-area-inset-right)", bottom: "env(safe-area-inset-bottom)", left: "env(safe-area-inset-left)" }}>
            <R
                extensionId="lljgobmdnpkllpmfahfccdbnkjemecik"
                claudeModels="Auto, Opus, Sonnet, Haiku"
                chatgptModels="Auto, Instant, Thinking, Pro"
                geminiModels="Auto, Fast, Thinking, Pro"
                museModels="Auto"
                buildModels="Claude: Auto, Opus, Sonnet, Haiku; ChatGPT: Auto, Instant, Thinking; Gemini: Auto, Fast, Thinking, Pro"
                imageModels="ChatGPT: Auto, Instant, Thinking, Pro; Gemini: Auto, Fast, Thinking, Pro; Muse: Auto"
                videoModels="Gemini: Auto; Muse: Auto"
                gifModels="ChatGPT: Auto, Thinking; Claude: Auto, Opus, Sonnet"
                style={{ height: "100%" }}
            />
        </div>
    )
}

createRoot(document.getElementById("root")!).render(<App />)
