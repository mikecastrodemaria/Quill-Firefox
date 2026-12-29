# ✒️ Quill for Firefox

The Quill chat in a Firefox **sidebar** (which you can put on the right), with the same providers as [Quill for Thunderbird](https://github.com/mikecastrodemaria/Quill) and the ability to **talk with the current page**.

Full specification: [SPECIFICATION.md](SPECIFICATION.md). Chromium version: [Quill-Chrome](https://github.com/mikecastrodemaria/Quill-Chrome).

![Quill summarizing the current page in the sidebar](screenshots/1-summarize.png)

| | |
|---|---|
| ![Tick several tabs, or a whole tab group, in the Pages list](screenshots/2-pages.png) | ![Summarize compares the ticked pages](screenshots/3-compare.png) |
| ![Ask a vision model about a screenshot](screenshots/4-screenshot.png) | ![Slash commands and custom prompts](screenshots/5-commands.png) |
| ![Local conversation history](screenshots/6-history.png) | ![Custom provider and custom prompts in the options](screenshots/7-options.png) |

## Features

**Chat**

- Sidebar toggled from the Quill toolbar button or `Alt+Shift+Q`
- Multi-turn chat, Markdown rendering, Copy button, Markdown export
- Optional local conversation history with search, off by default
- Providers: **Anthropic (Claude)**, **OpenAI**, **OVHcloud AI Endpoints**, **Ollama** (local), plus any **custom OpenAI-compatible endpoint** (OpenRouter, Mistral, Groq, LM Studio, vLLM...), switchable from the sidebar header
- **Several models in the menu**: in the options, tick the models you want for each provider; the menu at the top of Quill then switches provider and model in one click, without leaving the conversation
- **Agent mode** (off by default, turned on in the options): the model works by itself, step by step. It reads, searches and scrolls your tabs, and can click, fill a text field, choose in a list, load an address or open a tab. Every action is shown first, with the element outlined in the page, and waits for Allow or Refuse; "Always on this site" stops the questions for one site. Password and payment fields are never filled. Its reach: the current tab, the tabs ticked in Pages and the tabs of the "Quill" tab group it opens. A Stop button ends a run, which is cut after 20 rounds. Needs a model that supports tools
- Interface in English and French

**Work with the page**

- "Current page" card (favicon, title, URL) following the active tab
- **Page** toggle: attaches the page title, URL and text to your message (once per page), and shows its estimated size in tokens before you send
- Page text is cleaned first: menus, footers, sidebars, cookie banners and hidden elements are left out; headings and lists are kept as light Markdown
- Quick actions: Summarize, Key points, Translate, Explain selection
- **Screenshot** button: attaches the visible part of the page, or an area you drag over it, for vision-capable models (Claude, GPT-4o, Ollama vision models...)
- **Images** button: sends the main images of the page (up to 4, resized to 1024 px) to a vision-capable model, with the page text when "Page" is on

**Work with several pages**

- **Pages** button: tick up to 10 tabs of the window and ask one question about all of them. Each page is read only when ticked and sent in its own block; the token estimate adds them up, and beyond three pages the text budget is shared
- When the current tab belongs to a **tab group**, one button ticks the whole group
- With several pages ticked, **Summarize** and **Key points** compare them. Translate, Images and the right-click menu keep acting on the current page
- The selection is cleared with each new conversation

**Your own prompts**

- Each prompt is a button and a `/command` (type `/` in the message box), with `{{selection}}` and `{{input}}` variables
- A prompt can **attach the page** (or the pages ticked in Pages), **attach the page images**, and **show in the right-click menu**
- **Export** and **Import** in the options: move your prompts between Chrome and Firefox, or keep a copy. Importing adds to your prompts and replaces none

**Right-click menu**

- "Quill: summarize this page", "explain / translate the selection", "describe this image"
- Your own prompts, when you chose to show them there: on a picture they run on that picture, on selected text they fill `{{selection}}`, elsewhere they run on the page

**Options page**

- API keys, endpoint URLs, live model lists, connection test, language, answer and page size limits, custom prompts, history on/off and clearing
- **Settings file**: export and import the options to move to another browser or computer. API keys are left out unless you tick the box, because they are written in plain text

Requires **Firefox 140 or later** (desktop), the first version with Firefox's built-in data collection consent.

## Install

From addons.mozilla.org: [Quill - AI sidebar](https://addons.mozilla.org/firefox/addon/quill-ai-sidebar/).

## Install from source / test

### Option A: temporary add-on (no tools needed)

1. Clone the repository:
   ```powershell
   git clone https://github.com/mikecastrodemaria/Quill-Firefox.git
   ```
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `manifest.json` at the repository root.
4. Open `about:addons` → **Quill** → **Permissions** and check that the API sites are allowed (turn on **Access your data for all websites** if you want page reading without being asked).
5. Open the options (`about:addons` → Quill → ⋯ → **Options**): enable a provider, enter its API key, **Test connection**.
6. Click the Quill toolbar button (or `Alt+Shift+Q`): the sidebar opens.
7. To put it on the right: open the sidebar's **Customize sidebar** panel (or, with the classic sidebar, the menu next to the sidebar title) and choose **Move sidebar to right**.

A temporary add-on is removed when Firefox closes. After editing the code, click **Reload** on the Quill card in `about:debugging`.

### Option B: `web-ext` (auto-reload, lint)

Requires Node.js.

```powershell
npx web-ext run --source-dir .
```

```powershell
npx web-ext lint --source-dir . --ignore-files "*.md" "screenshots" "screenshots/**"
```

`web-ext run` starts a clean Firefox profile with the add-on installed and reloads it on every file change.

### Test checklist

| # | Test | Expected |
|---|---|---|
| 1 | Ask "Hello" | An answer appears; a follow-up question keeps the context |
| 2 | Open a Wikipedia article → **Summarize** | Firefox may ask for site access (**Allow**), then a summary of the article |
| 3 | Turn on **Page**, ask a question about the article | The answer uses the page content; the message shows a 📄 tag |
| 4 | Switch tabs | The context card follows the active tab |
| 5 | Select a paragraph → right click → **Quill: explain the selection** | The sidebar opens and explains the text |
| 6 | Open `about:preferences` | "This page can't be read", chat still works |
| 7 | Change the provider in the header | The next answer comes from that provider |
| 8 | Enter a wrong API key and ask something | Clear error message, the question stays in the input |
| 9 | Open three articles, click **Pages**, tick them, **Done**, then **Summarize** | The button reads "3 pages", the message shows a "3 pages" tag and the answer compares the articles |
| 10 | Put two tabs in a tab group, open **Pages** from one of them | A "This tab's group (2 pages)" button ticks both |
| 11 | Click **New chat** | The Pages selection is cleared |
| 12 | Click the camera button, drag over an area, send a question (vision model) | The answer describes the captured area |
| 13 | Right click a picture → **Quill: describe this image** (vision model) | The sidebar opens and describes that picture |
| 14 | In the options, add a prompt with "Show in the right-click menu", then type `/` in the message box | The prompt is listed as a command, shown as a button and present in the right-click menu |
| 16 | In the options, tick two more models for a provider, then open the menu at the top of Quill | The menu lists the three models; picking one changes the model used by the next answer |
| 17 | In the options, tick "Show the Agent switch", turn Agent on in the sidebar and ask "what is on this page?" | The answer shows its steps ("Read the page"); nothing is clicked |
| 18 | With Agent on, ask it to click a button of the page | The button is outlined in the page and a question offers Allow / Always on this site / Refuse; nothing happens before you answer |
| 19 | Ask the agent to open an address | After Allow, the tab opens in a tab group named "Quill" |
| 15 | Turn on the history in the options, chat, reopen the sidebar, click the clock | Past conversations are listed and searchable; screenshots and images are not kept |

**Debugging:** `about:debugging` → Quill → **Inspect** opens the DevTools for the add-on (background, sidebar and options pages).

### Ollama

Ollama needs no API key, but it rejects requests from extensions by default. When that happens, Quill shows the steps for your system, both in the sidebar and with **Test connection** in the options. On Windows:

1. Run this in PowerShell (it covers Chrome and Firefox, and replaces any value `OLLAMA_ORIGINS` already has):

   ```powershell
   setx OLLAMA_ORIGINS "chrome-extension://*,moz-extension://*"
   ```

2. Right click the Ollama icon near the clock, choose **Quit Ollama**, then start it again from the Start menu.
3. Try again in Quill.

## Page access

A page is read only when you turn on **Page**, run an action or tick it in **Pages**; tabs you did not tick are never read, and nothing is read in the background. Site access is an optional permission, requested on first use and revocable in `about:addons`. Firefox never lets add-ons read its own pages (`about:…`), addons.mozilla.org or the built-in PDF viewer.

Data only travels between your browser and the provider you chose: no Quill server, no telemetry.

## Differences from Quill-Chrome

| | Chrome | Firefox |
|---|---|---|
| Panel API | `sidePanel` (always on the right) | `sidebar_action` (left or right) |
| Background | service worker | event page (`background.scripts`) |
| Context menu API | `contextMenus` | `menus` |
| Shortcut | `Alt+Q` | `Alt+Shift+Q` |
| Ollama origin | `chrome-extension://*` | `moz-extension://*` |

## Structure

```
Quill-Firefox/
├── manifest.json        Manifest V3 (gecko id, sidebar_action)
├── background.js        Event page: toolbar button → sidebar, context menus (built-in and custom prompts)
├── styles.css           shared styles
├── core/
│   ├── API.js           ⇐ copy of plugin/html/API.js from Quill
│   ├── providers.js     provider list, including the custom OpenAI-compatible endpoint
│   ├── compat.js        fallback shim (Firefox already has `browser.*`)
│   ├── page.js          reads and cleans the text of a tab
│   ├── agent.js         agent mode: tools, actions in the page, the run loop
│   ├── tabs.js          several pages: window tabs, tab group, shared text budget
│   ├── capture.js       screenshot of the visible page, cropping
│   ├── images.js        main images of a page, resized for vision models
│   ├── store.js         custom prompts and conversation history (local storage)
│   ├── markdown.js      safe Markdown renderer
│   ├── help.js          step by step help shown under some errors
│   ├── backup.js        settings file: export, checked import
│   └── i18n.js          FR / EN strings
├── sidebar/             sidebar UI
├── options/             options page
├── images/              add-on icons
├── _locales/            add-on name and description
└── screenshots/         listing screenshots (not packaged)
```

`core/API.js` comes from [Quill for Thunderbird](https://github.com/mikecastrodemaria/Quill). `core/API.js`, `providers.js`, `agent.js`, `tabs.js`, `capture.js`, `images.js`, `store.js`, `help.js` and `backup.js` are **identical** in Quill-Chrome, and the sidebar is the Chrome side panel with `chrome.` replaced by `browser.`: any change there must be applied to both repositories.

## Package / publish

### Unsigned package (testing)

```powershell
npx web-ext build --source-dir . --ignore-files "*.md" ".gitignore" "screenshots" "screenshots/**" --overwrite-dest --filename "quill-firefox-{version}.xpi"
```

Produces `web-ext-artifacts/quill-firefox-<version>.xpi`. Release Firefox only accepts it as a temporary add-on; Developer Edition / Nightly accept it permanently with `xpinstall.signatures.required = false`.

### Signed package (self-distribution, not listed on AMO)

1. Get your API credentials at <https://addons.mozilla.org/developers/addon/api/key/> (JWT issuer + JWT secret). Never commit them.
2. Bump `version` in `manifest.json` if this version was already signed (AMO refuses to sign the same version twice).
3. Run, in PowerShell:
   ```powershell
   $env:WEB_EXT_API_KEY = Read-Host "JWT issuer"
   $env:WEB_EXT_API_SECRET = Read-Host "JWT secret"
   npx web-ext sign --source-dir . --channel unlisted --ignore-files "*.md" ".gitignore" "screenshots" "screenshots/**"
   ```
4. Mozilla validates and signs the add-on (usually a few minutes); the signed `.xpi` is downloaded into `web-ext-artifacts/`.
5. Install it in any Firefox ≥ 140: drag the `.xpi` onto a Firefox window, or `about:addons` → ⚙ → **Install Add-on From File…**.

**This command does not update the public listing on addons.mozilla.org.** It also uses up the version number: a version signed as `unlisted` can't be submitted again as `listed`. To publish an update for everyone, use the next section.

### Signed and listed on AMO

This is the command that updates the [public listing](https://addons.mozilla.org/firefox/addon/quill-ai-sidebar/).

1. Bump `version` in `manifest.json` to a number never sent to AMO, on either channel.
2. Update the release notes in [STORE_LISTING.md](STORE_LISTING.md), then copy them, with the notes to reviewer, into `web-ext-artifacts/amo-metadata.json` (git-ignored):
   ```json
   {
     "version": {
       "release_notes": { "en-US": "…" },
       "approval_notes": "…"
     }
   }
   ```
3. Set `WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET` as above, then run:
   ```powershell
   npx web-ext sign --source-dir . --channel listed --amo-metadata web-ext-artifacts/amo-metadata.json --approval-timeout 0 --ignore-files "*.md" ".gitignore" "screenshots" "screenshots/**"
   ```
4. `--approval-timeout 0` submits without waiting for the review, so no `.xpi` is downloaded. Follow the review in the [Developer Hub](https://addons.mozilla.org/developers/addon/quill-ai-sidebar/versions); the listing changes once Mozilla approves the version.

### Listing texts

Listing texts, reviewer notes and permission justifications: [STORE_LISTING.md](STORE_LISTING.md). Privacy policy: [PRIVACY.md](PRIVACY.md).

### Data collection

`manifest.json` declares `data_collection_permissions` (required by addons.mozilla.org): `websiteContent` and `browsingActivity`, because the text and URL of a page (or of the tabs ticked in **Pages**), a screenshot or page images are sent to the AI provider you configured when you ask for it. Firefox shows this at install time. Privacy policy: [PRIVACY.md](PRIVACY.md).

## License

GPL-3.0, Supersonique Studio SARL.
