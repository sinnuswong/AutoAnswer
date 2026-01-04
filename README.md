# AutoAnswer Chrome Extension

AutoAnswer scans pages for quiz questions (radio/checkbox inputs), calls an OpenAI-compatible API to pick answers, and automatically selects them.

## Load the extension

1. Open Chrome and go to `chrome://extensions`.
2. Enable Developer Mode.
3. Click **Load unpacked** and select this folder.
4. Open the extension settings and configure your API key.

## How it works

- The content script finds grouped radio/checkbox inputs and extracts question text and option labels.
- The background service worker calls the configured API (`/v1/chat/completions`).
- Answers are parsed and applied to the page inputs.

## Notes

- The extension needs `host_permissions` for the API endpoint you configure, so it uses `<all_urls>` by default.
- Some quiz layouts may need more specific selectors; adjust `content.js` if necessary.
