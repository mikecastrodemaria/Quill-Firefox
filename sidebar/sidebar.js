// Quill Firefox - sidebar: chat + current page context.

import '../core/compat.js';
import { fetchResponse } from '../core/API.js';
import { AGENT_RULES, agentTools, agentGroupTabs, createSession, runAgent } from '../core/agent.js';
import { PROVIDERS, loadProviderState, getActiveProviderConfig, menuModels, setActiveModel } from '../core/providers.js';
import { getLanguage, t, applyI18n, formatError, PAGE_RULES } from '../core/i18n.js';
import { renderHelp } from '../core/help.js';
import { getActiveTab, isRestricted, readPage, requestPageAccess, formatPage, estimateTokens, formatTokens, hostOf } from '../core/page.js';
import { renderMarkdown } from '../core/markdown.js';
import { newId, loadPrompts, usablePrompts, needsSelection, fillTemplate, isHistoryOn, titleOf,
    loadThread, saveThread, deleteThread, searchThreads, toMarkdown, withoutImages } from '../core/store.js';
import { captureTab, toAttachment, imageUrl } from '../core/capture.js';
import { listPageImages, missingAccess, loadImages } from '../core/images.js';
import { groupOf, groupTabs, MAX_PAGES, tabBlock, listWindowTabs, readTabs } from '../core/tabs.js';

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
    pageSize: $("page-size"),
    notice: $("page-notice"),
    noticeText: $("page-notice-text"),
    grant: $("grant-access"),
    customActions: $("custom-actions"),
    slashMenu: $("slash-menu"),
    history: $("history"),
    historyList: $("history-list"),
    historySearch: $("history-search"),
    capture: $("capture"),
    attachment: $("attachment"),
    attachmentImg: $("attachment-img"),
    cropper: $("cropper"),
    cropStage: $("crop-stage"),
    cropImg: $("crop-img"),
    cropBox: $("crop-box"),
    pagesBtn: $("pages-btn"),
    pages: $("pages"),
    pagesList: $("pages-list"),
    pagesTotal: $("pages-total"),
    pagesAccess: $("pages-access"),
    agentBar: $("agent-bar"),
    agentOn: $("agent-on")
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
let picked = [];           // ids of the tabs chosen in "Pages"; empty = just the current page
let prompts = [];          // usable custom prompts
let slashItems = [];       // commands currently listed in the / menu
let slashIndex = 0;
let pendingImage = null;   // screenshot waiting to go with the next message
let shot = null;           // capture being cropped: { url, crop }
let stopper = null;        // AbortController of the agent run in progress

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

// What the agent did, one line per step. Steps: [{ name, status, detail }].
const stepLabel = (step) => {
    const label = t(lang, `tool_${step.name}`);
    return `${label === `tool_${step.name}` ? step.name : label}${step.detail ? ` · ${step.detail}` : ""}`;
};

const renderSteps = (box, steps, open = true) => {
    box.textContent = "";
    if (!steps.length) return;
    const details = document.createElement("details");
    details.open = open;
    const summary = document.createElement("summary");
    summary.textContent = t(lang, steps.length > 1 ? "agentSteps" : "agentOneStep", { n: steps.length });
    details.appendChild(summary);
    for (const step of steps) {
        const line = document.createElement("div");
        line.className = `step ${step.status}`;
        line.textContent = step.label || stepLabel(step);
        details.appendChild(line);
    }
    box.appendChild(details);
};

const addBubble = (m) => {
    const div = document.createElement("div");
    div.className = `msg ${m.role}`;
    if (m.role === "assistant") {
        setMarkdown(div, m.content);
        if (m.steps?.length) {
            const box = document.createElement("div");
            box.className = "steps";
            renderSteps(box, m.steps, false);
            div.prepend(box);
        }
        const copy = document.createElement("button");
        copy.className = "copy-btn";
        copy.textContent = t(lang, "copy");
        copy.addEventListener("click", () => copyText(m.content, copy));
        div.appendChild(copy);
    } else if (m.role === "info") {
        setMarkdown(div, m.content);
    } else {
        div.textContent = m.display ?? m.content;
        if (m.help) div.appendChild(m.help);
        // Page images show as small thumbnails, a screenshot as one larger picture.
        const pageCount = m.pageImages || 0;
        let thumbs = null;
        (m.images || []).forEach((image, n) => {
            const img = document.createElement("img");
            img.src = imageUrl(image);
            if (n < pageCount) {
                if (!thumbs) {
                    thumbs = document.createElement("div");
                    thumbs.className = "thumbs";
                    div.appendChild(thumbs);
                }
                img.alt = "";
                thumbs.appendChild(img);
            } else {
                img.className = "shot";
                img.alt = t(lang, "captureTitle");
                div.appendChild(img);
            }
        });
        if (m.imageDropped) {
            const note = document.createElement("span");
            note.className = "tag";
            note.textContent = t(lang, "imageDropped");
            div.appendChild(note);
        }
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
    try {
        await browser.storage.session.set({ conversation: conv });
    } catch (error) {
        // Too many screenshots for the session quota: keep the text.
        console.warn("Quill: session copy saved without images", error);
        await browser.storage.session.set({ conversation: { ...conv, messages: withoutImages(conv.messages) } });
    }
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
        b.disabled = busy || (restricted && !!p && (p.usePage || p.useImages || needsSelection(p.prompt)));
    });
};

const setBusy = (value) => {
    busy = value;
    // During an agent run the send button stops it.
    els.send.disabled = value && !stopper;
    els.send.classList.toggle("stop", !!(value && stopper));
    els.send.title = t(lang, value && stopper ? "stop" : "send");
    els.capture.disabled = value;
    els.pagesBtn.disabled = value;
    refreshActions();
};

// ---------- Providers ----------

const refreshProviders = async () => {
    const { providers, enabled, active } = await loadProviderState();
    const ids = enabled.length ? enabled : [active];
    els.provider.textContent = "";
    // One entry per model ticked in the options, so the model is switched from here too.
    for (const id of ids) {
        const models = menuModels(providers[id]);
        for (const model of models.length ? models : [""]) {
            const opt = document.createElement("option");
            opt.value = JSON.stringify([id, model]);
            opt.textContent = [PROVIDERS[id].short, model].filter(Boolean).join(" · ");
            opt.selected = id === active && model === (providers[id].model || "");
            els.provider.appendChild(opt);
        }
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
    schedulePageSize();
    if (restricted && url) showNotice(t(lang, "pageRestricted"));
    else els.notice.hidden = true;
};

// Size of what "Page" would send. The page is read only while the toggle is on,
// and never asks for permission: without access there is simply no figure.
let sizeRun = 0;
let sizeTimer;
const updatePageSize = async () => {
    const run = ++sizeRun;
    const hide = () => { if (run === sizeRun) els.pageSize.hidden = true; };
    if (!els.include.checked) return hide();
    if (picked.length) {
        const tabs = await pickedTabs();
        const { pages, denied } = tabs.length ? await readTabs(tabs, await maxPageChars()) : { pages: [], denied: 0 };
        if (run !== sizeRun) return;
        if (!pages.length || denied) return hide();
        els.pageSize.textContent = t(lang, "pageSize", { n: formatTokens(pagesTokens(pages)) });
        els.pageSize.title = t(lang, "pagesSizeTitle", { n: pages.length });
        els.pageSize.hidden = false;
        return;
    }
    if (isRestricted(currentTab?.url)) return hide();
    let page;
    try {
        page = await readPage(currentTab, await maxPageChars());
    } catch {
        return hide();
    }
    if (run !== sizeRun) return;
    const tokens = formatTokens(estimateTokens(formatPage(page)));
    els.pageSize.textContent = t(lang, "pageSize", { n: tokens });
    els.pageSize.title = t(lang, page.truncated ? "pageSizeTruncated" : "pageSizeTitle", { c: page.chars.toLocaleString(lang) });
    els.pageSize.hidden = false;
};
const schedulePageSize = () => {
    clearTimeout(sizeTimer);
    sizeTimer = setTimeout(updatePageSize, 300);
};

// ---------- Several pages ----------

// The picked tabs that still exist and can be read, in tab-strip order.
const pickedTabs = async () => {
    if (!picked.length) return [];
    const tabs = (await listWindowTabs()).filter(tab => picked.includes(tab.id) && !tabBlock(tab));
    picked = tabs.map(tab => tab.id);
    return tabs;
};

const pagesTokens = (pages) => pages.reduce((sum, page) => sum + estimateTokens(formatPage(page)), 0);
const pagesLabel = (n) => t(lang, n > 1 ? "nPages" : "onePage", { n });

const refreshPagesBtn = () => {
    els.pagesBtn.textContent = picked.length ? pagesLabel(picked.length) : t(lang, "pages");
    els.pagesBtn.classList.toggle("on", picked.length > 0);
};

const setPicked = (ids) => {
    picked = ids.slice(0, MAX_PAGES);
    refreshPagesBtn();
    schedulePageSize();
};

let pagesRun = 0;
const updatePagesTotal = async () => {
    const run = ++pagesRun;
    els.pagesAccess.hidden = true;
    els.pagesTotal.textContent = picked.length ? pagesLabel(picked.length) : "";
    if (!picked.length) return;
    const tabs = await pickedTabs();
    const { pages, denied } = tabs.length ? await readTabs(tabs, await maxPageChars()) : { pages: [], denied: 0 };
    if (run !== pagesRun) return;
    els.pagesAccess.hidden = !denied;
    if (pages.length && !denied) {
        els.pagesTotal.textContent = `${pagesLabel(pages.length)} · ${t(lang, "pageSize", { n: formatTokens(pagesTokens(pages)) })}`;
    }
};

const renderPages = async () => {
    const tabs = await listWindowTabs();
    $("pages-hint").textContent = t(lang, "pagesHint", { n: MAX_PAGES });
    els.pagesList.textContent = "";
    const full = picked.length >= MAX_PAGES;
    // One click for the whole tab group of the page being read, where the browser has groups.
    const here = tabs.find(tab => currentTab && tab.id === currentTab.id);
    const group = groupTabs(tabs, here).slice(0, MAX_PAGES);
    const groupBtn = $("pages-group");
    groupBtn.hidden = group.length < 2;
    groupBtn.textContent = t(lang, "pagesGroup", { n: group.length });
    groupBtn.onclick = () => { setPicked(group.map(tab => tab.id)); renderPages(); };
    for (const tab of tabs) {
        const block = tabBlock(tab);
        const on = picked.includes(tab.id);
        const row = document.createElement("label");
        const grouped = group.length > 1 && groupOf(tab) === groupOf(here);
        row.className = `pages-row${block ? " blocked" : ""}${on ? " picked" : ""}${grouped ? " grouped" : ""}`;
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = on;
        box.disabled = !!block || (full && !on);
        box.addEventListener("change", () => {
            setPicked(box.checked ? [...picked, tab.id] : picked.filter(id => id !== tab.id));
            renderPages();
        });
        const text = document.createElement("div");
        text.className = "pages-text";
        const name = document.createElement("div");
        name.className = "pages-name";
        name.textContent = tab.title || tab.url || "";
        const host = document.createElement("div");
        host.className = "pages-host muted small";
        let where = "";
        try { where = new URL(tab.url).host; } catch { /* no usable address */ }
        host.textContent = block ? t(lang, block === "asleep" ? "pagesAsleep" : "pagesUnreadable") : where;
        text.append(name, host);
        row.append(box, text);
        els.pagesList.appendChild(row);
    }
    updatePagesTotal();
};

const openPages = async () => {
    if (busy) return;
    hideSlash();
    // Start from the page being read, so "this page and that one" is two clicks.
    currentTab = await getActiveTab();
    if (!picked.length) {
        if (currentTab && !tabBlock(currentTab)) setPicked([currentTab.id]);
    }
    await renderPages();
    els.pages.hidden = false;
};

const closePages = () => {
    els.pages.hidden = true;
    // A choice of pages is meant to be sent: turn "Page" on with it.
    if (picked.length && !els.include.checked) els.include.checked = true;
    schedulePageSize();
    els.input.focus();
};

const pageErrorNotice = (error) => {
    if (error.kind === "permission") showNotice(t(lang, "pageNeedsAccess"), true);
    else showNotice(t(lang, "pageRestricted"));
};

const maxPageChars = async () => {
    const { maxPageChars } = await browser.storage.local.get(["maxPageChars"]);
    return parseInt(maxPageChars, 10) || DEFAULT_PAGE_CHARS;
};

// ---------- Agent mode ----------

const agentActive = () => !els.agentBar.hidden && els.agentOn.checked;

const refreshAgent = async () => {
    const { agentEnabled, agentOn } = await browser.storage.local.get(["agentEnabled", "agentOn"]);
    els.agentBar.hidden = !agentEnabled;
    els.agentOn.checked = !!agentEnabled && !!agentOn;
};

// A question the user answers with buttons, shown in the conversation.
// buttons: [{ label, value, primary, onClick }]. onClick runs directly in the
// click handler (permission requests need that) and may return a promise whose
// value replaces `value`. Resolves to null when the run is stopped.
const ask = (text, buttons, signal) => new Promise((resolve) => {
    const card = document.createElement("div");
    card.className = "msg ask";
    const label = document.createElement("div");
    label.textContent = text;
    const row = document.createElement("div");
    row.className = "ask-row";
    const finish = (value) => { card.remove(); signal?.removeEventListener("abort", onAbort); resolve(value); };
    const onAbort = () => finish(null);
    signal?.addEventListener("abort", onAbort);
    for (const b of buttons) {
        const button = document.createElement("button");
        button.className = `btn small-btn${b.primary ? " primary" : ""}`;
        button.textContent = b.label;
        button.dataset.answer = String(b.value);
        button.addEventListener("click", () => {
            const result = b.onClick ? b.onClick() : b.value;
            Promise.resolve(result).then(finish, () => finish(b.value));
        });
        row.appendChild(button);
    }
    card.append(label, row);
    els.messages.appendChild(card);
    scrollDown();
});

// Site access for one tab, asked in the conversation. Only that site is requested.
const askSiteAccess = (tab, signal) => {
    let origin;
    try { origin = `${new URL(tab.url).origin}/*`; } catch { return Promise.resolve(false); }
    return ask(t(lang, "agentAccess", { host: hostOf(tab.url) }), [
        { label: t(lang, "allow"), value: true, primary: true, onClick: () => browser.permissions.request({ origins: [origin] }) },
        { label: t(lang, "refuse"), value: false }
    ], signal).then(Boolean);
};

// A click, a typing or a choice the model wants to make: the user decides.
// action: { type, kind, name, text, submit, tab }
// Loading a page is judged on the site it goes to, anything else on the site it happens on.
const confirmAction = async (action, signal) => {
    const loads = action.type === "open" || action.type === "navigate";
    const site = originOf(loads ? action.url : action.tab.url);
    if (site && (await trustedSites()).includes(site)) return true;

    let text;
    if (loads) {
        text = t(lang, action.type === "open" ? "agentConfirmOpen" : "agentConfirmNavigate", { url: action.url.length > 120 ? `${action.url.slice(0, 120)}…` : action.url });
    } else {
        const kind = t(lang, `kind_${action.kind}`);
        const key = action.type === "click" ? "agentConfirmClick" : action.type === "select" ? "agentConfirmSelect"
            : action.submit ? "agentConfirmTypeSubmit" : "agentConfirmType";
        text = t(lang, key, {
            what: action.name ? `${kind} « ${action.name} »` : kind,
            host: hostOf(action.tab.url),
            text: action.text.length > 200 ? `${action.text.slice(0, 200)}…` : action.text
        });
    }
    const buttons = [
        { label: t(lang, "allow"), value: "allow", primary: true },
        { label: t(lang, "refuse"), value: "refuse" }
    ];
    if (site) buttons.splice(1, 0, { label: t(lang, "always"), value: "always" });
    const answer = await ask(text, buttons, signal);
    if (answer === "always") await browser.storage.local.set({ agentSites: [...new Set([...await trustedSites(), site])] });
    return answer === "allow" || answer === "always";
};

const originOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.origin : ""; } catch { return ""; } };
const trustedSites = async () => (await browser.storage.local.get(["agentSites"])).agentSites || [];

// The tabs an agent run may touch: the current tab first, then the ticked ones
// and those of the window's "Quill" tab group.
const agentScope = async () => {
    const active = await getActiveTab();
    const grouped = active ? (await agentGroupTabs(active.windowId)).map(tab => tab.id) : [];
    const tabs = (await listWindowTabs()).filter(tab => (picked.includes(tab.id) || grouped.includes(tab.id)) && tab.id !== active?.id);
    return active ? [active, ...tabs] : tabs;
};

// ---------- Sending ----------

const systemPrompt = () => `${t(lang, "system")}\n\n${PAGE_RULES[lang] || PAGE_RULES.en}`;

/**
 * text:        what is sent to the model (after the page block, if any)
 * attachPage:  join the current page's content (once per page)
 * display/tag: what the user bubble shows
 * fromInput:   restore the text into the input box on failure
 * restore:     what to put back instead (a /command as it was typed)
 * A pending screenshot always goes with the message.
 * single:      attach only the current page, even when several are picked
 * images:      [{ mediaType, data }] page images sent with the message (vision models)
 */
const send = async (text, { attachPage = els.include.checked, display, tag = "", fromInput = false, restore, images, single = false } = {}) => {
    text = text.trim();
    if (!text || busy) return;
    const image = pendingImage;
    clearTransient();
    retry = null;
    const typed = restore ?? (fromInput ? text : null);
    const putBack = () => { if (typed !== null) { els.input.value = typed; autosize(); } };

    let content = text;
    const previousPage = conv.pageSent;
    const again = () => send(text, { attachPage, display, tag, fromInput, restore, images, single });
    const tabs = attachPage && !single ? await pickedTabs() : [];
    if (tabs.length) {
        const { pages, denied } = await readTabs(tabs, await maxPageChars());
        if (denied || !pages.length) {
            if (denied) { showNotice(t(lang, "pagesNeedAccess"), true); retry = again; }
            else showNotice(t(lang, "pagesNone"));
            putBack();
            return;
        }
        const key = pages.map(page => page.url).join("\n");
        if (conv.pageSent !== key) {
            content = `${pages.map(page => formatPage(page)).join("\n\n")}\n\n${text}`;
            conv.pageSent = key;
            const pageTag = `📄 ${pagesLabel(pages.length)} · ${t(lang, "pageSize", { n: formatTokens(pagesTokens(pages)) })}`;
            tag = tag ? `${tag} · ${pageTag}` : pageTag;
        } else {
            content = `[Pages: ${pages.map(page => page.url).join(", ")}]\n${text}`;
        }
    } else if (attachPage) {
        currentTab = await getActiveTab();
        const url = currentTab?.url || "";
        if (conv.pageSent !== url) {
            try {
                const page = await readPage(currentTab, await maxPageChars());
                content = `${formatPage(page)}\n\n${text}`;
                conv.pageSent = url;
                const pageTag = `📄 ${page.title || url} · ${t(lang, "pageSize", { n: formatTokens(estimateTokens(formatPage(page))) })}`;
                tag = tag ? `${tag} · ${pageTag}` : pageTag;
            } catch (error) {
                pageErrorNotice(error);
                if (error.kind === "permission") retry = again;
                putBack();
                return;
            }
        } else {
            content = `[Page: ${url}]\n${text}`;
        }
    }

    const userMsg = { role: "user", content, display: display ?? text, tag };
    if (images?.length) { userMsg.images = [...images]; userMsg.pageImages = images.length; }
    if (image) { userMsg.images = [...(userMsg.images || []), image]; setPendingImage(null); }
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
    const agent = agentActive();
    try {
        config = await getActiveProviderConfig();
        let assistantMsg;
        if (agent) {
            stopper = new AbortController();
            setBusy(true);
            const signal = stopper.signal;
            const stepsBox = document.createElement("div");
            stepsBox.className = "steps";
            pending.prepend(stepsBox);
            const session = createSession({
                scope: agentScope,
                askAccess: (tab) => askSiteAccess(tab, signal),
                confirm: (action) => confirmAction(action, signal),
                maxChars: await maxPageChars()
            });
            const result = await runAgent({
                config, session, signal,
                tools: agentTools(),
                messages: [{ role: "system", content: `${systemPrompt()}\n\n${AGENT_RULES}` }, ...conv.messages],
                onSteps: (steps) => { renderSteps(stepsBox, steps); scrollDown(); }
            });
            assistantMsg = { role: "assistant", content: result.text || t(lang, result.limit ? "agentLimit" : "agentStopped"), steps: keptSteps(result.steps) };
        } else {
            const reply = await fetchResponse(config, [{ role: "system", content: systemPrompt() }, ...conv.messages]);
            assistantMsg = { role: "assistant", content: reply };
        }
        conv.messages.push(assistantMsg);
        pending.remove();
        addBubble(assistantMsg);
        await saveConv();
    } catch (error) {
        console.error("Quill:", error);
        error.hasKey = !!config.apiKey;
        // An agent run that already did something is kept: its steps cannot be undone.
        if (error.steps?.length) {
            const assistantMsg = { role: "assistant", content: t(lang, error.kind === "stopped" ? "agentStopped" : "agentInterrupted"), steps: keptSteps(error.steps) };
            conv.messages.push(assistantMsg);
            pending.remove();
            addBubble(assistantMsg);
            if (error.kind !== "stopped") addBubble({ role: "error", content: formatError(lang, error, config.label), help: renderHelp(lang, error) });
            await saveConv();
            return;
        }
        // Roll the failed turn back so it can simply be sent again.
        conv.messages.pop();
        conv.pageSent = previousPage;
        userBubble.remove();
        pending.remove();
        putBack();
        if (image) setPendingImage(image);
        let message = formatError(lang, error, config.label);
        if ((image || images?.length) && error.kind === "http") message += ` ${t(lang, "errVision")}`;
        else if (agent && error.kind === "http") message += ` ${t(lang, "errTools")}`;
        addBubble({ role: error.kind === "stopped" ? "info" : "error", content: message, help: renderHelp(lang, error) });
    } finally {
        stopper = null;
        setBusy(false);
        els.input.focus();
    }
};

// What is kept of a step once the run is over: its label and how it ended.
const keptSteps = (steps) => steps.map(step => ({ name: step.name, status: step.status === "running" ? "failed" : step.status, label: stepLabel(step) }));

const sendSelection = (selection, promptKey, labelKey) => {
    const excerpt = selection.length > 140 ? `${selection.slice(0, 140)}…` : selection;
    return send(t(lang, promptKey, { text: selection }), {
        display: `${t(lang, labelKey)}\n« ${excerpt} »`,
        attachPage: false
    });
};

// Loads the images, then asks about them. items: [{ src, alt }]
// Downloads page images for the model. items: [{ src, alt }]. Returns null when it
// could not (the notice or the error is already shown); `again` reruns the caller
// once the user has granted site access.
const loadPageImages = async (items, again) => {
    if (busy) return null;
    clearTransient();
    retry = null;
    setBusy(true);
    let loaded;
    try {
        loaded = await loadImages(items);
    } finally {
        setBusy(false);
    }
    if (loaded.length < items.length) {
        const failed = items.filter(i => !loaded.some(l => l.src === i.src)).map(i => i.src);
        if (await missingAccess(failed)) {
            showNotice(t(lang, "imagesNeedAccess"), true);
            retry = again;
            return null;
        }
    }
    if (!loaded.length) {
        addBubble({ role: "error", content: t(lang, "errImageLoad") });
        return null;
    }
    return loaded;
};

const imagesTag = (n) => `🖼 ${t(lang, n > 1 ? "nImages" : "oneImage", { n })}`;
const forModel = (loaded) => loaded.map(({ mediaType, data }) => ({ mediaType, data }));

// The main images of the current page, as [{ src, alt }]. Returns null after showing why not.
const findPageImages = async (again) => {
    const tab = await getActiveTab();
    let items;
    try {
        if (isRestricted(tab?.url)) throw Object.assign(new Error("restricted"), { kind: "restricted" });
        items = await listPageImages(tab);
    } catch (error) {
        pageErrorNotice(error);
        if (error.kind === "permission") retry = again;
        return null;
    }
    if (!items.length) {
        addBubble({ role: "info", content: t(lang, "noImages") });
        return null;
    }
    return items;
};

// Asks the built-in description about images. items: [{ src, alt }]
const sendImages = async (items, promptKey, labelKey, page) => {
    const loaded = await loadPageImages(items, () => sendImages(items, promptKey, labelKey, page));
    if (!loaded) return;

    const lines = loaded.map((img, n) => `Image ${n + 1}${img.alt ? ` (alt: "${img.alt.replace(/"/g, "'")}")` : ""}`);
    // With "Page" on, the page text goes along so the model can relate images and text.
    const withText = els.include.checked && !isRestricted(page?.url);
    const context = !withText && page?.url ? `\n\n[Page: ${page.title || ""} - ${page.url}]` : "";
    return send(`${t(lang, withText ? `${promptKey}Text` : promptKey)}\n\n${lines.join("\n")}${context}`, {
        attachPage: withText,
        single: true,   // the images come from this page, so does the text
        display: t(lang, labelKey),
        tag: imagesTag(loaded.length),
        images: forModel(loaded)
    });
};

const PAGE_ACTIONS = {
    summarize: ["pSummarize", "actSummarize", "pSummarizeMany"],
    keypoints: ["pKeyPoints", "actKeyPoints", "pKeyPointsMany"],
    translate: ["pTranslate", "actTranslate"]
};

// single: act on the current page only, whatever is ticked in "Pages".
const runAction = async (action, { single = false } = {}) => {
    if (PAGE_ACTIONS[action]) {
        const [promptKey, labelKey, manyKey] = PAGE_ACTIONS[action];
        // Several pages ticked: summarize and key points compare them; translating stays a one-page job.
        const many = !single && !!manyKey && (await pickedTabs()).length > 1;
        return send(t(lang, many ? manyKey : promptKey), { attachPage: true, display: t(lang, labelKey), single: !many });
    }
    if (action === "images") {
        clearTransient();
        const items = await findPageImages(() => runAction(action));
        if (!items) return;
        return sendImages(items, items.length > 1 ? "pImages" : "pImage", "actImages", await getActiveTab());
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

// given: what a right-click already provides ({ selection, src } of the clicked text or image).
const runPrompt = async (p, input = "", restore, given = {}) => {
    clearTransient();
    let selection = given.selection || "";
    if (needsSelection(p.prompt) && !selection) {
        let page;
        try {
            page = await readPage(await getActiveTab(), await maxPageChars());
        } catch (error) {
            pageErrorNotice(error);
            if (error.kind === "permission") retry = () => runPrompt(p, input, restore, given);
            return;
        }
        if (!page.selection) return addBubble({ role: "info", content: t(lang, "noSelection") });
        selection = page.selection;
    }
    // "Attach the page images": the clicked image, or else the main images of the page.
    let images;
    if (p.useImages) {
        const again = () => runPrompt(p, input, restore, { ...given, selection });
        const items = given.src ? [{ src: given.src, alt: "" }] : await findPageImages(again);
        if (!items) return;
        const loaded = await loadPageImages(items, again);
        if (!loaded) return;
        images = forModel(loaded);
    }
    const label = p.label || `/${p.trigger}`;
    const shown = [input, selection].filter(Boolean).join("\n");
    const excerpt = shown.length > 140 ? `${shown.slice(0, 140)}…` : shown;
    return send(fillTemplate(p.prompt, { input, selection }), {
        attachPage: !!p.usePage,
        single: !!given.single || !!images,   // images come from the current page, so does the text
        display: excerpt ? `${label}\n${excerpt}` : label,
        restore,
        images,
        tag: images ? imagesTag(images.length) : ""
    });
};

const commands = () => [
    ...Object.keys(PAGE_ACTIONS).map(id => ({ trigger: id, label: t(lang, PAGE_ACTIONS[id][1]), action: id })),
    { trigger: "explain", label: t(lang, "actExplain"), action: "explain" },
    { trigger: "images", label: t(lang, "actImages"), action: "images" },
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
    if (busy) return stopper?.abort();
    const text = els.input.value;
    const parsed = parseCommand(text);
    hideSlash();
    if (parsed) return runCommand(parsed.cmd, parsed.input, text.trim());
    // A screenshot alone is a valid message.
    if (!text.trim() && pendingImage) return send(t(lang, "pDescribeImage"), { restore: "" });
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

// ---------- Screenshot ----------

const setPendingImage = (image) => {
    pendingImage = image;
    els.attachment.hidden = !image;
    if (image) els.attachmentImg.src = imageUrl(image);
    else els.attachmentImg.removeAttribute("src");
};

const drawCrop = () => {
    const c = shot?.crop;
    els.cropBox.hidden = !c;
    if (!c) return;
    els.cropBox.style.left = `${c.x * 100}%`;
    els.cropBox.style.top = `${c.y * 100}%`;
    els.cropBox.style.width = `${c.w * 100}%`;
    els.cropBox.style.height = `${c.h * 100}%`;
};

const closeCropper = () => {
    shot = null;
    els.cropper.hidden = true;
    els.cropImg.removeAttribute("src");
    els.input.focus();
};

const startCapture = async () => {
    if (busy) return;
    clearTransient();
    let url;
    try {
        url = await captureTab(windowId);
    } catch (error) {
        console.warn("Quill: capture failed", error);
        // Same permission as reading the page; browser pages can never be captured.
        if (isRestricted(currentTab?.url)) return showNotice(t(lang, "captureRestricted"));
        retry = startCapture;
        return showNotice(t(lang, "captureNeedsAccess"), true);
    }
    shot = { url, crop: null };
    els.cropImg.src = url;
    drawCrop();
    els.cropper.hidden = false;
    $("crop-attach").focus();
};

const attachShot = async () => {
    if (!shot) return;
    try {
        setPendingImage(await toAttachment(shot.url, shot.crop));
    } catch (error) {
        console.error("Quill:", error);
    }
    closeCropper();
};

// Drag on the capture to keep only one area. Positions are fractions of the image.
const initCropper = () => {
    let origin = null;
    const point = (e) => {
        const r = els.cropImg.getBoundingClientRect();
        return {
            x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
            y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
        };
    };
    els.cropStage.addEventListener("pointerdown", (e) => {
        if (!shot || e.button !== 0) return;
        e.preventDefault();
        origin = point(e);
        shot.crop = null;
        drawCrop();
        els.cropStage.setPointerCapture(e.pointerId);
    });
    els.cropStage.addEventListener("pointermove", (e) => {
        if (!origin || !shot) return;
        const p = point(e);
        shot.crop = { x: Math.min(origin.x, p.x), y: Math.min(origin.y, p.y), w: Math.abs(p.x - origin.x), h: Math.abs(p.y - origin.y) };
        drawCrop();
    });
    const end = () => {
        if (!origin) return;
        origin = null;
        // A click or a tiny drag means "the whole view".
        const r = els.cropImg.getBoundingClientRect();
        if (shot?.crop && (shot.crop.w * r.width < 8 || shot.crop.h * r.height < 8)) { shot.crop = null; drawCrop(); }
    };
    els.cropStage.addEventListener("pointerup", end);
    els.cropStage.addEventListener("pointercancel", end);

    els.capture.addEventListener("click", startCapture);
    $("crop-attach").addEventListener("click", attachShot);
    $("crop-cancel").addEventListener("click", closeCropper);
    $("crop-close").addEventListener("click", closeCropper);
    els.cropper.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCropper(); });
    $("attachment-remove").addEventListener("click", () => { setPendingImage(null); els.input.focus(); });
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
    setPicked([]);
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
    // The right-click menu targets the page it was opened on, not the ticked pages.
    if (req.action === "summarize") return runAction("summarize", { single: true });
    if (req.action === "prompt") {
        const p = prompts.find(x => x.id === req.promptId);
        return p ? runPrompt(p, "", undefined, { selection: req.text, src: req.src, single: true }) : undefined;
    }
    if (req.action === "image" && req.src) return sendImages([{ src: req.src, alt: "" }], "pImage", "actImage", currentTab);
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
    await Promise.all([refreshProviders(), updatePage(), refreshAgent()]);
    await refreshPrompts();

    els.send.addEventListener("click", submit);
    els.input.addEventListener("keydown", (e) => {
        if (slashKey(e)) return;
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            if (!busy) submit();      // Enter never stops a run: only the button does
        }
    });
    els.agentOn.addEventListener("change", () => browser.storage.local.set({ agentOn: els.agentOn.checked }));
    els.input.addEventListener("input", () => { autosize(); updateSlash(); });
    els.input.addEventListener("blur", hideSlash);
    initCropper();

    els.include.addEventListener("change", () => {
        browser.storage.local.set({ includePage: els.include.checked });
        updatePageSize();
    });
    document.querySelectorAll("[data-action]").forEach(b => b.addEventListener("click", () => runAction(b.dataset.action)));
    els.provider.addEventListener("change", () => setActiveModel(...JSON.parse(els.provider.value)));

    // permissions.request() must be called directly in the click handler.
    els.grant.addEventListener("click", () => {
        requestPageAccess().then((granted) => {
            if (!granted) return;
            els.notice.hidden = true;
            updatePageSize();
            const again = retry;
            retry = null;
            again?.();
        });
    });

    $("new-chat").addEventListener("click", () => {
        if (busy) return;
        conv = freshConv();
        setPicked([]);
        setPendingImage(null);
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
    els.pagesBtn.addEventListener("click", openPages);
    $("pages-close").addEventListener("click", closePages);
    $("pages-done").addEventListener("click", closePages);
    $("pages-clear").addEventListener("click", () => { setPicked([]); renderPages(); });
    $("pages-grant").addEventListener("click", () => {
        requestPageAccess().then((granted) => { if (granted) updatePagesTotal(); });
    });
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
            if (changes.agentEnabled || changes.agentOn) refreshAgent();
            if (changes.historyIndex && !els.history.hidden) renderHistory();
        }
    });

    await handlePending(pendingRequest);
    els.input.focus();
};

document.addEventListener("DOMContentLoaded", init);
