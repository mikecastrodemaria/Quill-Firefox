// Quill Firefox - settings page. Every change is saved immediately.

import '../core/compat.js';
import { fetchProviderModels, testProvider } from '../core/API.js';
import { PROVIDERS, PROVIDER_IDS, loadProviderState, menuModels, setActiveProvider } from '../core/providers.js';
import { getLanguage, t, applyI18n, formatError, LANGUAGES } from '../core/i18n.js';
import { renderHelp } from '../core/help.js';
import { settingsToJson, settingsFromJson } from '../core/backup.js';
import { newId, loadPrompts, savePrompts, normalizeTrigger, RESERVED_TRIGGERS,
    usablePrompts, promptsToJson, promptsFromJson, samePrompt,
    isHistoryOn, loadIndex, clearHistory } from '../core/store.js';

const $ = (id) => document.getElementById(id);
let lang = "en";
let state; // { providers, enabled, active, maxTokens }

// Hosts already granted by host_permissions in manifest.json.
const isCovered = (url) => {
    try {
        const { hostname } = new URL(url);
        return ["localhost", "127.0.0.1"].includes(hostname) || hostname.endsWith(".ai.cloud.ovh.net");
    } catch { return true; }
};

// Must be called synchronously from a click: permissions.request needs the user gesture.
const ensureHostAccess = (id) => {
    const url = state.providers[id].url;
    if (!PROVIDERS[id].hasUrl || !url || isCovered(url)) return Promise.resolve(true);
    try {
        // Match patterns take no port: one grant covers the host on any port.
        const { protocol, hostname } = new URL(url);
        if (!/^https?:$/.test(protocol)) return Promise.resolve(false);
        return browser.permissions.request({ origins: [`${protocol}//${hostname}/*`] }).catch(() => false);
    } catch { return Promise.resolve(false); }
};

let savedTimer;
const flashSaved = () => {
    $("saved").hidden = false;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { $("saved").hidden = true; }, 1200);
};

const saveProviders = async () => {
    await browser.storage.local.set({ providers: state.providers });
    flashSaved();
};

const fillModels = (select, models, current) => {
    const list = [...models];
    if (current && !list.some(m => m.id === current)) list.unshift({ id: current, name: current });
    select.textContent = "";
    for (const m of list) {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = m.name;
        opt.selected = m.id === current;
        select.appendChild(opt);
    }
};

const configFor = (id) => {
    const p = state.providers[id];
    return { provider: id, apiKey: (p.apiKey || "").trim(), url: (p.url || "").trim(), model: p.model, maxTokens: state.maxTokens };
};

const renderActive = () => {
    const select = $("active");
    const enabled = PROVIDER_IDS.filter(id => state.providers[id].enabled);
    if (!enabled.includes(state.active)) {
        state.active = enabled[0] || "anthropic";
        setActiveProvider(state.active);
    }
    select.textContent = "";
    for (const id of enabled.length ? enabled : [state.active]) {
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = PROVIDERS[id].label;
        opt.selected = id === state.active;
        select.appendChild(opt);
    }
};

const renderProvider = (id) => {
    const def = PROVIDERS[id];
    const cfg = state.providers[id];
    const node = $("provider-tpl").content.firstElementChild.cloneNode(true);
    applyI18n(lang, node);
    const q = (sel) => node.querySelector(sel);

    q(".p-label").textContent = def.label;
    const enabled = q(".p-enabled");
    enabled.checked = !!cfg.enabled;
    node.classList.toggle("on", enabled.checked);
    enabled.addEventListener("change", async () => {
        if (enabled.checked) ensureHostAccess(id);
        cfg.enabled = enabled.checked;
        node.classList.toggle("on", cfg.enabled);
        await saveProviders();
        renderActive();
    });

    if (def.noKey) {
        q(".p-key-field").hidden = true;
    } else {
        const key = q(".p-key");
        key.value = cfg.apiKey || "";
        key.placeholder = def.keyPlaceholder || "";
        if (def.keyUrl) q(".p-key-link").href = def.keyUrl;
        else q(".p-key-field label").textContent = t(lang, "optApiKey");
        key.addEventListener("change", () => { cfg.apiKey = key.value.trim(); saveProviders(); });
        if (def.keyOptional) {
            q(".p-key-hint").textContent = t(lang, id === "custom" ? "optCustomKeyHint" : "optKeyOptional");
            q(".p-key-hint").hidden = false;
        }
    }

    if (def.hasUrl) {
        const url = q(".p-url");
        url.value = cfg.url || def.defaultUrl;
        url.placeholder = def.urlPlaceholder || def.defaultUrl;
        url.addEventListener("change", () => {
            cfg.url = url.value.trim() || def.defaultUrl;
            url.value = cfg.url;
            ensureHostAccess(id);
            saveProviders();
        });
        const hint = { ollama: "optOllamaHint", custom: "optCustomUrlHint" }[id];
        if (hint) {
            q(".p-url-hint").textContent = t(lang, hint);
            q(".p-url-hint").hidden = false;
        }
    } else {
        q(".p-url-field").hidden = true;
    }

    const model = q(".p-model");
    let showModels;

    // Models offered in the panel menu: tick boxes over every model we know of.
    let known = def.models.map(m => m.id);
    const menuList = q(".p-menu-list");
    const renderMenu = () => {
        const inMenu = menuModels(cfg);
        const ids = [...new Set([...inMenu, ...known])];
        known = ids;   // a model that gets unticked stays in sight, ready to be ticked again
        q(".p-menu-label").textContent = t(lang, "optMenu", { n: inMenu.length });
        menuList.textContent = "";
        for (const mid of ids) {
            const row = document.createElement("label");
            row.className = "check";
            const box = document.createElement("input");
            box.type = "checkbox";
            box.checked = inMenu.includes(mid);
            box.disabled = mid === cfg.model;   // the model in use is always listed
            box.addEventListener("change", () => {
                const next = menuModels(cfg).filter(x => x !== mid);
                if (box.checked) next.push(mid);
                cfg.models = next;
                saveProviders();
                renderMenu();
            });
            const name = document.createElement("span");
            name.textContent = mid === cfg.model ? `${mid} (${t(lang, "optMenuCurrent")})` : mid;
            row.append(box, name);
            menuList.appendChild(row);
        }
        q(".p-menu-field").hidden = !ids.length && !def.freeModel;
    };
    const setModel = (value) => {
        // With a menu already set up, the model being replaced stays in it.
        if (Array.isArray(cfg.models) && cfg.models.length) cfg.models = menuModels(cfg);
        cfg.model = value;
        saveProviders();
        renderMenu();
    };
    const menuInput = q(".p-menu-input");
    const addToMenu = () => {
        const value = menuInput.value.trim();
        if (!value) return;
        cfg.models = [...new Set([...menuModels(cfg), value])];
        if (!cfg.model) cfg.model = value;
        menuInput.value = "";
        saveProviders();
        renderMenu();
    };
    q(".p-menu-add").addEventListener("click", addToMenu);
    menuInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addToMenu(); } });
    if (def.freeModel) {
        // Free text with suggestions: the server's list may be missing or incomplete.
        const input = q(".p-model-input");
        const list = q(".p-model-list");
        list.id = `models-${id}`;
        input.setAttribute("list", list.id);
        input.placeholder = t(lang, "optModelPlaceholder");
        input.value = cfg.model || "";
        input.hidden = false;
        model.hidden = true;
        input.addEventListener("change", () => setModel(input.value.trim()));
        showModels = (models) => {
            known = [...new Set([...known, ...models.map(m => m.id)])];
            list.textContent = "";
            for (const m of models) {
                const opt = document.createElement("option");
                opt.value = m.id;
                list.appendChild(opt);
            }
            if (!cfg.model && models.length) {
                cfg.model = models[0].id;
                input.value = cfg.model;
                saveProviders();
            }
            renderMenu();
        };
    } else {
        fillModels(model, def.models, cfg.model);
        model.addEventListener("change", () => setModel(model.value));
        showModels = (models) => { known = [...new Set([...known, ...models.map(m => m.id)])]; fillModels(model, models, cfg.model); renderMenu(); };
    }
    renderMenu();

    const status = q(".p-status");
    const setStatus = (text, kind = "", help = null) => {
        status.textContent = text;
        status.className = `p-status small ${kind}`;
        q(".p-help").replaceChildren(...(help ? [help] : []));
    };
    const fail = (error) => {
        error.hasKey = !!cfg.apiKey;
        setStatus(formatError(lang, error, def.short), "err", renderHelp(lang, error));
    };

    const loadBtn = q(".p-load");
    loadBtn.addEventListener("click", () => {
        const access = ensureHostAccess(id);
        loadBtn.disabled = true;
        setStatus("…");
        access.then(() => fetchProviderModels(id, configFor(id)))
            .then((models) => {
                showModels(models);
                setStatus(`${models.length} ✓`, "ok");
            })
            .catch(fail)
            .finally(() => { loadBtn.disabled = false; });
    });

    const testBtn = q(".p-test");
    testBtn.addEventListener("click", () => {
        const access = ensureHostAccess(id);
        testBtn.disabled = true;
        setStatus("…");
        access.then(() => testProvider(id, configFor(id)))
            .then((models) => {
                if (models.length) showModels(models);
                setStatus(models.length ? t(lang, "optTestOk", { n: models.length }) : t(lang, "optTestOkPlain"), "ok");
            })
            .catch(fail)
            .finally(() => { testBtn.disabled = false; });
    });

    return node;
};

// ---------- Custom prompts ----------

let prompts = [];

const persistPrompts = async () => { await savePrompts(prompts); flashSaved(); };

// A command name must be unique and must not shadow a built-in action.
const uniqueTrigger = (wanted, self) => {
    const base = normalizeTrigger(wanted);
    if (!base) return "";
    const taken = new Set([...RESERVED_TRIGGERS, ...prompts.filter(p => p !== self).map(p => p.trigger)]);
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
    return name;
};

const renderPrompt = (p) => {
    const node = $("prompt-tpl").content.firstElementChild.cloneNode(true);
    applyI18n(lang, node);
    const q = (sel) => node.querySelector(sel);

    const trigger = q(".q-trigger");
    trigger.value = p.trigger || "";
    trigger.addEventListener("change", () => {
        p.trigger = uniqueTrigger(trigger.value, p);
        trigger.value = p.trigger;
        persistPrompts();
    });

    const label = q(".q-label");
    label.value = p.label || "";
    label.addEventListener("change", () => {
        p.label = label.value.trim();
        if (!p.trigger && p.label) { p.trigger = uniqueTrigger(p.label, p); trigger.value = p.trigger; }
        persistPrompts();
    });

    const text = q(".q-prompt");
    text.value = p.prompt || "";
    text.addEventListener("change", () => { p.prompt = text.value; persistPrompts(); });

    const page = q(".q-page");
    page.checked = !!p.usePage;
    page.addEventListener("change", () => { p.usePage = page.checked; persistPrompts(); });

    const images = q(".q-images");
    images.checked = !!p.useImages;
    images.addEventListener("change", () => { p.useImages = images.checked; persistPrompts(); });

    const menu = q(".q-menu");
    menu.checked = !!p.inMenu;
    menu.addEventListener("change", () => { p.inMenu = menu.checked; persistPrompts(); });

    q(".q-delete").addEventListener("click", () => {
        prompts = prompts.filter(x => x !== p);
        node.remove();
        persistPrompts();
    });
    return node;
};

const downloadJson = (name, json) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    link.download = `${name}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};

// A button that opens the file picker of a hidden input.
const filePicker = (button, input, onFile) => {
    button.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
        if (input.files[0]) await onFile(input.files[0]);
        input.value = "";   // the same file can be chosen again
    });
};

const promptStatus = (key, vars = {}, kind = "ok") => {
    $("prompt-status").textContent = t(lang, key, vars);
    $("prompt-status").className = `p-status small ${kind}`;
};

const exportPrompts = () => {
    const n = usablePrompts(prompts).length;
    if (!n) return promptStatus("optPromptExportNone", {}, "err");
    downloadJson("quill-prompts", promptsToJson(prompts));
    promptStatus("optPromptExported", { n });
};

// Adds to the prompts already there: none is replaced or removed.
const importPrompts = async (file) => {
    let found;
    try {
        found = promptsFromJson(await file.text());
    } catch (error) {
        console.warn("Quill: prompt import", error);
        return promptStatus("optPromptImportBad", {}, "err");
    }
    const before = prompts;
    prompts = [...prompts];
    const added = [];
    for (const p of found) {
        if (prompts.some(x => samePrompt(x, p))) continue;
        const entry = { ...p, id: newId(), trigger: uniqueTrigger(p.trigger || p.label, null) || uniqueTrigger("prompt", null) };
        prompts.push(entry);
        added.push(entry);
    }
    try {
        if (added.length) await persistPrompts();
    } catch (error) {
        console.error("Quill: prompt import", error);
        prompts = before;
        return promptStatus("optPromptImportFull", {}, "err");
    }
    added.forEach(p => $("prompt-list").appendChild(renderPrompt(p)));
    promptStatus("optPromptImported", { n: added.length, d: found.length - added.length });
};

const initPrompts = async () => {
    prompts = await loadPrompts();
    const list = $("prompt-list");
    prompts.forEach(p => list.appendChild(renderPrompt(p)));
    $("prompt-add").addEventListener("click", () => {
        const p = { id: newId(), trigger: "", label: "", prompt: "", usePage: false, useImages: false, inMenu: false };
        prompts.push(p);
        const node = renderPrompt(p);
        list.appendChild(node);
        node.querySelector(".q-label").focus();
    });
    $("prompt-export").addEventListener("click", exportPrompts);
    filePicker($("prompt-import"), $("prompt-file"), importPrompts);
    if (location.hash === "#prompts") $("prompts").scrollIntoView();
};

// ---------- Agent mode ----------

const initAgent = async () => {
    const box = $("agent-enabled");
    box.checked = !!(await browser.storage.local.get(["agentEnabled"])).agentEnabled;
    box.addEventListener("change", async () => {
        // Hiding the switch also turns the mode off.
        await browser.storage.local.set(box.checked ? { agentEnabled: true } : { agentEnabled: false, agentOn: false });
        flashSaved();
    });

    const list = $("agent-sites");
    const showSites = async () => {
        const sites = (await browser.storage.local.get(["agentSites"])).agentSites || [];
        list.textContent = "";
        if (!sites.length) {
            const none = document.createElement("p");
            none.className = "muted small";
            none.textContent = t(lang, "optAgentSitesNone");
            list.appendChild(none);
        }
        for (const site of sites) {
            const row = document.createElement("div");
            row.className = "row";
            const name = document.createElement("span");
            name.className = "site";
            name.textContent = site;
            const remove = document.createElement("button");
            remove.className = "btn";
            remove.textContent = t(lang, "optAgentSiteRemove");
            remove.addEventListener("click", async () => {
                const now = (await browser.storage.local.get(["agentSites"])).agentSites || [];
                await browser.storage.local.set({ agentSites: now.filter(s => s !== site) });
                flashSaved();
            });
            row.append(name, remove);
            list.appendChild(row);
        }
    };
    await showSites();
    browser.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes.agentSites) showSites(); });
};

// ---------- History ----------

const initHistory = async () => {
    const keep = $("keep-history");
    keep.checked = await isHistoryOn();
    keep.addEventListener("change", async () => {
        await browser.storage.local.set({ keepHistory: keep.checked });
        flashSaved();
    });
    const showCount = async () => {
        $("history-count").textContent = t(lang, "optHistoryCount", { n: (await loadIndex()).length });
    };
    $("history-clear").addEventListener("click", async () => { await clearHistory(); await showCount(); flashSaved(); });
    browser.storage.onChanged.addListener((changes, area) => { if (area === "local" && changes.historyIndex) showCount(); });
    await showCount();
};

// ---------- Settings file ----------

const backupStatus = (text, kind = "ok") => {
    $("backup-status").textContent = text;
    $("backup-status").className = `p-status small ${kind}`;
};

const exportSettings = async () => {
    const stored = await browser.storage.local.get(["includePage", "maxPageChars"]);
    const withKeys = $("backup-keys").checked;
    downloadJson(withKeys ? "quill-settings-with-keys" : "quill-settings", settingsToJson({
        ...stored,
        providers: state.providers,
        activeProvider: state.active,
        language: lang,
        maxTokens: state.maxTokens,
        agentEnabled: $("agent-enabled").checked,
        keepHistory: $("keep-history").checked
    }, withKeys));
    backupStatus(t(lang, withKeys ? "optBackupExportedKeys" : "optBackupExported"));
};

const importSettings = async (file) => {
    let change;
    try {
        change = settingsFromJson(await file.text(), state.providers);
    } catch (error) {
        // Not the error itself: a parse error may quote a key.
        console.warn("Quill: settings import refused", error.name);
        return backupStatus(t(lang, "optBackupBad"), "err");
    }
    // The answer length is a fixed list here.
    if (![...$("max-tokens").options].some(o => o.value === String(change.set.maxTokens))) delete change.set.maxTokens;
    if (!confirm(t(lang, "optBackupConfirm", { n: change.keys }))) return;
    // First in memory: this page reacts to the new active provider as soon as it is stored.
    const before = state.providers;
    state.providers = change.set.providers;
    try {
        await browser.storage.local.set(change.set);
    } catch (error) {
        state.providers = before;
        console.error("Quill: settings import", error);
        return backupStatus(t(lang, "optBackupFail"), "err");
    }
    sessionStorage.setItem("imported", JSON.stringify({ keys: change.keys, keptUrls: change.keptUrls }));
    location.reload();
};

const initBackup = () => {
    $("backup-keys").checked = false;
    $("backup-keys").addEventListener("change", () => { $("backup-warning").hidden = !$("backup-keys").checked; });
    $("backup-export").addEventListener("click", exportSettings);
    filePicker($("backup-import"), $("backup-file"), importSettings);

    // The page was just reloaded by an import: say how it went.
    const done = JSON.parse(sessionStorage.getItem("imported") || "null");
    if (!done) return;
    sessionStorage.removeItem("imported");
    let text = t(lang, "optBackupImported", { n: done.keys });
    if (done.keptUrls.length) text += ` ${t(lang, "optBackupKeptUrl", { p: done.keptUrls.map(id => PROVIDERS[id].short).join(", ") })}`;
    backupStatus(text);
    $("backup").scrollIntoView();
};

const init = async () => {
    lang = await getLanguage();
    applyI18n(lang);
    state = await loadProviderState();
    const { maxPageChars } = await browser.storage.local.get(["maxPageChars"]);

    const language = $("language");
    for (const l of LANGUAGES) {
        const opt = document.createElement("option");
        opt.value = l.id;
        opt.textContent = l.name;
        opt.selected = l.id === lang;
        language.appendChild(opt);
    }
    language.addEventListener("change", async () => {
        await browser.storage.local.set({ language: language.value });
        location.reload();
    });

    const maxTokens = $("max-tokens");
    maxTokens.value = String(state.maxTokens);
    if (!maxTokens.value) maxTokens.value = "4096";
    maxTokens.addEventListener("change", async () => {
        state.maxTokens = parseInt(maxTokens.value, 10);
        await browser.storage.local.set({ maxTokens: state.maxTokens });
        flashSaved();
    });

    const maxPage = $("max-page");
    maxPage.value = parseInt(maxPageChars, 10) || 20000;
    maxPage.addEventListener("change", async () => {
        const value = Math.max(1000, parseInt(maxPage.value, 10) || 20000);
        maxPage.value = value;
        await browser.storage.local.set({ maxPageChars: value });
        flashSaved();
    });

    $("active").addEventListener("change", async () => {
        state.active = $("active").value;
        await setActiveProvider(state.active);
        flashSaved();
    });

    const container = $("providers");
    PROVIDER_IDS.forEach(id => container.appendChild(renderProvider(id)));
    renderActive();
    await Promise.all([initPrompts(), initHistory(), initAgent()]);
    initBackup();

    // Keep in sync when the side panel switches provider.
    browser.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes.activeProvider) {
            state.active = changes.activeProvider.newValue;
            renderActive();
        }
    });
};

document.addEventListener("DOMContentLoaded", init);
