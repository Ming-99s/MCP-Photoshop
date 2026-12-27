// Find free-to-use photos online and download them for Photoshop
import dns from "dns/promises";
import fs from "fs";
import net from "net";
import os from "os";
import path from "path";

const DIR = process.env.ASSET_DIR || path.join(os.homedir(), "Pictures", "mcp-assets");
const HEADERS = { "User-Agent": "bookmebus-mcp/9.1" };
const MAX = 25 * 1024 * 1024;

const isPrivate = (ip) => net.isIPv4(ip)
    ? /^(0|10|127)\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip)
    : !/^[23]/.test(ip); // IPv6: public addresses only

// Returns the file type from its first bytes, so web pages are never saved as pictures
function kind(b) {
    if (b[0] === 0xff && b[1] === 0xd8) return "jpg";
    if (b.subarray(1, 4).toString() === "PNG") return "png";
    if (b.subarray(8, 12).toString() === "WEBP") return "webp";
    return null;
}

async function getImage(url) {
    for (let hop = 0; hop < 5; hop++) {
        const u = new URL(url);
        if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only http/https links");
        const addresses = await dns.lookup(u.hostname.replace(/^\[|\]$/g, ""), { all: true });
        if (addresses.some((a) => isPrivate(a.address))) throw new Error("Local network addresses are blocked");
        const res = await fetch(u, { headers: HEADERS, redirect: "manual", signal: AbortSignal.timeout(30000) });
        if (res.status >= 300 && res.status < 400) { url = new URL(res.headers.get("location"), u).href; continue; }
        if (!res.ok) throw new Error("Download failed: HTTP " + res.status);
        const chunks = [];
        let size = 0;
        for await (const chunk of res.body) {
            size += chunk.length;
            if (size > MAX) throw new Error("Image is over 25 MB");
            chunks.push(chunk);
        }
        const data = Buffer.concat(chunks);
        const ext = kind(data);
        if (!ext) throw new Error("That link is not a JPG, PNG or WEBP image");
        return { data, ext };
    }
    throw new Error("Too many redirects");
}

export async function searchImages({ query }) {
    const api = new URL("https://api.openverse.org/v1/images/");
    // CC0, public domain and CC BY: allow commercial use and editing
    api.search = new URLSearchParams({ q: query, license: "cc0,pdm,by", page_size: "6" });
    const res = await fetch(api, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error("Openverse search failed: HTTP " + res.status + (res.status === 429 ? " (rate limit, try later)" : ""));
    const { results = [] } = await res.json();
    if (!results.length) return [{ type: "text", text: "No images found. Try simpler English words." }];
    const content = [];
    for (const [i, r] of results.entries()) {
        content.push({ type: "text", text: `${i + 1}. ${r.title || "Untitled"} | ${r.width}x${r.height} | license ${r.license} | by ${r.creator || "unknown"}\nurl: ${r.url}\nsource: ${r.foreign_landing_url}` });
        try {
            const t = await getImage(r.thumbnail);
            content.push({ type: "image", data: t.data.toString("base64"), mimeType: "image/" + (t.ext === "jpg" ? "jpeg" : t.ext) });
        } catch {} // a missing thumbnail is not fatal
    }
    return content;
}

export async function downloadImage({ url, name, credit }) {
    const { data, ext } = await getImage(url);
    fs.mkdirSync(DIR, { recursive: true });
    const base = String(name || "image").replace(/[^\w-]+/g, "_").slice(0, 60);
    const file = path.join(DIR, `${base}-${Date.now()}.${ext}`);
    fs.writeFileSync(file, data);
    fs.appendFileSync(path.join(DIR, "credits.txt"), `${path.basename(file)} | ${url} | ${credit || "license unknown"}\n`);
    return [{ type: "text", text: file }];
}
