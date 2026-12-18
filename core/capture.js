// Quill - screenshot of the visible part of the active tab, for vision models.
// The capture is taken by the browser itself: nothing is injected into the page.

const MAX_SIDE = 1568;      // beyond this, providers downscale anyway
const JPEG_QUALITY = 0.9;

// Needs activeTab or site access, like reading the page. Rejects otherwise.
export const captureTab = (windowId) => browser.tabs.captureVisibleTab(windowId, { format: "png" });

const loadImage = (url) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = url;
});

// crop: { x, y, w, h } as fractions (0..1) of the capture, or null for all of it.
// Returns { mediaType, data } with base64 data, ready for the API layer.
export const toAttachment = async (dataUrl, crop = null) => {
    const img = await loadImage(dataUrl);
    const area = crop || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.round(area.x * img.naturalWidth);
    const sy = Math.round(area.y * img.naturalHeight);
    const sw = Math.max(1, Math.round(area.w * img.naturalWidth));
    const sh = Math.max(1, Math.round(area.h * img.naturalHeight));
    const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    return { mediaType: "image/jpeg", data: out.slice(out.indexOf(",") + 1), width: canvas.width, height: canvas.height };
};

export const imageUrl = (image) => `data:${image.mediaType};base64,${image.data}`;
