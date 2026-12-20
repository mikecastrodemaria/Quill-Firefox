// Quill - working with several tabs at once.
// Shared as-is by Quill-Chrome and Quill-Firefox (uses `browser.*`, see compat.js).
// Nothing here reads a page by itself: the panel decides when, after the user picked the tabs.

import { isRestricted, readPage } from './page.js';

export const MAX_PAGES = 10;

// Why a tab cannot be picked: "" (it can), "unreadable" or "asleep".
export const tabBlock = (tab) => {
    if (!tab || isRestricted(tab.url)) return "unreadable";
    if (tab.discarded) return "asleep";      // unloaded by the browser: reading it would reload it
    return "";
};

// The tabs of the window the panel belongs to, in tab-strip order.
// The tab group a tab belongs to, or null. Browsers without tab groups leave
// groupId undefined, and an ungrouped tab carries -1.
export const groupOf = (tab) => (tab && typeof tab.groupId === "number" && tab.groupId >= 0 ? tab.groupId : null);

// The readable tabs that share the group of the given tab, in tab-strip order.
export const groupTabs = (tabs, tab) => {
    const group = groupOf(tab);
    return group === null ? [] : tabs.filter(other => groupOf(other) === group && !tabBlock(other));
};

export const listWindowTabs = async () => {
    const tabs = await browser.tabs.query({ currentWindow: true });
    return tabs.sort((a, b) => a.index - b.index);
};

// Up to three pages get the full size set in the settings; beyond that the same
// total is shared, so ten tabs do not cost ten times more than three.
export const perPageChars = (maxChars, count) =>
    count <= 3 ? maxChars : Math.max(2000, Math.floor(maxChars * 3 / count));

// Reads the given tabs. Returns { pages, denied, failed }: the pages that could be
// read (in the order given), and how many were refused for lack of site access or
// failed for another reason.
export const readTabs = async (tabs, maxChars) => {
    const limit = perPageChars(maxChars, tabs.length);
    const results = await Promise.allSettled(tabs.map(tab => readPage(tab, limit)));
    const pages = results.filter(r => r.status === "fulfilled").map(r => r.value);
    const errors = results.filter(r => r.status === "rejected").map(r => r.reason);
    const denied = errors.filter(e => e?.kind === "permission").length;
    return { pages, denied, failed: errors.length - denied };
};
