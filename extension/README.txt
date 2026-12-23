Roundtable Bridge 0.14.0 (desktop Dia, Chrome, Edge, Brave or Arc)

Install
1. Unzip this folder somewhere you'll keep it.
2. Open chrome://extensions and switch on "Developer mode" (top right).
3. Remove any older Roundtable Bridge card first (and the old "AI Roundtable Bridge").
   Only one copy can have this ID, so an old copy left in place keeps running instead.
4. Click "Load unpacked" and choose this folder.
   The extension ID will be: lljgobmdnpkllpmfahfccdbnkjemecik
5. Open https://theroundtable.space (needs https; the site already uses this ID).
6. Pin the Roundtable icon (puzzle-piece menu > pin) so you can see its badge.

Toolbar icon
  Colour mark, "ON" (violet)   a Roundtable page is connected
  "!" (amber)                  a Roundtable page was blocked; click the icon and press "Allow and reload"
  Grey mark, no badge          no Roundtable page is connected

Click the icon to see the connection, each AI site (Signed in, Signed out, Not open),
the extension ID, and which Roundtable addresses are allowed.

New in 0.14.0
  Projects     New chats start inside a "Roundtable" project on each AI
               where supported (ChatGPT/Claude projects; Gemini skill
               invoked per chat; Muse plain). Best effort: if a project
               can't be opened, the chat is plain and the card says so.
               Existing chats never move. Toggle in Roundtable Settings.

New in 0.13.4
  Image mode   Gemini's raw protocol payload no longer leaks into the card
               when asking for an image: template/creator artwork is not
               treated as the generated image or a source, and only a
               clean caption (or the preview alone) is shown.

New in 0.13.3
  Formatting   Replies keep their formatting — headings, bold, numbered and
               nested lists, tables, code blocks, quotes and links — read
               from the page itself, even in a background tab. A flattened
               read no longer beats a formatted one of similar length.
  Sources      Source links come back with the reply: from the AI's own
               stream (ChatGPT/Claude citations) and from the reply's
               sources in the page, cleaned and deduped.
  Fetch again  A reply that finished on the AI site can be fetched again:
               Roundtable reopens that chat and re-reads the latest reply
               without sending your message again. If that AI is busy
               answering something else, it says so instead of disturbing it.

New in 0.13.2
  Finishing    A complete answer that stops changing now finishes even if
               the AI tab still shows stale busy markup in the background
               (Gemini answers could sit at "Writing..." forever). Live
               streaming is never cut: any change restarts the wait, and
               a still-busy finish carries a warning to check the chat.

New in 0.13.1
  Recovery     If an AI tab reloads or navigates while answering (Gemini does
               this when a new chat gets its address), Roundtable now waits,
               re-reads the chat and resumes fetching instead of giving up.
               Partial streamed text is kept either way.

New in 0.13.0
  Streaming    Replies stream in as the AI writes them, read from the site's
               own answer stream, with the page text as fallback. Pressing
               stop in Roundtable stops the AI and keeps the partial reply;
               a queued send can be cancelled before it starts.
  Health       Before typing, Roundtable checks the tab is alive, signed in
               and has a message box, and says exactly what's wrong if not.
  Own window   Optional, in the popup's Settings: keep the AI tabs together
               in one unfocused window instead of among your own tabs.

New in 0.12.0
  Fetched back Answers that finished on the AI site but never arrived in
               Roundtable are now picked up: replies are matched to the message
               you sent, a restarted extension still routes the answer home,
               and a closed/reloaded AI tab reports straight away.
  Pictures     Image and video modes wait for the picture/video itself (not
               just the words), look inside the whole reply turn, and bring
               back posters, canvases and download-button media as fallbacks.
               Modes an AI can't do say so instead of sending words silently.
  Connectors   Connector lists (Figma and the rest) are read from cards,
               headings and badges as well as buttons, scrolled through, and
               merged, so connected apps show as connected.

New in 0.11.0
  Queue        Sending to the same AI twice no longer kills the first answer: the
               second message waits its turn. The signed-in tab with a chat box is
               picked when several tabs of one site are open.
  Honest ends  A failed or empty reply no longer comes back as "done" with the
               previous answer's pictures/files attached, and a reply that timed
               out says it may be incomplete.
  Files        Attachments attach once, never send mid-upload, and oversize or
               uncollectable files are reported instead of silently dropped.
               The download catcher always switches itself off again.
  Security     Only theroundtable.space is always allowed to drive your AI
               accounts. Any other address must be allowed once from the popup.
  Also         Canvas mode no longer toggles Canvas off when it was already on;
               Muse past chats read again; popup Check closes tabs it opened.

New in 0.10.0
  Files        Files the AIs make come back into Roundtable as files: ChatGPT's PDF, CSV,
               Word, Excel, PowerPoint and HTML cards, and Muse's file cards and videos.
               Roundtable presses the site's own Download and catches the file, so nothing
               lands in your Downloads folder. Gemini shows code instead of files, so when
               you ask for files its code blocks come back as files (rt-test.csv and so on).
               Claude's file cards are read the same way (not yet tried on Claude's site).
  Muse video   Muse shows a made video as a still until it's pointed at; Roundtable wakes it
               and brings the video across.
  Tools        Before every send, a tool left on from the last request (Gemini's Create image,
               say) is switched off unless this request's mode needs it.

New in 0.9.0
  Pictures     Image mode switches on each site's own tool, as the sites show it today:
               ChatGPT's "+" > Create image, Gemini's Upload & tools > Create image or
               Create video. Muse has no such button and makes pictures when asked in words.
  Results      Pictures the AIs make come back into Roundtable: ChatGPT's new reply layout
               is read, and Muse's answers, which arrive as words then a picture, are read whole.
  Clean text   Muse's "is responding" line and the message box no longer end up in replies,
               and a finished Muse answer no longer stays on "Writing".

New in 0.8.1
  Fix          No more "Cannot read properties of undefined (reading 'onMessage')" in AI
               tabs that were open while the extension was removed or reloaded. Such tabs
               now stay quiet and get a working helper when Roundtable needs them.

New in 0.8.0
  Steady link  Roundtable and the extension check in with each other every 20 seconds, and
               a dropped link comes back by itself in a second or two without the AIs
               flashing offline.
  Awake tabs   While Roundtable is open, Chrome's Memory Saver can't put the AI tabs to sleep.
               A tab that was already asleep shows as asleep, not offline, and wakes when you ask.
  Updates      After an update, open AI tabs get the new helper straight away, so they don't
               need reloading by hand.
  Sign-in      An AI page without its chat box on screen (loading, settings) no longer counts
               as signed out.

New in 0.7.0
  Finished     A reply counts as finished when the site's own reply buttons (Copy, Redo,
               thumbs) appear and nothing is being written, not after a quiet pause.
  Pictures     Pictures that can't be downloaded (Gemini's) are copied from the page.
  Clean text   Screen-reader labels such as "Gemini said" and thinking blocks are left out.
  Sign-in      Signed-out sites are spotted by their Log in button, so a guest chat box no
               longer counts as signed in, and sending there stops with a clear message.
  Check        Each AI in the popup has a Check button that says what Roundtable can find
               on that site. It only looks; it never types or sends.
  Heartbeat    The AI tab tells Roundtable every 20 seconds that it's still working, so a
               lost answer stops after 3 quiet minutes instead of waiting forever.
  Check the version on Roundtable Bridge's card in chrome://extensions after updating:
  it should say 0.7.0. If it shows an older number, Chrome is loading another folder.

New in 0.6.0
  Steadier     Answers are no longer cut short when an AI pauses to think or search;
               thinking text and buttons are left out of the reply. A sleeping or stuck
               AI tab is reloaded once instead of failing with "couldn't connect".
  Sign-in      Roundtable asks which AIs are signed in and greys out the ones that aren't.
  New look     The Block mark in the Iris colours, each AI's own logo in the popup.
  To update: unzip over the same folder (or Load unpacked again), press the reload icon
  on Roundtable Bridge in chrome://extensions, then reload your open AI tabs once.

New in 0.5.0
  Connectors   Roundtable's Connectors panel can read which apps each AI site has
               connected (Claude, ChatGPT, Gemini; Muse only if its website lists them).
               It opens the site's own connectors page in a background tab, reads the
               list and closes the tab. It never connects or removes anything.
  Projects     In a Roundtable project, each AI carries on its own earlier chat on its
               site, so the extension opens that chat before typing.
  To update: unzip over the same folder (or Load unpacked again), then press the
  reload icon on Roundtable Bridge in chrome://extensions. The ID stays the same.

New in 0.4.0
  Works with theroundtable.space and www.theroundtable.space (GitHub Pages).
  New Roundtable star icon.

New in 0.3.0
  Files      The paperclip (or drag, or paste) sends up to 10 files, 20 MB each, to every AI
             you picked. Each one starts a new chat so the files land cleanly.
  Modes      Chat, Build, Image, Video, GIF. Only AIs that can do the mode are offered,
             with only their matching models. Edit the lists in source/main.tsx
             (buildModels, imageModels and so on: "AI: model, model; AI: model").
  Past chats Reads your recent chats from each site. (The Roundtable page doesn't show
             this for now; the extension still supports it.)

What each site does from Roundtable
  Claude   files, chat, build (artifacts). GIF via its file tools. No images or video.
  ChatGPT  files, chat, build (Canvas), images, GIF via code. No native video.
  Gemini   files (pasted in), chat, build (Canvas), images, video (needs a Google AI plan).
           Gemini's own GIFs only work in some countries, so it's left out of GIF.
  Muse     files, chat, images and video asked for in words (it has no tool button).

Always allowed: https://theroundtable.space and https://www.theroundtable.space.
Any other address must be allowed once from the popup.
Add other addresses under Settings in the popup.

If one AI stops sending, attaching, switching tools, listing chats or reading connectors
after a site update:
the page selectors live in providers.js.
Edit them, then press the reload icon on the extension in chrome://extensions.
