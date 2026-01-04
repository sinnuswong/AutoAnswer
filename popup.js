const scanButton = document.getElementById("scan");
const optionsButton = document.getElementById("options");
const statusEl = document.getElementById("status");

scanButton.addEventListener("click", async () => {
  setStatus("Scanning page...");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus("No active tab found.", true);
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "scanPage" }, (response) => {
    if (chrome.runtime.lastError) {
      setStatus("Cannot access this page.", true);
      return;
    }
    if (!response?.ok) {
      setStatus(response?.error || "Scan failed.", true);
      return;
    }

    setStatus(`Found ${response.found} question(s), answered ${response.answered}.`);
  });
});

optionsButton.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
}
