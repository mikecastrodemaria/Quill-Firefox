// Quill - Multi-provider API layer
// Anthropic (Claude), OpenAI, OVHcloud AI Endpoints (OpenAI-compatible), Ollama,
// and any custom OpenAI-compatible endpoint

import { PROVIDERS, OLLAMA_DEFAULT_URL, OVH_DEFAULT_URL } from './providers.js';

const GENERATE_TIMEOUT = 180000;
const LIST_TIMEOUT = 10000;

// kind: auth | rate | network | timeout | empty | http | nokey | nourl | nomodel | stopped
//       origin | signin (Ollama only)
export class QuillError extends Error {
    constructor(kind, provider, detail = "", status = 0) {
        super(detail || kind);
        this.kind = kind;
        this.provider = provider;
        this.status = status;
    }
}

// Ollama has no API key. An empty 403 is its refusal of the extension's origin
// (OLLAMA_ORIGINS); "unauthorized" means a cloud model without a signed-in account.
const refusalKind = (provider, status, detail) => {
    if (status === 429) return "rate";
    if (status !== 401 && status !== 403) return "http";
    if (provider !== "ollama") return "auth";
    if (status === 403 && !detail.trim()) return "origin";
    return /^unauthorized$/i.test(detail.trim()) ? "signin" : "http";
};

const trimUrl = (url, fallback) => (url || fallback).trim().replace(/\/+$/, "");

// stop: an AbortSignal the caller owns (the Stop button of an agent run).
const request = async (provider, url, options = {}, timeout = GENERATE_TIMEOUT, stop = null) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    const onStop = () => controller.abort();
    if (stop?.aborted) throw new QuillError("stopped", provider);
    stop?.addEventListener("abort", onStop);
    let response;
    try {
        response = await fetch(url, { ...options, signal: controller.signal });
    } catch (error) {
        if (stop?.aborted) throw new QuillError("stopped", provider);
        if (error.name === "AbortError") throw new QuillError("timeout", provider);
        throw new QuillError("network", provider, error.message);
    } finally {
        clearTimeout(timer);
        stop?.removeEventListener("abort", onStop);
    }

    if (!response.ok) {
        let detail = await response.text().catch(() => "");
        try {
            const json = JSON.parse(detail);
            const err = json.error;
            detail = (typeof err === "string" ? err : err?.message) || json.message || detail;
        } catch { /* plain text body */ }
        detail = String(detail).slice(0, 300);
        throw new QuillError(refusalKind(provider, response.status, detail), provider, detail, response.status);
    }
    return response.json();
};

// Reasoning models sometimes inline their scratchpad; never put that in an email.
const cleanText = (text) => String(text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

const jsonHeaders = (apiKey) => {
    const headers = { "Content-Type": "application/json" };
    if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
    return headers;
};

const anthropicHeaders = (apiKey) => ({
    "Content-Type": "application/json",
    "x-api-key": apiKey,
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true"
});

// ============ MESSAGES ============
// A message may carry images: [{ mediaType, data }] with base64 data.
// Each API family has its own way of attaching them.
//
// Agent runs add two shapes, the same for every provider:
//   { role: "assistant", content, calls: [{ id, name, args }] }   the model asks for tools
//   { role: "tool", callId, name, content }                        what a tool answered
// and each API family writes them its own way too.

const anthropicTurn = (m) => {
    if (m.role === "tool") {
        return { role: "user", content: [{ type: "tool_result", tool_use_id: m.callId, content: m.content }] };
    }
    if (m.calls?.length) {
        const blocks = m.content ? [{ type: "text", text: m.content }] : [];
        for (const c of m.calls) blocks.push({ type: "tool_use", id: c.id, name: c.name, input: c.args || {} });
        return { role: "assistant", content: blocks };
    }
    return anthropicMessage(m);
};

// Anthropic wants the results of one round of tool calls in a single user message.
const anthropicMessages = (messages) => {
    const out = [];
    for (const m of messages) {
        const turn = anthropicTurn(m);
        const last = out[out.length - 1];
        if (m.role === "tool" && last?.toolResults) last.content.push(...turn.content);
        else out.push(m.role === "tool" ? Object.assign(turn, { toolResults: true }) : turn);
    }
    return out.map(({ role, content }) => ({ role, content }));
};

const openAITurn = (m) => {
    if (m.role === "tool") return { role: "tool", tool_call_id: m.callId, content: m.content };
    if (m.calls?.length) {
        return {
            role: "assistant",
            content: m.content || null,
            tool_calls: m.calls.map(c => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args || {}) } }))
        };
    }
    return openAIMessage(m);
};

const ollamaTurn = (m) => {
    if (m.role === "tool") return { role: "tool", tool_name: m.name, content: m.content };
    if (m.calls?.length) {
        return {
            role: "assistant",
            content: m.content || "",
            tool_calls: m.calls.map(c => ({ function: { name: c.name, arguments: c.args || {} } }))
        };
    }
    return ollamaMessage(m);
};

// tools: [{ name, description, parameters }] with a JSON Schema in parameters.
const functionTools = (tools) => tools.map(tool => ({
    type: "function",
    function: { name: tool.name, description: tool.description, parameters: tool.parameters }
}));

// Models do not always send valid JSON arguments; a broken call still gets an
// answer from the tool ("unknown argument"), which lets the model try again.
const parseArgs = (value) => {
    if (value && typeof value === "object") return value;
    try { return JSON.parse(value || "{}") || {}; } catch { return {}; }
};

const anthropicMessage = ({ role, content, images }) => (images?.length ? {
    role,
    content: [
        ...images.map(i => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } })),
        { type: "text", text: content }
    ]
} : { role, content });

const openAIMessage = ({ role, content, images }) => (images?.length ? {
    role,
    content: [
        { type: "text", text: content },
        ...images.map(i => ({ type: "image_url", image_url: { url: `data:${i.mediaType};base64,${i.data}` } }))
    ]
} : { role, content });

const ollamaMessage = ({ role, content, images }) => (images?.length
    ? { role, content, images: images.map(i => i.data) }
    : { role, content });

// ============ GENERATION ============

// Every generate* returns { text, calls }: calls is empty unless tools were offered.
const generateAnthropic = async ({ apiKey, model, maxTokens, stop }, messages, tools) => {
    const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n\n");
    const body = {
        model,
        max_tokens: maxTokens > 0 ? maxTokens : 4096,
        messages: anthropicMessages(messages.filter(m => m.role !== "system"))
    };
    if (system) body.system = system;
    if (tools?.length) {
        body.tools = tools.map(tool => ({ name: tool.name, description: tool.description, input_schema: tool.parameters }));
    }

    const data = await request("anthropic", "https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: anthropicHeaders(apiKey),
        body: JSON.stringify(body)
    }, GENERATE_TIMEOUT, stop);
    const blocks = data.content || [];
    return {
        text: blocks.filter(b => b.type === "text").map(b => b.text).join(""),
        calls: blocks.filter(b => b.type === "tool_use").map(b => ({ id: b.id, name: b.name, args: b.input || {} }))
    };
};

// tokenParam differs: OpenAI's recent models only accept max_completion_tokens,
// while most OpenAI-compatible servers (OVHcloud, vLLM...) expect max_tokens.
const generateOpenAICompatible = async (provider, baseUrl, tokenParam, { apiKey, model, maxTokens, stop }, messages, tools) => {
    const body = { model, messages: messages.map(openAITurn) };
    if (maxTokens > 0) body[tokenParam] = maxTokens;
    if (tools?.length) body.tools = functionTools(tools);

    const data = await request(provider, `${baseUrl}/chat/completions`, {
        method: "POST",
        headers: jsonHeaders(apiKey),
        body: JSON.stringify(body)
    }, GENERATE_TIMEOUT, stop);
    const message = data.choices?.[0]?.message || {};
    return {
        text: message.content,
        calls: (message.tool_calls || []).filter(c => c.function?.name).map((c, n) => ({
            id: c.id || `call_${n}`, name: c.function.name, args: parseArgs(c.function.arguments)
        }))
    };
};

const generateOllama = async ({ url, model, stop }, messages, tools) => {
    const body = { model, messages: messages.map(ollamaTurn), stream: false };
    if (tools?.length) body.tools = functionTools(tools);
    const data = await request("ollama", `${trimUrl(url, OLLAMA_DEFAULT_URL)}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    }, GENERATE_TIMEOUT, stop);
    return {
        text: data.message?.content,
        calls: (data.message?.tool_calls || []).filter(c => c.function?.name).map((c, n) => ({
            id: `call_${n}`, name: c.function.name, args: parseArgs(c.function.arguments)
        }))
    };
};

// One model turn. config comes from getActiveProviderConfig() in providers.js,
// plus an optional `stop` AbortSignal. With tools, the model may answer with
// calls instead of (or along with) text: returns { text, calls }.
export const fetchTurn = async (config, messages, tools = []) => {
    const { provider } = config;
    if (!PROVIDERS[provider]) throw new QuillError("http", provider, `Unknown provider: ${provider}`);
    if (!PROVIDERS[provider].noKey && !PROVIDERS[provider].keyOptional && !config.apiKey) {
        throw new QuillError("nokey", provider);
    }

    if (provider === "custom") {
        if (!trimUrl(config.url, "")) throw new QuillError("nourl", provider);
        if (!config.model) throw new QuillError("nomodel", provider);
    }

    let turn;
    if (provider === "anthropic") {
        turn = await generateAnthropic(config, messages, tools);
    } else if (provider === "ollama") {
        turn = await generateOllama(config, messages, tools);
    } else if (provider === "ovh") {
        turn = await generateOpenAICompatible("ovh", trimUrl(config.url, OVH_DEFAULT_URL), "max_tokens", config, messages, tools);
    } else if (provider === "custom") {
        turn = await generateOpenAICompatible("custom", trimUrl(config.url, ""), "max_tokens", config, messages, tools);
    } else {
        turn = await generateOpenAICompatible("openai", "https://api.openai.com/v1", "max_completion_tokens", config, messages, tools);
    }

    const text = cleanText(turn.text);
    if (!text && !turn.calls.length) throw new QuillError("empty", provider);
    return { text, calls: turn.calls };
};

// A plain chat turn: the text of the answer.
export const fetchResponse = async (config, messages) => (await fetchTurn(config, messages)).text;

// ============ MODEL LISTS ============
// Each returns [{ id, name }] and throws a QuillError on failure.

const NON_CHAT = /embed|whisper|tts|audio|realtime|transcri|dall-e|image|moderation|guard|rerank|stable-diffusion|bge-|search|instruct$|^babbage|^davinci|sora|codex/i;

const listAnthropic = async ({ apiKey }) => {
    const data = await request("anthropic", "https://api.anthropic.com/v1/models?limit=100", {
        headers: anthropicHeaders(apiKey)
    }, LIST_TIMEOUT);
    return (data.data || []).map(m => ({ id: m.id, name: m.display_name || m.id }));
};

const listOpenAI = async ({ apiKey }) => {
    const data = await request("openai", "https://api.openai.com/v1/models", {
        headers: jsonHeaders(apiKey)
    }, LIST_TIMEOUT);
    return (data.data || [])
        .filter(m => /^(gpt|o\d|chatgpt)/i.test(m.id) && !NON_CHAT.test(m.id))
        .sort((a, b) => (b.created || 0) - (a.created || 0))
        .map(m => ({ id: m.id, name: m.id }));
};

// The OVHcloud catalogue mixes chat, embedding, speech and image models.
// Chat models are the ones that advertise an output token budget.
const listOvh = async ({ apiKey, url }) => {
    const data = await request("ovh", `${trimUrl(url, OVH_DEFAULT_URL)}/models`, {
        headers: jsonHeaders(apiKey)
    }, LIST_TIMEOUT);
    const list = Array.isArray(data) ? data : (data.data || []);
    const hasBudget = list.some(m => typeof m.max_completion_tokens === "number");
    return list
        .filter(m => typeof m.id === "string")
        .filter(m => !/guard|embed|whisper|tts|stable-diffusion|^bge-/i.test(m.id))
        .filter(m => !hasBudget || m.max_completion_tokens > 0)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(m => ({ id: m.id, name: m.owned_by ? `${m.id} · ${m.owned_by}` : m.id }));
};

const listOllama = async ({ url }) => {
    const data = await request("ollama", `${trimUrl(url, OLLAMA_DEFAULT_URL)}/api/tags`, {}, LIST_TIMEOUT);
    return (data.models || []).map(m => ({ id: m.name, name: m.name }));
};

// Unknown server: keep everything that is not obviously a non-chat model.
const listCustom = async ({ apiKey, url }) => {
    const base = trimUrl(url, "");
    if (!base) throw new QuillError("nourl", "custom");
    const data = await request("custom", `${base}/models`, { headers: jsonHeaders(apiKey) }, LIST_TIMEOUT);
    const list = Array.isArray(data) ? data : (data.data || []);
    return list
        .filter(m => typeof m.id === "string")
        .filter(m => !/embed|whisper|tts|rerank|moderation|guard|stable-diffusion|^bge-/i.test(m.id))
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(m => ({ id: m.id, name: m.id }));
};

export const fetchProviderModels = (provider, config) => {
    if (provider === "anthropic") return listAnthropic(config);
    if (provider === "openai") return listOpenAI(config);
    if (provider === "ovh") return listOvh(config);
    if (provider === "custom") return listCustom(config);
    return listOllama(config);
};

// ============ CONNECTION TEST ============
// Resolves with the live model list when credentials work, throws otherwise.

// Model lists are often public (OpenRouter) or missing altogether, so the
// real proof is a 1-token chat call on the chosen model.
const testCustom = async (config) => {
    const base = trimUrl(config.url, "");
    if (!base) throw new QuillError("nourl", "custom");

    let models = [];
    let listError = null;
    try { models = await listCustom(config); } catch (error) { listError = error; }

    const model = config.model || models[0]?.id;
    if (!model) throw listError || new QuillError("nomodel", "custom");

    await request("custom", `${base}/chat/completions`, {
        method: "POST",
        headers: jsonHeaders(config.apiKey),
        body: JSON.stringify({ model, messages: [{ role: "user", content: "Hi" }], max_tokens: 1 })
    }, 30000);
    return models;
};

export const testProvider = async (provider, config) => {
    const def = PROVIDERS[provider];
    if (!def.noKey && !def.keyOptional && !config.apiKey) throw new QuillError("nokey", provider);

    if (provider === "custom") return testCustom(config);

    const models = await fetchProviderModels(provider, config);

    // Chrome sends no Origin header with the GET above, so Ollama answers it even
    // when it blocks extensions. A POST carries it; /api/show does not load the model.
    if (provider === "ollama") {
        try {
            await request("ollama", `${trimUrl(config.url, OLLAMA_DEFAULT_URL)}/api/show`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ model: config.model })
            }, LIST_TIMEOUT);
        } catch (error) {
            // Anything else (model not installed yet...) does not concern the connection.
            if (error.kind === "origin" || error.kind === "signin") throw error;
        }
    }

    // OVHcloud's model list is public, so only a real (1-token) call proves the key.
    if (provider === "ovh" && config.apiKey) {
        const model = models.some(m => m.id === config.model) ? config.model : models[0]?.id;
        if (model) {
            await request("ovh", `${trimUrl(config.url, OVH_DEFAULT_URL)}/chat/completions`, {
                method: "POST",
                headers: jsonHeaders(config.apiKey),
                body: JSON.stringify({ model, messages: [{ role: "user", content: "Hi" }], max_tokens: 1 })
            }, 30000);
        }
    }
    return models;
};
