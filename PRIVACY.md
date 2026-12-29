# Privacy policy: Quill for Firefox

_Last updated: 2026-11-21_

Quill is a browser add-on published by Supersonique Studio SARL. It has no server of its own.

## What Quill does not do

- It does not collect, store or transmit any data to its developers.
- It contains no analytics, telemetry, advertising or tracking.
- It does not sell or share data with anyone.

## Data stored on your device

- **Settings** (enabled providers, API keys, endpoint URLs, models, language, limits) are stored locally with the browser's `storage.local` API. They never leave your device except as described below.
- **The current conversation** is kept in `storage.session` and is deleted when the browser closes.
- **Conversation history** is off by default. If you turn it on, conversations are kept in `storage.local`, on your device only, so you can reopen them after a restart. They hold what the conversation contained, including the text of any page you attached, and are never uploaded. You can delete a conversation from the history list, delete everything in the settings, or turn history off again. At most 50 conversations are kept; the oldest ones are removed first.
- **Custom prompts** you write are stored locally with the settings. "Export" writes them to a file on your device, and "Import" reads one you choose; neither sends anything.
- **Settings file**: "Export settings" writes your options to a file on your device. API keys are left out unless you tick "Include my API keys"; they are then readable by anyone who opens the file.
- **Agent mode** is off by default. The sites where you answered "Always on this site" are stored locally with the settings; the options page lists them and lets you remove each one.

## Data sent to the AI provider you choose

When you send a message, Quill sends it directly from your browser to the provider you configured: Anthropic, OpenAI, OVHcloud AI Endpoints, your own Ollama server, or a custom OpenAI-compatible endpoint whose URL you entered yourself. The request contains:

- your message and the previous messages of the conversation;
- your API key for that provider (as an authentication header);
- **only when you turn on "Page" or use a quick action / context-menu entry**: the title, URL and text of the current page, or the text you selected.
- **only when you tick tabs in the "Pages" list and then send a message**: the title, URL and text of each tab you ticked (up to 10, in the current window). Tabs you did not tick are never read. The list itself shows the titles and addresses of the tabs of the window; it stays on your device.
- **only when you click the screenshot button and then send a message**: an image of the visible part of the current tab, or of the area you selected in it. The browser takes the capture; nothing is injected into the page. Screenshots are never written to the conversation history.
- **only when you click "Images", use the "describe this image" context-menu entry, or run one of your own prompts with "Attach the page images" ticked**: the main images of the current page (up to 4, small icons skipped), or the image you right-clicked, resized to 1024 px. Quill downloads them on your device and sends them with your request. They are never written to the conversation history.
- **only when you turned on agent mode in the options and the Agent switch in the sidebar, then send a message**: the list of the tools Quill offers, and what each tool the model calls returns: the title, URL and text of a tab, the passages around a word it searched, the list of the buttons, links and fields of the page (the content of password and payment fields is never listed), and the result of an action. The model can only reach the current tab, the tabs you ticked in "Pages" and the tabs of the "Quill" tab group; the titles and URLs of your other tabs are never sent.

Pages are never read or captured in the background. While "Page" is on, Quill reads the current page on your device to show its estimated size in tokens; that text leaves your browser only when you send a message. Site access is an optional permission that you grant on first use and can revoke at any time in `about:addons`.

In agent mode, Quill can act on a page for you: click, fill a text field, choose in a list, load an address, open a tab. Each of these is shown to you first and only happens after you allow it, unless you chose "Always on this site" for that site. Quill never fills a password or payment field. While it waits for your answer, the element concerned is outlined in the page; that outline is removed afterwards, and no other change is made to the page by Quill itself.

Each provider's own privacy policy applies to the data it receives:

- Anthropic: <https://www.anthropic.com/legal/privacy>
- OpenAI: <https://openai.com/policies/privacy-policy>
- OVHcloud: <https://www.ovhcloud.com/en/terms-and-conditions/privacy-policy/>
- Ollama runs on your own machine or server.
- Custom endpoint: the policy of the service behind the URL you entered applies. Quill asks Firefox for access to that single host, and you can revoke it at any time.

## Your control

- Remove an API key or disable a provider at any time in the options page.
- Uninstalling the add-on deletes all its stored data.

## Contact

Questions: open an issue at <https://github.com/mikecastrodemaria/Quill-Firefox/issues>.
