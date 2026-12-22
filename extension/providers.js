// Page selectors for each AI site.
// These sites change their markup often. If sending, attaching files, picking a
// tool or reading past chats stops working on one site, the fix is usually here:
// update the selector lists (first match wins) and reload the extension.
const AIRT_PROVIDERS = {
  chatgpt: {
    name: "ChatGPT",
    host: "chatgpt.com",
    home: "https://chatgpt.com/",
    input: ["#prompt-textarea", "div.ProseMirror[contenteditable='true']", "form textarea", "[contenteditable='true']"],
    send: ["button[data-testid='send-button']", "#composer-submit-button", "button[aria-label*='Send' i]"],
    stop: ["button[data-testid='stop-button']", "button[aria-label*='Stop' i]"],
    // Dec 21 page: the reply is [data-response-body]; older pages used author-role marks.
    responses: ["[data-response-body]", "[data-message-author-role='assistant'] .markdown", "[data-message-author-role='assistant']"],
    // A finished turn is marked complete; older pages showed the reply's button row.
    done: ["[data-talvt-turn-state='complete']", "button[data-testid='copy-turn-action-button']", "button[data-testid*='good-response' i]"],
    streaming: "[data-talvt-turn-state]:not([data-talvt-turn-state='complete'])",
    // Signed out, ChatGPT still shows a guest chat box, so look for its Log in button instead.
    // The button has no stable id, so it's found by its exact words.
    signedOut: ["button[data-testid='login-button']", "a[data-testid='login-button']", "a[href*='/auth/login']"],
    signedOutLabels: ["Log in", "Sign up for free"],
    // Whole assistant turn, used to find generated images and files.
    responseTurns: ["[data-response-body]", "[data-message-author-role='assistant']", "article[data-testid^='conversation-turn']"],
    modelButton: [
      "button[data-testid='model-switcher-dropdown-button']",
      "button[aria-label*='Model selector' i]",
      "button[aria-label*='model' i][aria-haspopup]"
    ],
    // Files: ChatGPT keeps a hidden file input in the composer.
    fileInput: ["form input[type='file']:not([accept^='image'])", "input[type='file'][multiple]", "input[type='file']"],
    attachOrder: ["input", "paste", "drop"],
    uploading: ["[data-testid*='upload' i] [role='progressbar']", "[aria-label*='Uploading' i]", "circle[stroke-dasharray]"],
    // Tools menu behind the "+" button in the composer.
    // Dec 21: the "+" is labelled "Add files and more"; its menu holds plain buttons.
    toolsButton: [
      "button[aria-label='Add files and more']",
      "button[aria-label*='Add files' i]",
      "button[data-testid='composer-plus-btn']",
      "button[aria-label*='Add photos' i]",
      "button[aria-label*='tools' i]"
    ],
    tools: { image: ["Create image"], build: ["Canvas"] },
    // Once a tool is on, the composer shows it as a chip with a remove button.
    toolOn: { image: ["button[aria-label='Remove Create image']", "button[aria-label^='Remove'][aria-label*='image' i]"], build: ["button[aria-label^='Remove Canvas']"] },
    // Tool chips that change what kind of answer comes back, and the Roundtable mode each one
    // belongs to. Before every send, any that don't match the mode are switched off.
    // Files ChatGPT made show as cards with a Download button (checked Dec 21: PDF, CSV,
    // Word, Excel, PowerPoint and HTML). Pressing it hands Roundtable the file.
    fileSteps: [{ each: "button[aria-label='Download file']" }],
    toolChips: [
      { sel: "button[aria-label='Remove Create image']", modes: ["image"] },
      { sel: "button[aria-label^='Remove Canvas']", modes: ["build"] },
      { sel: "button[aria-label^='Remove Deep research']", modes: [] },
      { sel: "button[aria-label^='Remove Agent']", modes: [] }
    ],
    // Connected apps: Settings > Plugins. ChatGPT opens settings as a dialog over the chat.
    connectors: {
      url: "https://chatgpt.com/#settings/Plugins",
      manage: "https://chatgpt.com/#settings/Plugins",
      steps: [["Settings"], ["Plugins", "Apps", "Connectors", "Apps & Connectors"]],
      scope: ["[role='dialog']"]
    },
    history: {
      listUrl: "https://chatgpt.com/",
      links: ["nav a[href^='/c/']", "a[href^='/c/']", "a[href*='/c/']"],
      pattern: "^/(?:g/[^/]+/)?c/[A-Za-z0-9-]+",
      scroll: ["nav .overflow-y-auto", "nav [class*='overflow-y']", "nav"]
    },
    turns: [{ sel: "[data-message-author-role]", roleAttr: "data-message-author-role" }]
  },
  claude: {
    name: "Claude",
    host: "claude.ai",
    home: "https://claude.ai/new",
    input: ["div.ProseMirror[contenteditable='true']", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button[aria-label='Send message']", "button[aria-label*='Send' i]"],
    stop: ["button[aria-label*='Stop' i]"],
    responses: [".font-claude-response", "[data-is-streaming] .font-claude-message", "[data-is-streaming]"],
    responseTurns: ["[data-is-streaming]", ".font-claude-response"],
    streaming: "[data-is-streaming='true']",
    done: ["button[data-testid='action-bar-copy']", "button[data-testid='action-bar-retry']"],
    signedOut: ["a[href='/login']", "a[href^='/login?']"],
    signedOutPath: "^/(login|signup|logout)",
    modelButton: [
      "button[data-testid='model-selector-dropdown']",
      "button[aria-label*='model' i][aria-haspopup]"
    ],
    fileInput: ["input[data-testid='file-upload']", "input[type='file'][multiple]", "input[type='file']"],
    attachOrder: ["input", "paste", "drop"],
    uploading: ["[data-testid*='file-thumbnail'] [role='progressbar']", "[aria-label*='Uploading' i]", "[data-testid*='uploading' i]"],
    // Files Claude made: its file cards and artifacts have Download buttons or links.
    // Built from Claude's usual page; Claude's site couldn't be opened to check it (Dec 21).
    fileSteps: [{ each: "a[href*='/download-file'], a[href*='/files/'][download], button[aria-label^='Download' i]" }],
    // Claude makes artifacts on its own when asked to build, so no tool switch is needed.
    toolsButton: [],
    tools: {},
    // Connectors: claude.ai/customize/connectors/yours lists the ones you've added.
    connectors: {
      url: "https://claude.ai/customize/connectors/yours",
      manage: "https://claude.ai/customize/connectors",
      steps: [],
      scope: ["main"]
    },
    history: {
      listUrl: "https://claude.ai/recents",
      links: ["a[href^='/chat/']", "a[href*='/chat/']"],
      pattern: "^/chat/[A-Za-z0-9-]+",
      scroll: ["main .overflow-y-auto", "main [class*='overflow-y']", "main"]
    },
    turns: [
      { sel: "[data-testid='user-message']", role: "user" },
      { sel: ".font-claude-response", role: "assistant" }
    ]
  },
  gemini: {
    name: "Gemini",
    host: "gemini.google.com",
    home: "https://gemini.google.com/app",
    input: ["rich-textarea .ql-editor", ".ql-editor[contenteditable='true']", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button.send-button", "button[aria-label*='Send' i]"],
    stop: ["button[aria-label*='Stop' i]", "button.send-button.stop"],
    responses: ["model-response message-content .markdown", "model-response .markdown", "model-response"],
    // Good, Bad, Redo and Copy appear under a reply once it's finished.
    done: ["message-actions copy-button", "message-actions button[aria-label='Copy']", "message-actions regenerate-button"],
    signedOut: ["a[href*='accounts.google.com/ServiceLogin']", "a[href*='accounts.google.com/v3/signin']"],
    signedOutLabels: ["Sign in"],
    responseTurns: ["model-response"],
    modelButton: [
      "button[data-test-id='bard-mode-menu-button']",
      "[data-test-id='bard-mode-menu-button'] button",
      "button[aria-label*='mode' i][aria-haspopup]"
    ],
    // Gemini only creates its file input when you click Upload, which opens the
    // system file picker, so files are pasted or dropped into the box instead.
    fileInput: [],
    attachOrder: ["paste", "drop"],
    uploading: ["uploader-file-preview [role='progressbar']", "mat-progress-spinner", "[aria-label*='Uploading' i]"],
    // Dec 21: "Upload & tools" opens a menu with Create image, Create video and more.
    toolsButton: ["button[aria-label='Upload & tools']", "toolbox-drawer button", "button[aria-label*='Tools' i]", "button[data-test-id*='toolbox' i]"],
    tools: { image: ["Create image"], video: ["Create video"], gif: ["Create video"], build: ["Canvas"] },
    toolOn: { image: ["button[aria-label='Deselect Images']"], video: ["button[aria-label='Deselect Videos']"], gif: ["button[aria-label='Deselect Videos']"], build: ["button[aria-label='Deselect Canvas']"] },
    toolChips: [
      { sel: "button[aria-label='Deselect Images']", modes: ["image"] },
      { sel: "button[aria-label='Deselect Videos']", modes: ["video", "gif"] },
      { sel: "button[aria-label='Deselect Canvas']", modes: ["build"] },
      // Any other tool Gemini shows as a chip (Deep Research, Music and the like).
      { sel: "button[aria-label^='Deselect']", modes: [] }
    ],
    // "Create video" also lives in the sidebar.
    sideTools: { video: ["Create video"], gif: ["Create video"] },
    // Connected Apps: Customize > Connectors in the sidebar; gemini.google.com/apps lists them all.
    connectors: {
      url: "https://gemini.google.com/apps",
      manage: "https://gemini.google.com/apps",
      steps: [["Connectors"]],
      scope: ["main", "body"]
    },
    history: {
      listUrl: "https://gemini.google.com/app",
      links: ["a[data-test-id='conversation']", "conversations-list a[href*='/app/']", "a[href^='/app/']"],
      pattern: "^/(?:u/\\d+/)?app/[A-Za-z0-9]+",
      scroll: ["conversations-list", "infinite-scroller", "side-navigation-content", "bard-sidenav"]
    },
    turns: [
      { sel: "user-query", role: "user" },
      { sel: "model-response", role: "assistant" }
    ]
  },
  // Meta's Muse, read on its live page on Dec 21. Messages sit in a role="log" list,
  // each marked data-message-role (user or assistant). One answer can come as
  // several assistant messages in a row (the words, then a picture), so the reply
  // is every assistant message after your last one.
  muse: {
    name: "Muse",
    host: "muse.ai",
    home: "https://muse.ai/",
    input: ["textarea", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button[aria-label*='Send' i]", "button[type='submit']", "button[data-testid*='send' i]"],
    stop: ["button[aria-label*='Stop' i]"],
    responses: ["[data-message-role='assistant']", "[data-message-author-role='assistant']", "[data-role='assistant']"],
    responseTurns: ["[data-message-role='assistant']"],
    replyGroup: { item: "[data-message-role]", user: "[data-message-role='user']", assistant: "[data-message-role='assistant']" },
    // While Muse writes, the list shows "Muse is responding".
    busyText: "is responding",
    busyScope: ["[role='log'][aria-label='Chat messages']", "[role='log']", "main"],
    // A finished message shows its React button.
    done: ["button[aria-label='React']", "button[aria-label='Share']"],
    // A made video shows as a still picture until the pointer is over it; then the
    // player loads (checked Dec 21). Its label carries the file name.
    videoWrap: ["[data-hatch-video-wrapper]", "[data-testid*='presentation-video']"],
    // Files Muse made are cards; right-clicking one gives Reply, Copy and Download (Dec 21).
    fileSteps: [{ each: "[data-testid^='hatch-chat-file-card-']", context: true, then: [{ item: "Download" }] }],
    signedOutText: "Log in or create an account",
    modelButton: ["button[aria-label*='model' i][aria-haspopup]"],
    fileInput: ["input[type='file']"],
    attachOrder: ["input", "paste", "drop"],
    uploading: ["[role='progressbar']"],
    // Muse has no image or video button: it makes them when asked in words, which
    // Roundtable does for these modes. ("Attach file", the "+", opens a file picker.)
    toolsButton: [],
    tools: {},
    // Meta documents Muse's connectors (Settings > Connectors) only in its phone app.
    // This tries the same labels on the website, which may not have them.
    connectors: {
      url: "https://muse.ai/",
      manage: "https://muse.ai/",
      steps: [["Settings"], ["Connectors"]],
      scope: ["[role='dialog']", "main", "body"]
    },
    history: {
      listUrl: "https://muse.ai/",
      links: ["nav a[href*='/chat/']", "a[href*='/chat/']", "nav a[href*='/c/']", "a[href*='/conversation']"],
      pattern: "^/(?:chat|c|conversation|conversations)/[A-Za-z0-9_-]+",
      scroll: ["nav", "aside"]
    },
    turns: [
      { sel: "[data-message-role]", roleAttr: "data-message-role" },
      { sel: "[data-message-author-role]", roleAttr: "data-message-author-role" },
      { sel: "[data-role]", roleAttr: "data-role" }
    ]
  }
};

const AIRT_MENU_ITEMS = ["[role='menuitemradio']", "[role='menuitemcheckbox']", "[role='menuitem']", "[role='option']", "mat-option", "button.mat-mdc-menu-item"];

// Where generated pictures and files may be stored, so the extension can copy
// them into Roundtable.
const AIRT_MEDIA_HOSTS = [/\.googleusercontent\.com$/, /\.oaiusercontent\.com$/, /^chatgpt\.com$/, /\.chatgpt\.com$/, /\.fbcdn\.net$/, /^muse\.ai$/, /\.muse\.ai$/, /^claude\.ai$/, /\.claude\.ai$/];

function airtProviderForHost(host) {
  for (const [id, p] of Object.entries(AIRT_PROVIDERS)) {
    if (host === p.host || host.endsWith("." + p.host)) return id;
  }
  return null;
}
