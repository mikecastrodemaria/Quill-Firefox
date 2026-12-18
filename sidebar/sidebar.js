// Quill Firefox - sidebar: chat + current page context.

import '../core/compat.js';
import { fetchResponse } from '../core/API.js';
import { PROVIDERS, loadProviderState, getActiveProviderConfig, setActiveProvider } from '../core/providers.js';
import { getLanguage, t, applyI18n, formatError, PAGE_RULES } from '../core/i18n.js';
import { getActiveTab, isRestricted, readPage, requestPageAccess, formatPage } from '../core/page.js';
import { renderMarkdown } from '../core/markdown.js';
import { newId, loadPrompts, usablePrompts, needsSelection, fillTemplate, isHistoryOn, titleOf,
    loadThread, saveThread, deleteThread, searchThreads, toMarkdown } from '../core/store.js';

const DEFAULT_PAGE_CHARS = 20000;
const $ = (id) => document.getElementById(id);

const els = {
    provider: $("provider"),
    messages: $("messages"),
    input: $("input"),
    send: $("send"),
    include: $("include-page"),
    pageIcon: $("page-icon"),
    pageTitle: $("page-title"),
    pageUrl: $("page-url"),
    notice: $("page-notice"),
    noticeText: $("page-notice-text"),
    grant: $("grant-access"),
    customActions: $("custom-actions"),
    slashMenu: $("slash-menu"),
    history: $("history"),
    historyList: $("history-list"),
    historySearch: $("history-search")
};

let lang = "en";
let windowId = null;
let currentTab = null;
let busy = false;
let retry = null;          // re-runs a send that failed for lack of page access
let lastPendingTs = 0;
// messages: API turns { role, content, display?, tag? } (system prompt is added at send time).
// pageSent: URL of the last page whose content was attached, so a page is sent only once.
// id/created identify the conversation in the local history.
const freshConv = () => ({ id: newId(), created: Date.now(), messages: [], pageSent: "" });
let conv = freshConv();
let prompts = [];          // usable custom prompts
let slashItems = [];       // commands currently listed in the / menu
let slashIndex = 0;

// ---------- Rendering ----------

// renderMarkdown() escapes everything it is given; parse its output instead of
// assigning innerHTML so nothing is ever executed.
const setMarkdown = (el, text) => {
    const doc = new DOMParser().parseFromString(renderMarkdown(text), "text/html");
    el.replaceChildren(...doc.body.childNodes);
};

const scrollDown = () => { els.messages.scrollTop = els.messages.scrollHeight; };

const copyText = async (text, button) => {
    try {
        await navigator.clipboard.writeText(text);
    } catch {
        const area = document.createElement("textarea");
        area.value = text;
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
    }
    button.textContent = t(lang, "copied");
    setTimeout(() => { button.textContent = t(lang, "copy"); }, 1200);
};

const addBubble = (m) => {
    const div = document.createElement("div");
    div.className = `msg ${m.role}`;
    if (m.role === "assistant") {
        setMarkdown(div, m.content);
        const copy = document.createElement("button");
        copy.className = "copy-btn";
        copy.textContent = t(lang, "copy");
        copy.addEventListener("click", () => copyText(m.content, copy));
        div.appendChild(copy);
    } else if (m.role === "info") {
        setMarkdown(div, m.content);
    } else {
        div.textContent = m.display ?? m.content;
        if (m.tag) {
            const tag = document.createElement("span");
            tag.className = "tag";
            tag.textContent = m.tag;
            div.appendChild(tag);
        }
    }
    els.messages.appendChild(div);
    scrollDown();
    return div;
};

const renderAll = () => {
    els.messages.textContent = "";
    if (!conv.messages.length) addBubble({ role: "info", content: t(lang, "welcome") });
    conv.messages.forEach(addBubble);
};

const clearTransient = () => els.messages.querySelectorAll(".msg.error, .msg.info").forEach(el => el.remove());

// The session copy survives a panel reload; the history copy survives a browser restart.
const saveConv = async () => {
    await browser.storage.session.set({ conversation: conv });
    if (conv.messages.length && await isHistoryOn()) {
        await saveThread(conv).catch(error => console.warn("Quill: history not saved", error));
    }
};

// Built-in actions all read the page; a custom prompt only does when it asks to.
const refreshActions = () => {
    const restricted = isRestricted(currentTab?.url);
    document.querySelectorAll("[data-action]").forEach(b => { b.disabled = busy || restricted; });
    els.customActions.querySelectorAll("[data-prompt]").forEach((b) => {
        const p = prompts.find(x => x.id === b.dataset.prompt);
        b.disabled = busy || (restricted && !!p && (p.usePage || needsSelection(p.prompt)));
    });
};

const setBusy = (value) => {
    busy = value;
    els.send.disabled = value;
    refreshActions();
};

// ---------- Providers ----------

const refreshProviders = async () => {
    const { providers, enabled, active } = await loadProviderState();
    const ids = enabled.length ? enabled : [active];
    els.provider.textContent = "";
    for (const id of ids) {
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = [PROVIDERS[id].short, providers[id].model].filter(Boolean).join(" · ");
        opt.selected = id === active;
        els.provider.appendChild(opt);
    }
    els.provider.title = els.provider.selectedOptions[0]?.textContent || "";
};

// ---------- Page context ----------

const showNotice = (text, withGrant = false) => {
    els.noticeText.textContent = text;
    els.grant.hidden = !withGrant;
    els.notice.hidden = false;
};

const updatePage = async () => {
    currentTab = await getActiveTab();
    const url = currentTab?.url || "";
    const restricted = isRestricted(url);

    els.pageTitle.textContent = currentTab?.title || t(lang, "pageNone");
    els.pageUrl.textContent = url.replace(/^https?:\/\//, "");
    els.pageUrl.title = url;
    const icon = currentTab?.favIconUrl;
    els.pageIcon.hidden = !(icon && /^(https?|data):/.test(icon));
    if (!els.pageIcon.hidden) els.pageIcon.src = icon;

    els.include.disabled = restricted;
    els.include.closest("label").title = restricted ? t(lang, "pageRestricted") : t(lang, "includePageTitle");
    refreshActions();
    if (restricted && url) showNotice(t(lang, "pageRestricted"));
    else els.notice.hidden = true;
};

const pageErrorNotice = (error) => {
    if (error.kind === "permission") showNotice(t(lang, "pageNeedsAccess"), true);
    else showNotice(t(lang, "pageRestricted"));
};

const maxPageChars = async () => {
    const { maxPageChars } = await browser.storage.local.get(["maxPageChars"]);
    return parseInt(maxPageChars, 10) || DEFAULT_PAGE_CHARS;
};

// ---------- Sending ----------

const systemPrompt = () => `${t(lang, "system")}\n\n${PAGE_RULES[lang] || PAGE_RULES.en}`;

/**
 * text:        what is sent to the model (after the page block, if any)
 * attachPage:  join the current page's content (once per page)
 * display/tag: what the user bubble shows
 * fromInput:   restore the text into the input box on failure
 * restore:     what to put back instead (a /command as it was typed)
 */
const send = async (text, { attachPage = els.include.checked, display, tag = "", fromInput = false, restore } = {}) => {
    text = text.trim();
    if (!text || busy) return;
    clearTransient();
    retry = null;
    const typed = restore ?? (fromInput ? text : null);
    const putBack = () => { if (typed !== null) { els.input.value = typed; autosize(); } };

    let content = text;
    const previousPage = conv.pageSent;
    if (attachPage) {
        currentTab = await getActiveTab();
        const url = currentTab?.url || "";
        if (conv.pageSent !== url) {
            try {
                const page = await readPage(currentTab, await maxPageChars());
                content = `${formatPage(page)}\n\n${text}`;
                conv.pageSent = url;
                tag = tag || `📄 ${page.title || url}`;
            } catch (error) {
                pageErrorNotice(error);
                if (error.kind === "permission") retry = () => send(text, { attachPage, display, tag, fromInput, restore });
                putBack();
                return;
            }
        } else {
            content = `[Page: ${url}]\n${text}`;
        }
    }

    const userMsg = { role: "user", content, display: display ?? text, tag };
    conv.messages.push(userMsg);
    const userBubble = addBubble(userMsg);
    if (typed !== null) { els.input.value = ""; autosize(); }
    setBusy(true);

    const pending = document.createElement("div");
    pending.className = "msg assistant";
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    pending.appendChild(spinner);
    els.messages.appendChild(pending);
    scrollDown();

    let config = {};
    try {
        config = await getActiveProviderConfig();
        const reply = await fetchResponse(config, [{ role: "system", content: systemPrompt() }, ...conv.messages]);
        const assistantMsg = { role: "assistant", content: reply };
        conv.messages.push(assistantMsg);
        pending.remove();
        addBubble(assistantMsg);
        await saveConv();
    } catch (error) {
        console.error("Quill:", error);
        error.hasKey = !!config.apiKey;
        // Roll the failed turn back so it can simply be sent again.
        conv.messages.pop();
        conv.pageSent = previousPage;
        userBubble.remove();
        pending.remove();
        putBack();
        addBubble({ role: "error", content: formatError(lang, error, config.label) });
    } finally {
        setBusy(false);
        els.input.focus();
    }
};

const sendSelection = (selection, promptKey, labelKey) => {
    const excerpt = selection.length > 140 ? `${selection.slice(0, 140)}…` : selection;
    return send(t(lang, promptKey, { text: selection }), {
        display: `${t(lang, labelKey)}\n« ${excerpt} »`,
        attachPage: false
    });
};

const PAGE_ACTIONS = {
    summarize: ["pSummarize", "actSummarize"],
    keypoints: ["pKeyPoints", "actKeyPoints"],
    translate: ["pTranslate", "actTranslate"]
};

const runAction = async (action) => {
    if (PAGE_ACTIONS[action]) {
        const [promptKey, labelKey] = PAGE_ACTIONS[action];
        return send(t(lang, promptKey), { attachPage: true, display: t(lang, labelKey) });
    }
    if (action === "explain") {
        clearTransient();
        let page;
        try {
            page = await readPage(await getActiveTab(), await maxPageChars());
        } catch (error) {
            pageErrorNotice(error);
            if (error.kind === "permission") retry = () => runAction(action);
            return;
        }
        if (!page.selection) return addBubble({ role: "info", content: t(lang, "noSelection") });
        return sendSelection(page.selection, "pExplain", "actExplain");
    }
};

// ---------- Custom prompts and / commands ----------

const runPrompt = async (p, input = "", restore) => {
    clearTransient();
    let selection = "";
    if (needsSelection(p.prompt)) {
        let page;
        try {
            page = await readPage(await getActiveTab(), await maxPageChars());
        } catch (error) {
            pageErrorNotice(error);
            if (error.kind === "permission") retry = () => runPrompt(p, input, restore);
            return;
        }
        if (!page.selection) return addBubble({ role: "info", content: t(lang, "noSelection") });
        selection = page.selection;
    }
    const label = p.label || `/${p.trigger}`;
    const shown = [input, selection].filter(Boolean).join("\n");
    const excerpt = shown.length > 140 ? `${shown.slice(0, 140)}…` : shown;
    return send(fillTemplate(p.prompt, { input, selection }), {
        attachPage: !!p.usePage,
        display: excerpt ? `${label}\n${excerpt}` : label,
        restore
    });
};

const commands = () => [
    ...Object.keys(PAGE_ACTIONS).map(id => ({ trigger: id, label: t(lang, PAGE_ACTIONS[id][1]), action: id })),
    { trigger: "explain", label: t(lang, "actExplain"), action: "explain" },
    ...prompts.map(p => ({ trigger: p.trigger, label: p.label || p.trigger, prompt: p }))
];

const runCommand = (cmd, input = "", restore) => {
    if (cmd.action) { els.input.value = ""; autosize(); return runAction(cmd.action); }
    if (restore === undefined) { els.input.value = ""; autosize(); }
    return runPrompt(cmd.prompt, input, restore);
};

// "/trigger rest of the message" typed in the input box.
const parseCommand = (text) => {
    const match = /^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/i.exec(text.trim());
    if (!match) return null;
    const cmd = commands().find(c => c.trigger === match[1].toLowerCase());
    return cmd ? { cmd, input: (match[2] || "").trim() } : null;
};

const submit = () => {
    if (busy) return;
    const text = els.input.value;
    const parsed = parseCommand(text);
    hideSlash();
    if (parsed) return runCommand(parsed.cmd, parsed.input, text.trim());
    return send(text, { fromInput: true });
};

const hideSlash = () => { els.slashMenu.hidden = true; slashItems = []; };

const renderSlash = () => {
    els.slashMenu.textContent = "";
    slashItems.forEach((cmd, i) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "slash-item";
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", String(i === slashIndex));
        const name = document.createElement("span");
        name.className = "slash-name";
        name.textContent = `/${cmd.trigger}`;
        const label = document.createElement("span");
        label.className = "muted small";
        label.textContent = cmd.label;
        item.append(name, label);
        // mousedown keeps the focus in the textarea
        item.addEventListener("mousedown", (e) => { e.preventDefault(); hideSlash(); runCommand(cmd); });
        els.slashMenu.appendChild(item);
    });
    els.slashMenu.hidden = !slashItems.length;
    els.slashMenu.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
};

// The menu is only shown while the command name itself is being typed.
const updateSlash = () => {
    const match = /^\/([a-z0-9-]*)$/i.exec(els.input.value);
    if (!match) return hideSlash();
    const prefix = match[1].toLowerCase();
    slashItems = commands().filter(c => c.trigger.startsWith(prefix));
    slashIndex = 0;
    renderSlash();
};

// Returns true when the key was used by the menu.
const slashKey = (e) => {
    if (els.slashMenu.hidden || !slashItems.length) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const step = e.key === "ArrowDown" ? 1 : -1;
        slashIndex = (slashIndex + step + slashItems.length) % slashItems.length;
        renderSlash();
    } else if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        const cmd = slashItems[slashIndex];
        hideSlash();
        runCommand(cmd);
    } else if (e.key === "Tab") {
        els.input.value = `/${slashItems[slashIndex].trigger} `;
        hideSlash();
    } else if (e.key === "Escape") {
        hideSlash();
    } else {
        return false;
    }
    e.preventDefault();
    return true;
};

const refreshPrompts = async () => {
    prompts = usablePrompts(await loadPrompts());
    els.customActions.textContent = "";
    for (const p of prompts) {
        const chip = document.createElement("button");
        chip.className = "chip-btn";
        chip.dataset.prompt = p.id;
        chip.textContent = p.label || `/${p.trigger}`;
        chip.title = `/${p.trigger}`;
        chip.addEventListener("click", () => runPrompt(p));
        els.customActions.appendChild(chip);
    }
    refreshActions();
};

// ---------- History ----------

const formatDate = (ts) => {
    try { return new Date(ts).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" }); }
    catch { return new Date(ts).toLocaleString(); }
};

const closeHistory = () => { els.history.hidden = true; els.input.focus(); };

const openThread = async (id) => {
    if (busy) return;
    const thread = await loadThread(id);
    if (!thread) return renderHistory();
    conv = { id: thread.id, created: thread.created, messages: thread.messages, pageSent: thread.pageSent || "" };
    await browser.storage.session.set({ conversation: conv });
    renderAll();
    closeHistory();
};

const renderHistory = async () => {
    const entries = await searchThreads(els.historySearch.value);
    els.historyList.textContent = "";
    if (!entries.length) {
        const empty = document.createElement("p");
        empty.className = "muted small history-empty";
        const on = await isHistoryOn();
        empty.textContent = t(lang, on ? "historyEmpty" : "historyOff");
        els.historyList.appendChild(empty);
        if (!on) {
            const enable = document.createElement("button");
            enable.className = "btn history-enable";
            enable.textContent = t(lang, "historyEnable");
            enable.addEventListener("click", async () => {
                await browser.storage.local.set({ keepHistory: true });
                await saveConv();
                renderHistory();
            });
            els.historyList.appendChild(enable);
        }
        return;
    }
    for (const entry of entries) {
        const row = document.createElement("div");
        row.className = "history-row";
        if (entry.id === conv.id) row.classList.add("current");

        const open = document.createElement("button");
        open.className = "history-open";
        const title = document.createElement("span");
        title.className = "history-title";
        title.textContent = entry.title || t(lang, "historyUntitled");
        const meta = document.createElement("span");
        meta.className = "muted small";
        meta.textContent = `${formatDate(entry.updated)} · ${entry.count}`;
        open.append(title, meta);
        open.addEventListener("click", () => openThread(entry.id));

        const del = document.createElement("button");
        del.className = "icon-btn";
        del.title = t(lang, "historyDelete");
        del.setAttribute("aria-label", t(lang, "historyDelete"));
        del.textContent = "×";
        del.addEventListener("click", async () => {
            await deleteThread(entry.id);
            if (entry.id === conv.id && !busy) {
                conv = freshConv();
                await browser.storage.session.set({ conversation: conv });
                renderAll();
            }
            renderHistory();
        });

        row.append(open, del);
        els.historyList.appendChild(row);
    }
};

const exportConversation = () => {
    if (!conv.messages.length) return addBubble({ role: "info", content: t(lang, "exportEmpty") });
    const markdown = toMarkdown(conv, { you: t(lang, "exportYou"), assistant: "Quill" });
    const slug = titleOf(conv).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    link.download = `quill-${slug || "conversation"}-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};

// Requests from the context menu (see background.js).
const handlePending = async (req) => {
    if (!req || req.ts === lastPendingTs || Date.now() - req.ts > 60000) return;
    lastPendingTs = req.ts;
    await browser.storage.session.remove("pendingRequest");
    await updatePage();
    if (req.action === "summarize") return runAction("summarize");
    if (req.action === "explain" && req.text) return sendSelection(req.text, "pExplain", "actExplain");
    if (req.action === "translate" && req.text) return sendSelection(req.text, "pTranslateSel", "actTranslate");
};

// ---------- Wiring ----------

const autosize = () => {
    els.input.style.height = "auto";
    els.input.style.height = `${Math.min(els.input.scrollHeight + 2, 160)}px`;
};

const init = async () => {
    lang = await getLanguage();
    applyI18n(lang);
    windowId = (await browser.windows.getCurrent()).id;

    const [{ conversation, pendingRequest }, { includePage }] = await Promise.all([
        browser.storage.session.get(["conversation", "pendingRequest"]),
        browser.storage.local.get(["includePage"])
    ]);
    if (conversation?.messages) conv = { ...freshConv(), ...conversation };
    els.include.checked = !!includePage;

    renderAll();
    await Promise.all([refreshProviders(), updatePage()]);
    await refreshPrompts();

    els.send.addEventListener("click", submit);
    els.input.addEventListener("keydown", (e) => {
        if (slashKey(e)) return;
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            submit();
        }
    });
    els.input.addEventListener("input", () => { autosize(); updateSlash(); });
    els.input.addEventListener("blur", hideSlash);

    els.include.addEventListener("change", () => browser.storage.local.set({ includePage: els.include.checked }));
    document.querySelectorAll("[data-action]").forEach(b => b.addEventListener("click", () => runAction(b.dataset.action)));
    els.provider.addEventListener("change", () => setActiveProvider(els.provider.value));

    // permissions.request() must be called directly in the click handler.
    els.grant.addEventListener("click", () => {
        requestPageAccess().then((granted) => {
            if (!granted) return;
            els.notice.hidden = true;
            const again = retry;
            retry = null;
            again?.();
        });
    });

    $("new-chat").addEventListener("click", () => {
        if (busy) return;
        conv = freshConv();
        saveConv();
        renderAll();
        els.input.focus();
    });
    $("add-prompt").addEventListener("click", () => {
        browser.tabs.create({ url: browser.runtime.getURL("options/options.html#prompts") });
    });
    $("export-chat").addEventListener("click", exportConversation);
    $("open-history").addEventListener("click", () => {
        els.historySearch.value = "";
        els.history.hidden = false;
        renderHistory();
        els.historySearch.focus();
    });
    $("history-close").addEventListener("click", closeHistory);
    els.history.addEventListener("keydown", (e) => { if (e.key === "Escape") closeHistory(); });
    let searchTimer;
    els.historySearch.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderHistory, 150);
    });
    $("open-settings").addEventListener("click", () => browser.runtime.openOptionsPage());

    // Follow the active tab of this window.
    browser.tabs.onActivated.addListener((info) => { if (info.windowId === windowId) updatePage(); });
    browser.tabs.onUpdated.addListener((tabId, change, tab) => {
        if (tab.active && tab.windowId === windowId && (change.url || change.title || change.favIconUrl || change.status === "complete")) {
            updatePage();
        }
    });
    browser.windows.onFocusChanged.addListener((id) => { if (id === windowId) updatePage(); });

    browser.storage.onChanged.addListener((changes, area) => {
        if (area === "session" && changes.pendingRequest?.newValue) handlePending(changes.pendingRequest.newValue);
        if (area === "local") {
            if (changes.language) location.reload();
            else if (changes.providers || changes.activeProvider) refreshProviders();
            if (changes.customPrompts) refreshPrompts();
            if (changes.historyIndex && !els.history.hidden) renderHistory();
        }
    });

    await handlePending(pendingRequest);
    els.input.focus();
};

document.addEventListener("DOMContentLoaded", init);
