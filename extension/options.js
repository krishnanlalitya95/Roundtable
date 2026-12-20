document.getElementById("extId").textContent = chrome.runtime.id;

const box = document.getElementById("origins");
chrome.storage.sync.get("allowedOrigins").then(({ allowedOrigins = ["https://theroundtable.space", "https://www.theroundtable.space", "https://theroundtable.framer.ai"] }) => {
  box.value = allowedOrigins.join("\n");
});

document.getElementById("save").addEventListener("click", async () => {
  const list = box.value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      try {
        return new URL(s).origin;
      } catch (e) {
        return null;
      }
    })
    .filter(Boolean);
  await chrome.storage.sync.set({ allowedOrigins: list });
  box.value = list.join("\n");
  const s = document.getElementById("saved");
  s.textContent = "Saved";
  setTimeout(() => (s.textContent = ""), 1500);
});

document.querySelectorAll("button[data-url]").forEach((b) =>
  b.addEventListener("click", () => chrome.tabs.create({ url: b.dataset.url }))
);
