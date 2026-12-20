// Page selectors for each AI site.
// These sites change their markup often. If sending, model picking or reading
// replies stops working on one site, the fix is usually here: update the
// selector lists (first match wins) and reload the extension.
const AIRT_PROVIDERS = {
  chatgpt: {
    name: "ChatGPT",
    host: "chatgpt.com",
    home: "https://chatgpt.com/",
    input: ["#prompt-textarea", "div.ProseMirror[contenteditable='true']", "form textarea", "[contenteditable='true']"],
    send: ["button[data-testid='send-button']", "#composer-submit-button", "button[aria-label*='Send' i]"],
    stop: ["button[data-testid='stop-button']", "button[aria-label*='Stop' i]"],
    responses: ["[data-message-author-role='assistant'] .markdown", "[data-message-author-role='assistant']"],
    modelButton: [
      "button[data-testid='model-switcher-dropdown-button']",
      "button[aria-label*='Model selector' i]",
      "button[aria-label*='model' i][aria-haspopup]"
    ]
  },
  claude: {
    name: "Claude",
    host: "claude.ai",
    home: "https://claude.ai/new",
    input: ["div.ProseMirror[contenteditable='true']", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button[aria-label='Send message']", "button[aria-label*='Send' i]"],
    stop: ["button[aria-label*='Stop' i]"],
    responses: [".font-claude-response", "[data-is-streaming] .font-claude-message", "[data-is-streaming]"],
    streaming: "[data-is-streaming='true']",
    modelButton: [
      "button[data-testid='model-selector-dropdown']",
      "button[aria-label*='model' i][aria-haspopup]"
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
    modelButton: [
      "button[data-test-id='bard-mode-menu-button']",
      "[data-test-id='bard-mode-menu-button'] button",
      "button[aria-label*='mode' i][aria-haspopup]"
    ]
  },
  // Meta's Muse (beta): selectors are best guesses until tested on the live
  // site. If replies aren't found, the extension falls back to reading the
  // page text that appears after your message.
  muse: {
    name: "Muse",
    host: "muse.ai",
    home: "https://muse.ai/",
    input: ["textarea", "[contenteditable='true'][role='textbox']", "[contenteditable='true']"],
    send: ["button[aria-label*='Send' i]", "button[type='submit']", "button[data-testid*='send' i]"],
    stop: ["button[aria-label*='Stop' i]"],
    responses: [
      "[data-message-author-role='assistant']",
      "[data-role='assistant']",
      "[data-testid*='assistant' i]",
      "[data-testid*='bot-message' i]"
    ],
    modelButton: ["button[aria-label*='model' i][aria-haspopup]"],
    textFallback: true
  }
};

const AIRT_MENU_ITEMS = ["[role='menuitemradio']", "[role='menuitem']", "[role='option']", "mat-option", "button.mat-mdc-menu-item"];

function airtProviderForHost(host) {
  for (const [id, p] of Object.entries(AIRT_PROVIDERS)) {
    if (host === p.host || host.endsWith("." + p.host)) return id;
  }
  return null;
}
