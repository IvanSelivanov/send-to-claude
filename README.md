# Send to Claude

A Chrome extension: select text on any page → right-click → **Claude** → pick an action. A new chat opens on claude.ai with the selection already pasted in and, optionally, the page context.

## Default actions

| Action | Context | Auto-send |
|---|---|---|
| Ask about the selection… | whole page | no — type your question |
| Explain | block around the selection | yes |
| Code review | block around the selection + GitHub file/PR | yes |
| Draft a reply (GitHub/email/chat) | whole page | yes |
| Translate to Russian | — | yes |
| Summarize | — | yes |

Shortcuts: **Alt+Shift+C** — ask, **Alt+Shift+R** — code review (change them at `chrome://extensions/shortcuts`).

Templates, the set of actions, the context mode and the page text limit are configured in "Settings…". Template variables: `{text}`, `{url}`, `{title}`, `{around}`, `{page}`, `{meta}`.

## Installation

1. Download or clone the repository.
2. Open `chrome://extensions` → turn on "Developer mode".
3. Click "Load unpacked" → select the repository folder.

## How it works

- `background.js` — context menu and shortcuts; collects the selection (with line breaks) and the page context via `chrome.scripting`, then opens `claude.ai/new`.
- `claude_inject.js` — on claude.ai, inserts the prompt into the input field (via a paste event) and clicks "Send" if needed. If the field is not found, it copies the text to the clipboard.
- `options.html/js` — settings, stored in `chrome.storage.sync`.

Limitations: scripts do not run on `chrome://` pages or in the built-in PDF viewer — only Chrome's selection text is used there (without line breaks). claude.ai selectors may change.
