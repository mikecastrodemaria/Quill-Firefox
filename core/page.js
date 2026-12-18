// Quill Firefox - reading the active tab (title, URL, text, selection).

// Firefox never lets extensions script its own pages, the add-ons site or PDF.js.
const RESTRICTED = /^(about|moz-extension|resource|chrome|view-source|jar|data|blob):/i;
const STORES = /^https:\/\/(addons\.mozilla\.org|accounts-static\.cdn\.mozilla\.net|accounts\.firefox\.com)\//i;
const PDF = /\.pdf([?#]|$)/i;

export const getActiveTab = async () => {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    return tab || null;
};

export const isRestricted = (url) => !url || RESTRICTED.test(url) || STORES.test(url) || PDF.test(url);

export const hostOf = (url) => {
    try { return new URL(url).hostname || url; } catch { return url || ""; }
};

// Runs inside the web page: keep it self-contained (no closures).
// It only reads: the page's DOM is never modified.
function quillExtract(maxChars) {
    const clean = (s) => String(s || "").replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    const selection = clean(window.getSelection ? window.getSelection().toString() : "");

    // Parts of a page that are not its content.
    const NOISE = "nav,footer,aside,script,style,noscript,template,svg,canvas,iframe,object,embed,dialog,select,button," +
        "[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[role=search],[role=dialog],[role=alertdialog]," +
        "[aria-hidden=true],[hidden]";
    const NOISE_NAME = /(^|[\s_-])(cookies?|consent|gdpr|newsletter|advert\w*|sponsor\w*|breadcrumbs?|share|sharing|social)([\s_-]|$)/i;
    const isNoise = (el, root) => {
        if (el === root) return false;
        if (el.matches(NOISE)) return true;
        // The site header, but not the header of an article.
        if (el.localName === "header" && !el.closest("article, main, [role=main]")) return true;
        const name = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
        return name.length > 1 && NOISE_NAME.test(name);
    };

    // Text of a subtree, as light Markdown, skipping noise and hidden elements.
    const textOf = (root) => {
        const out = [];
        let breaks = 2;     // line breaks already at the end of the output
        const brk = (n) => { for (; breaks < n; breaks++) out.push("\n"); };
        const walk = (node, pre) => {
            if (node.nodeType === 3) {
                const value = pre ? node.nodeValue : node.nodeValue.replace(/\s+/g, " ");
                // White space between two blocks is layout, not content.
                if (!value.trim() && breaks) return;
                out.push(value);
                breaks = 0;
                return;
            }
            if (node.nodeType !== 1) return;
            const tag = node.localName;
            if (tag === "br") { out.push("\n"); breaks++; return; }
            if (isNoise(node, root)) return;
            const style = getComputedStyle(node);
            if (style.display === "none" || style.visibility === "hidden") return;
            const display = style.display;
            const block = !display.startsWith("inline") && display !== "contents";
            const cell = display === "table-cell";
            const heading = /^h[1-6]$/.test(tag);

            const gap = heading || tag === "p" ? 2 : 1;
            if (block && !cell) brk(gap);
            if (heading) { out.push(`${"#".repeat(Number(tag[1]))} `); breaks = 0; }
            else if (tag === "li") { out.push("- "); breaks = 0; }
            const keep = pre || tag === "pre" || tag === "textarea";
            for (const child of (node.shadowRoot || node).childNodes) walk(child, keep);
            if (cell) { out.push(" | "); breaks = 0; }
            else if (block) brk(gap);
        };
        walk(root, false);
        return clean(out.join("").replace(/ \| *(?=\n|$)/g, ""));
    };

    // Main content: <main>, else an article that carries most of the articles' text
    // (a list of cards must not be reduced to its first card), else the body.
    const pickRoot = () => {
        for (const sel of ["main", "[role=main]"]) {
            const el = document.querySelector(sel);
            if (el && el.innerText.trim().length > 500) return el;
        }
        const articles = [...document.querySelectorAll("article")]
            .filter(a => !a.parentElement.closest("article"))
            .map(el => ({ el, size: el.innerText.trim().length }))
            .sort((a, b) => b.size - a.size);
        const total = articles.reduce((sum, a) => sum + a.size, 0);
        if (articles.length && articles[0].size > 500 && articles[0].size >= total / 2) return articles[0].el;
        return document.body;
    };

    let text = "";
    if (document.body) {
        const raw = clean(document.body.innerText);
        try { text = textOf(pickRoot()); } catch { text = ""; }
        // Unusual markup (an app whose content sits in an <aside>...): keep the plain text.
        if (text.length < 200 && raw.length > text.length * 3) text = raw;
    }

    const meta = document.querySelector('meta[name="description"], meta[property="og:description"]');
    const limit = maxChars > 0 ? maxChars : 20000;
    return {
        title: document.title,
        url: location.href,
        lang: document.documentElement.lang || "",
        description: meta ? clean(meta.content) : "",
        selection: selection.slice(0, limit),
        text: text.slice(0, limit),
        chars: text.length,
        truncated: text.length > limit
    };
}

// Throws an Error with .kind = "restricted" | "permission".
export const readPage = async (tab, maxChars) => {
    if (!tab || isRestricted(tab.url)) {
        const err = new Error("restricted"); err.kind = "restricted"; throw err;
    }
    try {
        const [result] = await browser.scripting.executeScript({
            target: { tabId: tab.id },
            func: quillExtract,
            args: [maxChars]
        });
        return result.result;
    } catch (error) {
        console.warn("Quill: page read failed", error);
        const err = new Error(error.message);
        err.kind = /cannot access|permission|host/i.test(error.message) ? "permission" : "restricted";
        throw err;
    }
};

export const requestPageAccess = () => browser.permissions.request({ origins: ["<all_urls>"] });

// The block attached to a user message.
export const formatPage = (page, { withText = true } = {}) => {
    const attrs = `url="${page.url}" title="${String(page.title).replace(/"/g, "'")}"`;
    const parts = [];
    if (page.description) parts.push(`Description: ${page.description}`);
    if (withText) parts.push(page.text + (page.truncated ? "\n[…truncated]" : ""));
    return `<page ${attrs}>\n${parts.join("\n\n")}\n</page>`;
};

// Rough size of a text for the model: about 4 characters per token.
export const estimateTokens = (text) => Math.ceil(String(text || "").length / 4);

export const formatTokens = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));
