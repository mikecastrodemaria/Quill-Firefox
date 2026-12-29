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
Ask questions about the page you are reading, from the Firefox sidebar: summarize, pull out the key points, translate, explain a selection or attach a screenshot. You choose the AI provider and use your own key. No Quill account, no Quill server.
```

**Description** — typed by hand in the dashboard: it does not come from the package

```
Quill lets you ask questions about the page you are reading, from the Firefox sidebar. Summarize an article, pull out the key points or ask a follow-up question without switching tabs.

WORK WITH THE PAGE
• Turn on "Page" to include the current page in your question. Menus, footers and cookie banners are left out, and you see the estimated size before sending.
• "Pages" lets you tick several open tabs and ask one question about all of them. One click selects the whole tab group, and "Summarize" then compares the pages.
• One-click actions: summarize, key points, translate, explain the selection.
• Right-click selected text to explain or translate it.
• Attach a screenshot of the page, or of one area, when your model can read images.
• "Images" sends the main pictures of the page to your model for a description. Right-click any picture to describe just that one.

MAKE IT YOURS
• Write your own prompts: each one becomes a button and a /command in the message box. A prompt can also receive the page images and appear in the right-click menu.
• Optional history, off by default: reopen, search and delete past conversations.
• Export any conversation to Markdown.
• Keep several models at hand: tick them in the options and switch from the menu at the top.
• Agent mode, off by default: let the model read your tabs by itself and click, type or open pages for you. Every action is shown first and waits for your approval; password and payment fields are never filled.

YOU CHOOSE THE AI PROVIDER
• Quill works with your own API key, or with a model running on your computer. The options page lists the supported services and accepts a custom endpoint.
• There is no Quill account and no Quill server. When you include a page, a selection, a screenshot or page images in a request, Quill sends that content to the provider you configured, and nowhere else.
• API keys, prompts and history stay in your browser. Screenshots and page images are never written to the history.

Interface in English and French.
```

**Description (French)** — select "French – fr" in the language menu, then paste:

```
Quill vous permet de poser des questions sur la page que vous lisez, depuis la barre latérale de Firefox. Résumez un article, extrayez les points clés ou posez une question de suivi sans changer d'onglet.

TRAVAILLEZ AVEC LA PAGE
• Activez « Page » pour joindre la page courante à votre question. Menus, pieds de page et bandeaux cookies sont écartés, et vous voyez la taille estimée avant l'envoi.
• « Pages » permet de cocher plusieurs onglets ouverts et de poser une seule question sur l'ensemble. Un clic sélectionne tout le groupe d'onglets, et « Résumer » compare alors les pages.
• Actions en un clic : résumer, points clés, traduire, expliquer la sélection.
• Clic droit sur un texte sélectionné pour l'expliquer ou le traduire.
• Joignez une capture de la page, ou d'une seule zone, si votre modèle sait lire les images.
• « Images » envoie les principales images de la page à votre modèle pour les décrire. Clic droit sur une image pour ne décrire que celle-là.

ADAPTEZ-LE À VOTRE USAGE
• Écrivez vos propres prompts : chacun devient un bouton et une /commande dans la zone de saisie. Un prompt peut aussi recevoir les images de la page et apparaître dans le menu du clic droit.
• Historique optionnel, désactivé par défaut : rouvrez, recherchez et supprimez vos conversations.
• Exportez n'importe quelle conversation en Markdown.
• Gardez plusieurs modèles sous la main : cochez-les dans les options et basculez depuis le menu du haut.
• Mode agent, désactivé par défaut : laissez le modèle lire vos onglets par lui-même et cliquer, saisir ou ouvrir des pages à votre place. Chaque action vous est montrée avant et attend votre accord ; les champs de mot de passe et de paiement ne sont jamais remplis.

VOUS CHOISISSEZ LE FOURNISSEUR D'IA
• Quill fonctionne avec votre propre clé API, ou avec un modèle qui tourne sur votre ordinateur. La page d'options liste les services pris en charge et accepte un endpoint personnalisé.
• Il n'y a ni compte Quill ni serveur Quill. Quand vous joignez une page, une sélection, une capture ou des images de la page à une requête, Quill envoie ce contenu au fournisseur que vous avez configuré, et nulle part ailleurs.
• Clés API, prompts et historique restent dans votre navigateur. Les captures d'écran et les images de page ne sont jamais écrites dans l'historique.

Interface en français et en anglais.
```

**Screenshot captions** (one per image, in upload order)

```
1. Summarise any page in one click, with a token estimate before you send.
2. Tick several open tabs, or a whole tab group, to ask one question about all of them.
3. Summarise then compares the pages you ticked: what they share and where they differ.
4. Capture part of the page and ask a vision model about it.
5. Type / to run built-in actions or your own custom prompts.
6. Optional conversation history, searchable and stored on your device only.
7. Connect any OpenAI-compatible provider and write your own prompts.
```

**Screenshot captions (French)** (switch the listing language to "Français" before pasting, otherwise the English ones are overwritten)

```
1. Résumez n'importe quelle page en un clic, avec une estimation des tokens avant l'envoi.
2. Cochez plusieurs onglets ouverts, ou tout un groupe d'onglets, pour poser une seule question sur l'ensemble.
3. Résumer compare alors les pages cochées : ce qu'elles ont en commun et ce qui les distingue.
4. Capturez une partie de la page et interrogez un modèle de vision à son sujet.
5. Tapez / pour lancer les actions intégrées ou vos propres prompts.
6. Historique des conversations en option, consultable par recherche et stocké uniquement sur votre appareil.
7. Connectez n'importe quel fournisseur compatible OpenAI et écrivez vos propres prompts.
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

**Release notes (0.4.3)** (AMO never accepts the same version number twice, even for a deleted version)

```
0.4.3: when Ollama blocks browser extensions or asks you to sign in, Quill now says so and shows what to do, step by step, with the command to copy. "Test connection" detects the block too. Your own prompts can now be exported to a file and imported again, in Chrome or Firefox. So can your settings, with your API keys only if you ask for them.
```

French:

```
0.4.3 : quand Ollama bloque les extensions ou demande une connexion, Quill le dit et montre quoi faire, étape par étape, avec la commande à copier. « Tester la connexion » détecte aussi ce blocage. Vos prompts personnalisés peuvent être exportés dans un fichier puis importés, dans Chrome ou Firefox. Vos réglages aussi, avec vos clés API uniquement si vous le demandez.
```

Earlier versions, one line each:

- 0.4.2: agent mode, off by default: the model reads your tabs, clicks, types and opens pages, each action waiting for your approval.
- 0.3.4: several models per provider in the menu at the top, to switch model in one click.
- 0.3.3: same code as 0.3.2, new number for the listed AMO release.
- 0.3.2: "Pages" button to ask one question about several open tabs at once (up to 10, each read only when you tick it), with one click to select the tab group of the current page.
- 0.2.4: your own prompts can receive the page images and appear in the right-click menu.
- 0.2.3: "Images" button and right-click entry to describe the pictures of a page.
- 0.2.x: custom OpenAI-compatible endpoint, your own prompts as buttons and /commands, optional local history with search and Markdown export, page screenshots for vision models, cleaner page text with a token estimate.

Previous (0.1.1): first public version (0.1.0 was only an upload test), AI chat in the sidebar with 4 providers, current-page context, quick actions and context menu.

**Notes to reviewer**

```
No account is needed to test. In the add-on options, enable "OVHcloud AI Endpoints" (works without an API key, anonymous rate-limited tier), set it as the active provider, then open the sidebar from the toolbar button. Open any article and click "Summarize".

Optional checks: the camera button next to the message box attaches a screenshot of the visible page (needs a vision-capable model to be answered). The "Images" button sends the main pictures of the page to the model. The "Pages" button lists the tabs of the window: tick two or three, close the list and click "Summarize" to get a comparison. Typing "/" in the message box lists the commands. The clock button opens the history, which is off until the user turns it on. Agent mode is off by default: in the options, tick "Show the Agent switch", then turn "Agent" on above the message box. Ask "add this product to the cart" on a shop page: the model lists the page elements, then a question in the sidebar names the button, which is outlined in the page, and nothing is clicked until "Allow" is chosen. It needs a model that supports tool calls.

Source: https://github.com/mikecastrodemaria/Quill-Firefox (no minification, no build step). core/API.js and core/providers.js are shared with the Thunderbird add-on Quill.

Data collection: websiteContent and browsingActivity are declared because the page text and URL, or a screenshot the user attaches, are sent to the AI provider chosen by the user, only when they turn on "Page", run an action or send a screenshot.

Host access: optional <all_urls> is never granted at install. It is requested in full on first page read, when several tabs are ticked in the "Pages" list, or on first screenshot, and for a single host when the user enters the URL of their own OpenAI-compatible endpoint.
```

## 4. Permissions — why each one is needed

Useful if the reviewer asks.

| Permission | Why |
|---|---|
| `storage` | Settings, API keys, custom prompts and conversation history (`storage.local`), current conversation (`storage.session`). History is opt-in and can be deleted in the settings. |
| `tabs` | Show the title, URL and favicon of the active tab in the sidebar and follow tab changes; list the tabs of the current window when the user opens the "Pages" list |
| `activeTab` | Read the current page, or capture its visible area on the screenshot button, after a user action |
| `scripting` | Inject the read-only text-extraction function into the page when the user asks for it; the page is not modified In agent mode, which the user turns on in the options, it also runs the action the user approved in the page (a click, a text entry, a choice in a list) and outlines the element concerned while the user decides; the outline is removed afterwards. |
| `tabGroups` | Names and colours the "Quill" tab group in which agent mode gathers the tabs it opens, so the user sees at a glance where it works. No other group is read or changed. |
| `menus` | Context-menu entries: summarize the page, explain / translate the selection, describe an image, and the custom prompts the user chose to show |
| Host: `api.anthropic.com`, `api.openai.com`, `*.ai.cloud.ovh.net` | Call the AI providers' APIs |
| Host: `localhost`, `127.0.0.1` | Call a local Ollama server |
| Optional host: `<all_urls>` | Requested on first use only, so the page, or the tabs ticked in the "Pages" list, can be read or captured without clicking the toolbar first; requested for a single host when the user enters a custom OpenAI-compatible endpoint; revocable in `about:addons` |
| `data_collection_permissions`: `websiteContent`, `browsingActivity` | Page text and URL, or a screenshot the user attaches, are sent to the provider chosen by the user |

## 5. Images

| Asset | Size | Status |
|---|---|---|
| Add-on icon | 128×128 PNG | ✅ `images/icon-128px.png` (taken from the manifest) |
| Screenshots | 1280×800 recommended (min 600×375), PNG/JPG | ✅ `screenshots/1-summarize.png`, `2-pages.png`, `3-compare.png`, `4-screenshot.png`, `5-commands.png`, `6-history.png`, `7-options.png` (1280×800, 0.3 interface) |

Screenshots can be added after submission from **Edit Product Page → Images**.

## 6. After submission

- The add-on is signed automatically, then may get a manual review (hours to a few days).
- Review messages arrive by email and in **Developer Hub → Manage Status & Versions**.
- For an update: bump `version`, rebuild the zip, **Upload New Version**.
