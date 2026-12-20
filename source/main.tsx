import * as React from "react"
import { createRoot } from "react-dom/client"
import Roundtable from "./Roundtable"

function App() {
    return (
        <div style={{ position: "fixed", top: "env(safe-area-inset-top)", right: "env(safe-area-inset-right)", bottom: "env(safe-area-inset-bottom)", left: "env(safe-area-inset-left)" }}>
            <Roundtable
                extensionId="bahhgndokmgocepfnomapdnopbicpbgk"
                claudeModels="Auto, Opus, Sonnet, Haiku"
                chatgptModels="Auto, Instant, Thinking, Pro"
                geminiModels="Auto, Fast, Thinking, Pro"
                museModels="Auto"
                style={{ height: "100%" }}
            />
        </div>
    )
}

createRoot(document.getElementById("root")!).render(<App />)
