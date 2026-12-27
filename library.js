// The reusable picture library and the template catalogue, both with thumbnails
import { execFile } from "child_process";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { promisify } from "util";
import { readPsd } from "./psd.js";

const run = promisify(execFile);
const DIR = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES = path.join(DIR, "templates");
const LIBRARY = process.env.LIBRARY_DIR || path.join(DIR, "..", "assets");
const THUMBS = path.join(os.tmpdir(), "bookmebus-thumbs");
export const CATEGORIES = ["buses", "logos", "backgrounds", "decor"];
const IMAGE = /\.(png|jpe?g|webp|psd|tiff?)$/i;

const expand = (p) => p.replace(/^~(?=$|\/)/, os.homedir());

// Small JPG made by the macOS tool sips, kept until the picture changes
async function thumbnail(file) {
    try {
        fs.mkdirSync(THUMBS, { recursive: true });
        const key = crypto.createHash("sha1").update(file + fs.statSync(file).mtimeMs).digest("hex");
        const out = path.join(THUMBS, key + ".jpg");
        if (!fs.existsSync(out))
            await run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "60", "-Z", "320", file, "--out", out], { timeout: 60000 });
        return { type: "image", data: fs.readFileSync(out).toString("base64"), mimeType: "image/jpeg" };
    } catch {
        return null; // a missing thumbnail is not fatal
    }
}

async function facts(file) {
    try {
        const { stdout } = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", "-g", "hasAlpha", file], { timeout: 30000 });
        const get = (k) => (stdout.match(new RegExp(k + ": (\\S+)")) || [])[1];
        return `${get("pixelWidth")}x${get("pixelHeight")}${get("hasAlpha") === "yes" ? ", has transparency" : ", no transparency"}`;
    } catch {
        return "size unknown";
    }
}

export async function findAsset({ category, query }) {
    const words = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    const found = [];
    for (const c of category ? [category] : CATEGORIES) {
        if (!CATEGORIES.includes(c)) throw new Error("Category must be one of: " + CATEGORIES.join(", "));
        const dir = path.join(LIBRARY, c);
        if (!fs.existsSync(dir)) continue;
        for (const f of fs.readdirSync(dir).filter((f) => IMAGE.test(f) && !f.startsWith(".")))
            found.push({ c, f, file: path.join(dir, f), hits: words.filter((w) => f.toLowerCase().includes(w)).length });
    }
    if (!found.length) return [{ type: "text", text: `No pictures in the library${category ? " under " + category : ""} yet (${LIBRARY}). For a background, read_playbook 'background'. For a bus or logo, ask the user for the real file.` }];
    // Names may not match the words used, so without a match show everything
    const matches = found.filter((x) => x.hits), list = (matches.length ? matches : found).sort((a, b) => b.hits - a.hits);
    const content = [{ type: "text", text: `${matches.length || !words.length ? "" : "Nothing is named like that. Showing what there is. "}${list.length} picture(s)${list.length > 12 ? ", first 12 shown" : ""}` }];
    for (const x of list.slice(0, 12)) {
        content.push({ type: "text", text: `${x.c}: ${x.file} (${await facts(x.file)})` });
        const t = await thumbnail(x.file);
        if (t) content.push(t);
    }
    return content;
}

// Copies a picture into the library, so the next poster can use it too
export function saveToLibrary(file, category, name, credit) {
    if (!CATEGORIES.includes(category)) throw new Error("Category must be one of: " + CATEGORIES.join(", "));
    const from = expand(file);
    if (!IMAGE.test(from)) throw new Error("Not a picture file: " + from);
    const dir = path.join(LIBRARY, category), ext = path.extname(from).toLowerCase();
    fs.mkdirSync(dir, { recursive: true });
    const base = String(name || path.basename(from, path.extname(from))).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "picture";
    let to = path.join(dir, base + ext);
    for (let i = 2; fs.existsSync(to); i++) to = path.join(dir, `${base}-${i}${ext}`);
    fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
    if (credit) fs.appendFileSync(path.join(LIBRARY, "credits.txt"), `${category}/${path.basename(to)} | ${credit}\n`);
    return to;
}

export async function listTemplates({ name } = {}) {
    const files = fs.readdirSync(TEMPLATES).filter((f) => /\.psd$/i.test(f) && (!name || f === name || f === name + ".psd"));
    if (!files.length) return [{ type: "text", text: (name ? "No template named " + name + " in " : "No templates yet. Put PSDs in ") + TEMPLATES }];
    let catalog = {};
    try { catalog = JSON.parse(fs.readFileSync(path.join(TEMPLATES, "catalog.json"), "utf8")); } catch {}
    const content = [];
    for (const f of files) {
        const file = path.join(TEMPLATES, f), info = catalog[f] || {}, lines = [file];
        if (info.purpose) lines.push("Purpose: " + info.purpose);
        try {
            const { width, height, layers } = readPsd(file), shown = layers.filter((l) => l.visible);
            const texts = shown.filter((l) => l.type === "text" && l.name.trim()).map((l) => l.name);
            lines.push(`Size: ${width}x${height}`);
            lines.push(texts.length
                ? "Live text layers (usable in fill_template texts; other text in the picture is artwork): " + texts.map((t) => JSON.stringify(t)).join(", ")
                : "No live text: every word is artwork. Do NOT use fill_template texts. Use it as a style reference, or take parts with copy_layer_from_psd.");
            if (name) lines.push("All visible layers, top to bottom:", ...shown.filter((l) => l.type !== "group").map((l) =>
                `- ${JSON.stringify(l.name)} ${l.type} x${l.box.x} y${l.box.y} ${l.box.w}x${l.box.h}`));
        } catch (e) { lines.push("Layers could not be read: " + e.message); }
        content.push({ type: "text", text: lines.join("\n") });
        const t = await thumbnail(file);
        if (t) content.push(t);
    }
    return content;
}
