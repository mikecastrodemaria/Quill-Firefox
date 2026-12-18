# Store listing — addons.mozilla.org (AMO)

Texts and answers for submitting Quill-Firefox to <https://addons.mozilla.org/developers/>. Chrome Web Store version: [Quill-Chrome/STORE_LISTING.md](https://github.com/mikecastrodemaria/Quill-Chrome/blob/main/STORE_LISTING.md).

## 1. Upload

| Field | Value |
|---|---|
| Distribution | **On this site** (listed) |
| File | `web-ext-artifacts/quill-firefox-<version>.zip` (see README → *Package / publish*) |
| Platforms | **Firefox** only — leave *Firefox for Android* unchecked (no sidebar on Android) |
| Source code question (minifier, bundler, transpiler…) | **No** — the code is shipped as written, no build step |

Each upload must have a new `version` in `manifest.json`: AMO never accepts the same version twice.

## 2. Listing

**Name**

```
Quill - AI sidebar
```

**Add-on URL (slug)**

```
quill-ai-sidebar
```

**Summary** (max 250 characters)

```
Chat with Claude, OpenAI, OVHcloud, Ollama or any OpenAI-compatible API in the sidebar, and talk with the page you are reading: summarize, explain, translate, screenshot. Your own key, no middleman.
```

**Description** — typed by hand in the dashboard: it does not come from the package

```
Quill brings an AI assistant to the Firefox sidebar, next to the page you are reading. You bring your own API key, and nothing goes through a Quill server.

CHAT WITH THE PROVIDER YOU CHOOSE
• Anthropic (Claude), OpenAI, OVHcloud AI Endpoints (EU hosting, free anonymous tier) or Ollama (100% local).
• Any OpenAI-compatible endpoint: OpenRouter, Mistral, Groq, DeepSeek, LM Studio, vLLM... Enter its URL and Quill asks for access to that host only.

TALK WITH THE PAGE
• Turn on "Page" to ask questions about the current page. Menus, footers, sidebars and cookie banners are left out, and you see the estimated size in tokens before sending.
• One-click actions: Summarize, Key points, Translate, Explain selection.
• Right-click menu: summarize the page, explain or translate the selected text.
• Screenshot button: attach what you see, or just one area of it, for vision-capable models.

MAKE IT YOURS
• Write your own prompts: each one becomes a button and a /command in the message box.
• Optional history, off by default: reopen, search and delete past conversations.
• Export any conversation to Markdown.

PRIVATE BY DESIGN
• Requests go directly from your browser to the provider you chose: no Quill server, no account, no tracking.
• API keys, prompts and history stay in your browser. Screenshots are never written to the history.
• Pages are read or captured only when you ask.

Interface in English and French. Sister project of Quill for Thunderbird and Quill for Chrome.
```

**Description (French)** — select "French – fr" in the language menu, then paste:

```
Quill installe un assistant IA dans la barre latérale de Firefox, à côté de la page que vous lisez. Vous utilisez votre propre clé API, et rien ne passe par un serveur Quill.

DISCUTEZ AVEC LE FOURNISSEUR DE VOTRE CHOIX
• Anthropic (Claude), OpenAI, OVHcloud AI Endpoints (hébergement en Europe, offre anonyme gratuite) ou Ollama (100 % local).
• Tout endpoint compatible OpenAI : OpenRouter, Mistral, Groq, DeepSeek, LM Studio, vLLM... Saisissez son URL, Quill demande l'accès à cet hôte uniquement.

INTERROGEZ LA PAGE
• Activez « Page » pour poser des questions sur la page courante. Menus, pieds de page, barres latérales et bandeaux cookies sont écartés, et vous voyez la taille estimée en tokens avant l'envoi.
• Actions en un clic : Résumer, Points clés, Traduire, Expliquer la sélection.
• Menu du clic droit : résumer la page, expliquer ou traduire le texte sélectionné.
• Bouton capture d'écran : joignez ce que vous voyez, ou une seule zone, pour les modèles capables de lire les images.

ADAPTEZ-LE À VOTRE USAGE
• Écrivez vos propres prompts : chacun devient un bouton et une /commande dans la zone de saisie.
• Historique optionnel, désactivé par défaut : rouvrez, recherchez et supprimez vos conversations.
• Exportez n'importe quelle conversation en Markdown.

CONFIDENTIEL PAR CONCEPTION
• Les requêtes partent directement de votre navigateur vers le fournisseur choisi : pas de serveur Quill, pas de compte, pas de pistage.
• Clés API, prompts et historique restent dans votre navigateur. Les captures d'écran ne sont jamais écrites dans l'historique.
• Les pages ne sont lues ou capturées que lorsque vous le demandez.

Interface en français et en anglais. Projet frère de Quill pour Thunderbird et de Quill pour Chrome.
```

| Field | Value |
|---|---|
| Categories (up to 3) | **Language Support** and **Social & Communication** |
| Support website | `https://github.com/mikecastrodemaria/Quill-Firefox` |
| Support email | optional — leave empty or use a project address |
| License | **GNU General Public License v3.0 only** |
| Experimental | Leave unchecked |
| Requires payment, non-free services… | Leave unchecked: OVHcloud anonymous tier and Ollama are free (Anthropic, OpenAI and custom endpoint keys are optional) |
| Tags | `ai`, `chatgpt`, `claude`, `sidebar`, `summarize`, `translate` |

**Privacy policy** — check **This add-on has a Privacy Policy**, then paste the content of [PRIVACY.md](PRIVACY.md) (AMO takes the text directly), or this short version:

```
Quill does not collect, store or transmit any data to its developers. API keys, settings and your custom prompts are stored locally in your browser. When you send a message, it is sent directly to the AI provider you configured (Anthropic, OpenAI, OVHcloud, your own Ollama server, or a custom OpenAI-compatible endpoint whose URL you entered). When you turn on "Page" or use a quick action, the title, URL and text of the current page (or the selected text) are included in that request. When you click the screenshot button and send, an image of the visible page, or of the area you selected, is included too. Each provider's own privacy policy applies to the data it receives. The conversation is kept only for the current browser session, unless you turn on the history: conversations are then kept in your browser's local storage, never uploaded, and screenshots are never written to it.
```

## 3. Version

**Release notes (0.2.1)** (0.2.0 was already taken on AMO, which never accepts the same version twice)

```
0.2.1: custom OpenAI-compatible endpoint (OpenRouter, Mistral, Groq, LM Studio...), your own prompts as buttons and /commands, optional local history with search and Markdown export, page screenshots for vision models, cleaner page text with a token estimate.
```

Previous (0.1.1): first public version (0.1.0 was only an upload test), AI chat in the sidebar with 4 providers, current-page context, quick actions and context menu.

**Notes to reviewer**

```
No account is needed to test. In the add-on options, enable "OVHcloud AI Endpoints" (works without an API key, anonymous rate-limited tier), set it as the active provider, then open the sidebar from the toolbar button. Open any article and click "Summarize".

Optional checks: the camera button next to the message box attaches a screenshot of the visible page (needs a vision-capable model to be answered). Typing "/" in the message box lists the commands. The clock button opens the history, which is off until the user turns it on.

Source: https://github.com/mikecastrodemaria/Quill-Firefox (no minification, no build step). core/API.js and core/providers.js are shared with the Thunderbird add-on Quill.

Data collection: websiteContent and browsingActivity are declared because the page text and URL, or a screenshot the user attaches, are sent to the AI provider chosen by the user, only when they turn on "Page", run an action or send a screenshot.

Host access: optional <all_urls> is never granted at install. It is requested in full on first page read or screenshot, and for a single host when the user enters the URL of their own OpenAI-compatible endpoint.
```

## 4. Permissions — why each one is needed

Useful if the reviewer asks.

| Permission | Why |
|---|---|
| `storage` | Settings, API keys, custom prompts and conversation history (`storage.local`), current conversation (`storage.session`). History is opt-in and can be deleted in the settings. |
| `tabs` | Show the title, URL and favicon of the active tab in the sidebar and follow tab changes |
| `activeTab` | Read the current page, or capture its visible area on the screenshot button, after a user action |
| `scripting` | Inject the read-only text-extraction function into the page when the user asks for it; the page is not modified |
| `menus` | Context-menu entries: summarize the page, explain / translate the selection |
| Host: `api.anthropic.com`, `api.openai.com`, `*.ai.cloud.ovh.net` | Call the AI providers' APIs |
| Host: `localhost`, `127.0.0.1` | Call a local Ollama server |
| Optional host: `<all_urls>` | Requested on first use only, so the page can be read or captured without clicking the toolbar first; requested for a single host when the user enters a custom OpenAI-compatible endpoint; revocable in `about:addons` |
| `data_collection_permissions`: `websiteContent`, `browsingActivity` | Page text and URL, or a screenshot the user attaches, are sent to the provider chosen by the user |

## 5. Images

| Asset | Size | Status |
|---|---|---|
| Add-on icon | 128×128 PNG | ✅ `images/icon-128px.png` (taken from the manifest) |
| Screenshots | 1280×800 recommended (min 600×375), PNG/JPG | ✅ `screenshots/1-summarize.png`, `2-screenshot.png`, `3-commands.png`, `4-history.png`, `5-options.png` (1280×800, 0.2 interface) |

Screenshots can be added after submission from **Edit Product Page → Images**.

## 6. After submission

- The add-on is signed automatically, then may get a manual review (hours to a few days).
- Review messages arrive by email and in **Developer Hub → Manage Status & Versions**.
- For an update: bump `version`, rebuild the zip, **Upload New Version**.
