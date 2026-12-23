// Provider project home: pure decisions, shared by background + content and
// unit-tested without a browser. DOM work lives in content.js; every step
// there is optional and timed, and any failure degrades to a plain chat —
// answering is never blocked by project setup.
const RTProjectHome = (() => {
  // What to do before a run, given the toggle, whether this starts a new
  // provider chat, the provider's container kind, and any cached/manual URL.
  function decide({ enabled, newChat, kind, cachedUrl, homeUrl } = {}) {
    if (!enabled) return { action: "skip", reason: "off" };
    if (!newChat) return { action: "skip", reason: "continuing" };
    if (homeUrl) return { action: "open-cached", url: homeUrl, source: "start-link" };
    if (!kind || kind === "none") return { action: "plain", reason: "no project container on this AI" };
    if (cachedUrl) return { action: "open-cached", url: cachedUrl, source: "cache" };
    return { action: "find-or-create" };
  }

  // Normalise whatever the page reported into project/plain. Anything
  // unrecognised, missing or timed out is plain — never an error.
  function classify(result) {
    if (result && result.status === "project")
      return {
        status: "project",
        url: typeof result.url === "string" ? result.url : "",
        invoke: typeof result.invoke === "string" ? result.invoke : "",
        label: typeof result.label === "string" ? result.label : "Roundtable project",
      };
    return {
      status: "plain",
      url: "",
      invoke: "",
      label: "plain chat (project unavailable)",
      reason: result && typeof result.reason === "string" ? result.reason : "project unavailable",
    };
  }

  return { decide, classify };
})();
if (typeof module !== "undefined" && module.exports) module.exports = RTProjectHome;
