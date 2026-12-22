# Roundtable

One box for Claude, ChatGPT, Gemini and Muse, using your own signed-in accounts.
Live at https://theroundtable.space

- `index.html`, `app.js`: the site (served by GitHub Pages). `app.js` is built from `source/`.
- `source/Roundtable.jsx`: the Roundtable page. `source/projects.js`: projects and their GitHub log.
  `source/main.tsx`: which models each AI offers. Rebuild with `source/build.sh`.
- `brand/`: the Roundtable Block mark — four dots in a square, Iris ramp (SVG and PNG icons)
- `extension/`: Roundtable Bridge 0.12.0 (ID lljgobmdnpkllpmfahfccdbnkjemecik); load unpacked in chrome://extensions

## How it works

- **One box, any mix of AIs.** Pick one or several AIs and send; their answers show in one reply, with a tab for each AI.
  Under any answer, **Also ask** sends the same message to one more AI and adds its answer as a new tab, and
  **Review with** asks another AI to check an answer. Sending to the same AI twice queues instead of
  interrupting the answer being written.
- **Projects.** Make a project, then start as many chats in it as you like (**+ New chat**). A project keeps a log, `ROUNDTABLE.md`, of what was asked and what came of it. Every AI you use in the
  project is given the log, so each one knows what has been done: the whole log when it starts a new chat, and only the
  new entries when it carries on its own earlier chat on its site. Each AI ends its answer with a one-line "Log:" summary,
  which Roundtable saves as the entry.
  - A new project gets its own private GitHub repo, `roundtable-<name>`, under your account: `ROUNDTABLE.md` (the log),
    `chats/` (one file per chat with your messages and every AI's answer), `uploads/` (files you attached) and
    `generated/` (pictures, GIFs and videos the AIs made).
    You can also point a project at a repo you already have, or keep it in this browser only and move it to GitHub later.
  - This needs a GitHub token in Settings (a classic token with the `repo` scope, or a fine-grained token for all
    repositories with Administration and Contents set to read and write). It stays in the browser's local storage.
- **Connectors.** The Connectors panel shows the apps each AI has connected on your account. The extension opens each
  site's own connectors page in a background tab and reads the list; it never connects or removes anything.
  Claude, ChatGPT and Gemini have these pages; Meta documents Muse's connectors only in its phone app.

- **Context carries.** Follow-ups resume each AI's own site chat; attachments stay in the same thread, and an AI
  starting fresh or joining a chat late is given the earlier conversation and project log it has not seen.
- **Phone relay, more than one computer.** Name each computer that answers (for example iMac, MacBook Air), turn on
  "This computer answers" on each, and pick from the phone which one a message goes through.
- **Type and colour.** Plus Jakarta Sans across the site and the extension. Block mark in the Iris ramp; amber means
  needs you, red means error, connected/ready is Iris — no other signal colours.
