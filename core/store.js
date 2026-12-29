// Quill - custom prompts and conversation history.
// Everything here lives in the browser's local extension storage and is never sent anywhere.

const MAX_THREADS = 50;
const threadKey = (id) => `thread:${id}`;

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ============ CUSTOM PROMPTS ============
// { id, trigger, label, prompt, usePage, useImages, inMenu }
// Template variables: {{selection}} (text selected in the page) and {{input}}
// (whatever is typed after the /command).

export const RESERVED_TRIGGERS = ["summarize", "keypoints", "translate", "explain", "images"];

export const normalizeTrigger = (value) => String(value || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);

export const loadPrompts = async () => {
    const { customPrompts } = await browser.storage.local.get(["customPrompts"]);
    return Array.isArray(customPrompts) ? customPrompts : [];
};

export const savePrompts = (prompts) => browser.storage.local.set({ customPrompts: prompts });

// Rows still being edited in the settings (no trigger or no text yet) are not offered.
export const usablePrompts = (prompts) => prompts.filter(p => p && p.trigger && String(p.prompt || "").trim());

const SELECTION = /\{\{\s*selection\s*\}\}/gi;
const INPUT = /\{\{\s*input\s*\}\}/gi;

export const needsSelection = (prompt) => new RegExp(SELECTION.source, "i").test(prompt || "");

export const fillTemplate = (prompt, { input = "", selection = "" } = {}) => {
    const hasInput = new RegExp(INPUT.source, "i").test(prompt);
    // Function replacers: the inserted text may contain "$" sequences.
    let text = String(prompt).replace(SELECTION, () => selection).replace(INPUT, () => input);
    if (input && !hasInput) text += `\n\n${input}`;
    return text.trim();
};

// ============ PROMPT FILES ============
// { format: "quill-prompts", version: 1, prompts: [...] }, the same in every Quill,
// so prompts move between browsers. Nothing else of the settings goes in the file.

const PROMPT_FORMAT = "quill-prompts";
const promptFields = (p) => ({
    trigger: normalizeTrigger(p.trigger),
    label: String(p.label ?? "").trim().slice(0, 100),
    prompt: String(p.prompt ?? ""),
    usePage: p.usePage === true,
    useImages: p.useImages === true,
    inMenu: p.inMenu === true
});

export const promptsToJson = (prompts) => JSON.stringify(
    { format: PROMPT_FORMAT, version: 1, prompts: usablePrompts(prompts).map(promptFields) }, null, 2);

// The prompts of a file, reduced to the known fields. Throws when it is not a prompt file.
export const promptsFromJson = (text) => {
    const data = JSON.parse(text);
    if (data?.format !== PROMPT_FORMAT || !Array.isArray(data.prompts)) throw new Error("Not a Quill prompt file");
    return data.prompts.filter(p => p && typeof p === "object").map(promptFields).filter(p => p.prompt.trim());
};

// Same button, same text, same options: importing it again would only duplicate it.
export const samePrompt = (a, b) => {
    const key = (p) => { const { trigger, ...rest } = promptFields(p); return JSON.stringify(rest); };
    return key(a) === key(b);
};

// ============ HISTORY ============
// One storage key per conversation, plus a light index for the list.

// Opt-in: nothing outlives the browser session unless the user asked for it.
export const isHistoryOn = async () => {
    const { keepHistory } = await browser.storage.local.get(["keepHistory"]);
    return keepHistory === true;
};

export const titleOf = (conv) => {
    const first = (conv.messages || []).find(m => m.role === "user");
    const text = String(first ? (first.display ?? first.content) : "").split("\n")[0].trim();
    return text.length > 60 ? `${text.slice(0, 60)}…` : text;
};

export const loadIndex = async () => {
    const { historyIndex } = await browser.storage.local.get(["historyIndex"]);
    return Array.isArray(historyIndex) ? historyIndex : [];
};

export const loadThread = async (id) => {
    const key = threadKey(id);
    const data = await browser.storage.local.get([key]);
    return data[key] || null;
};

// Screenshots are never written to the history: only a marker stays.
export const withoutImages = (messages) => messages.map((m) => {
    if (!m.images?.length) return m;
    const { images, ...rest } = m;
    return { ...rest, imageDropped: true };
});

export const saveThread = async (conv) => {
    if (!conv?.id || !conv.messages?.length) return;
    const thread = {
        id: conv.id,
        title: titleOf(conv),
        created: conv.created || Date.now(),
        updated: Date.now(),
        messages: withoutImages(conv.messages),
        pageSent: conv.pageSent || ""
    };
    let index = (await loadIndex()).filter(e => e.id !== thread.id);
    index.unshift({ id: thread.id, title: thread.title, updated: thread.updated, count: thread.messages.length });
    const dropped = index.slice(MAX_THREADS);
    index = index.slice(0, MAX_THREADS);

    const write = () => browser.storage.local.set({ [threadKey(thread.id)]: thread, historyIndex: index });
    try {
        await write();
    } catch (error) {
        // Storage quota reached: let go of the older half and try once more.
        console.warn("Quill: history is full, dropping the oldest conversations", error);
        dropped.push(...index.splice(Math.max(1, Math.ceil(index.length / 2))));
        await browser.storage.local.remove(dropped.map(e => threadKey(e.id)));
        dropped.length = 0;
        await write();
    }
    if (dropped.length) await browser.storage.local.remove(dropped.map(e => threadKey(e.id)));
};

export const deleteThread = async (id) => {
    const index = (await loadIndex()).filter(e => e.id !== id);
    await browser.storage.local.set({ historyIndex: index });
    await browser.storage.local.remove(threadKey(id));
};

export const clearHistory = async () => {
    const all = await browser.storage.local.get(null);
    const keys = Object.keys(all).filter(k => k.startsWith("thread:"));
    await browser.storage.local.remove([...keys, "historyIndex"]);
};

// Index entries whose title or messages contain the query.
export const searchThreads = async (query) => {
    const q = String(query || "").trim().toLowerCase();
    const index = await loadIndex();
    if (!q) return index;
    const data = await browser.storage.local.get(index.map(e => threadKey(e.id)));
    return index.filter((entry) => {
        if ((entry.title || "").toLowerCase().includes(q)) return true;
        const thread = data[threadKey(entry.id)];
        return !!thread && thread.messages.some(m => String(m.display ?? m.content).toLowerCase().includes(q));
    });
};

// User turns are exported as shown in the panel, without the attached page text.
export const toMarkdown = (conv, { you = "You", assistant = "Quill" } = {}) => {
    const lines = [`# ${titleOf(conv) || assistant}`, "", new Date(conv.created || Date.now()).toISOString().slice(0, 10), ""];
    for (const m of conv.messages || []) {
        if (m.role === "user") {
            lines.push(`## ${you}`, "", String(m.display ?? m.content));
            if (m.tag) lines.push("", `_${m.tag}_`);
            if (m.images?.length || m.imageDropped) lines.push("", "_[screenshot]_");
        } else {
            lines.push(`## ${assistant}`, "");
            if (m.steps?.length) lines.push(`_${m.steps.map(s => s.label || s.name).join(" → ")}_`, "");
            lines.push(String(m.content));
        }
        lines.push("");
    }
    return lines.join("\n");
};
