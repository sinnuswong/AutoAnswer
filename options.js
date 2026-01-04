const form = document.getElementById("settings-form");
const statusEl = document.getElementById("status");

const fields = {
  apiKey: document.getElementById("apiKey"),
  baseUrl: document.getElementById("baseUrl"),
  model: document.getElementById("model"),
  temperature: document.getElementById("temperature"),
  autoRun: document.getElementById("autoRun")
};

const DEFAULTS = {
  apiKey: "",
  baseUrl: "https://api.openai.com",
  model: "gpt-4o-mini",
  temperature: 0,
  autoRun: false
};

chrome.storage.sync.get(DEFAULTS, (settings) => {
  fields.apiKey.value = settings.apiKey;
  fields.baseUrl.value = settings.baseUrl;
  fields.model.value = settings.model;
  fields.temperature.value = settings.temperature;
  fields.autoRun.checked = settings.autoRun;
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const payload = {
    apiKey: fields.apiKey.value.trim(),
    baseUrl: fields.baseUrl.value.trim() || DEFAULTS.baseUrl,
    model: fields.model.value.trim() || DEFAULTS.model,
    temperature: Number(fields.temperature.value || DEFAULTS.temperature),
    autoRun: fields.autoRun.checked
  };

  chrome.storage.sync.set(payload, () => {
    setStatus("Settings saved.");
  });
});

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle("error", isError);
  setTimeout(() => {
    statusEl.textContent = "";
  }, 2000);
}
