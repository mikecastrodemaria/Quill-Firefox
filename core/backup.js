// Quill - settings file: export and import of the options, the same in every Quill.
// { format: "quill-settings", version: 1, hasKeys, settings: { ... } }
// Left out on purpose: prompts (they have their own file), conversations, and the
// sites where the agent acts without asking, which only the user may allow.

import { PROVIDERS, PROVIDER_IDS } from './providers.js';

const FORMAT = "quill-settings";
const FLAGS = ["includePage", "keepHistory", "agentEnabled"];

const text = (value, max = 500) => (typeof value === "string" ? value.trim().slice(0, max) : undefined);

// Only the known fields of a provider, each one checked.
const providerFields = (id, p) => {
    const def = PROVIDERS[id];
    const out = {};
    if (typeof p.enabled === "boolean") out.enabled = p.enabled;
    if (text(p.model) !== undefined) out.model = text(p.model);
    if (Array.isArray(p.models)) out.models = p.models.map(m => text(m)).filter(Boolean).slice(0, 200);
    if (def.hasUrl && text(p.url, 2000) !== undefined && (!p.url.trim() || /^https?:\/\//i.test(p.url.trim()))) out.url = text(p.url, 2000);
    if (!def.noKey && text(p.apiKey, 2000)) out.apiKey = text(p.apiKey, 2000);
    return out;
};

const generalFields = (s) => {
    const out = {};
    for (const flag of FLAGS) if (typeof s[flag] === "boolean") out[flag] = s[flag];
    if (PROVIDERS[s.activeProvider]) out.activeProvider = s.activeProvider;
    if (/^(en|fr)$/.test(s.language)) out.language = s.language;
    if (Number.isInteger(s.maxTokens) && s.maxTokens > 0) out.maxTokens = s.maxTokens;
    if (Number.isInteger(s.maxPageChars) && s.maxPageChars >= 1000) out.maxPageChars = s.maxPageChars;
    return out;
};

// settings: what is stored, with every provider under `providers`.
export const settingsToJson = (settings, withKeys) => {
    const providers = {};
    for (const id of PROVIDER_IDS) {
        providers[id] = providerFields(id, settings.providers[id] || {});
        if (!withKeys) delete providers[id].apiKey;
    }
    return JSON.stringify({ format: FORMAT, version: 1, hasKeys: !!withKeys, settings: { ...generalFields(settings), providers } }, null, 2);
};

// What a file changes: { set, keys, keptUrls }. Throws when it is not a settings file.
// A key missing from the file leaves the current one in place. That key was given for
// the current address, so it must not follow an address that comes from a file: in
// that case the current address stays too, and its provider is listed in keptUrls.
export const settingsFromJson = (json, current) => {
    const data = JSON.parse(json);
    const s = data?.settings;
    if (data?.format !== FORMAT || !s || typeof s !== "object") throw new Error("Not a Quill settings file");
    const providers = {};
    const keptUrls = [];
    let keys = 0;
    for (const id of PROVIDER_IDS) {
        const now = current[id];
        const next = s.providers?.[id] && typeof s.providers[id] === "object" ? providerFields(id, s.providers[id]) : {};
        if (next.apiKey) keys++;
        else if (now.apiKey && next.url !== undefined && next.url !== now.url) {
            delete next.url;
            keptUrls.push(id);
        }
        providers[id] = { ...now, ...next };
    }
    const set = { ...generalFields(s), providers };
    if (set.agentEnabled === false) set.agentOn = false;
    return { set, keys, keptUrls };
};
