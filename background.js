// Quill Firefox - background (event page).
// Stateless on purpose: Firefox can unload it at any time, so requests for the
// sidebar go through browser.storage.session.

const MENUS = [
    { id: "quill-summarize", contexts: ["page"], title: "menuSummarize" },
    { id: "quill-explain", contexts: ["selection"], title: "menuExplain" },
    { id: "quill-translate", contexts: ["selection"], title: "menuTranslate" },
    { id: "quill-image", contexts: ["image"], title: "menuImage" }
];

const PROMPT_PREFIX = "quill-prompt-";

// Custom prompts the user ticked "Show in the right-click menu" for. Where each one
// shows follows what it needs: selected text, a picture, or just the page.
const promptMenus = async () => {
    const { customPrompts } = await browser.storage.local.get(["customPrompts"]);
    return (Array.isArray(customPrompts) ? customPrompts : [])
        .filter(p => p && p.inMenu && p.trigger && String(p.prompt || "").trim())
        .map(p => ({
            id: PROMPT_PREFIX + p.id,
            title: `Quill: ${p.label || `/${p.trigger}`}`,
            contexts: /\{\{\s*selection\s*\}\}/i.test(p.prompt) ? ["selection"] : p.useImages ? ["page", "image"] : ["page"]
        }));
};

// One rebuild at a time: two overlapping ones would create the same ids twice.
let building = Promise.resolve();
const setup = () => {
    building = building.then(async () => {
        await browser.menus.removeAll();
        for (const m of MENUS) {
            browser.menus.create({ id: m.id, contexts: m.contexts, title: browser.i18n.getMessage(m.title) });
        }
        for (const m of await promptMenus()) browser.menus.create(m);
    }).catch(console.error);
    return building;
};

browser.runtime.onInstalled.addListener(setup);
browser.runtime.onStartup.addListener(setup);

browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.customPrompts) setup();
});

// Toolbar button toggles the sidebar (must run synchronously in the user gesture).
browser.action.onClicked.addListener(() => {
    browser.sidebarAction.toggle();
});

browser.menus.onClicked.addListener((info, tab) => {
    browser.sidebarAction.open();
    const id = String(info.menuItemId);
    const isPrompt = id.startsWith(PROMPT_PREFIX);
    browser.storage.session.set({
        pendingRequest: {
            action: isPrompt ? "prompt" : id.replace("quill-", ""),
            promptId: isPrompt ? id.slice(PROMPT_PREFIX.length) : "",
            text: info.selectionText || "",
            src: info.srcUrl || "",
            tabId: tab?.id,
            ts: Date.now()
        }
    });
});
