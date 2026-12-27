// Ready-made icons (Iconify) and custom SVG artwork, saved as files Photoshop can place
import fs from "fs";
import os from "os";
import path from "path";

const DIR = process.env.ASSET_DIR || path.join(os.homedir(), "Pictures", "mcp-assets");
const API = "https://api.iconify.design";
// Sets with permissive licences: Lucide (ISC), Tabler and Phosphor (MIT), Material Design Icons (Apache 2.0)
const SETS = ["lucide", "tabler", "ph", "mdi"];

function save(svg, name) {
    if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg)) throw new Error("Not an SVG: it must start with <svg");
    if (/<script|<foreignObject|<!ENTITY|(href\s*=\s*|url\()\s*["']?(?!#|data:)/i.test(svg))
        throw new Error("Scripts and outside links are not allowed in SVG");
    fs.mkdirSync(DIR, { recursive: true });
    const file = path.join(DIR, `${String(name || "art").replace(/[^\w-]+/g, "_").slice(0, 50)}-${Date.now()}.svg`);
    fs.writeFileSync(file, svg);
    return [{ type: "text", text: file + "\nPlace it with add_layers: type image, this path, and w for the size." }];
}

export const createSvg = ({ svg, name }) => save(svg, name);

async function get(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error("Iconify: HTTP " + res.status);
    return res;
}

export async function searchIcons({ query }) {
    const url = `${API}/search?${new URLSearchParams({ query, prefixes: SETS.join(","), limit: "40" })}`;
    const { icons = [] } = await (await get(url)).json();
    return [{ type: "text", text: icons.join("\n") || "No icons found. Try one simple English word." }];
}

export async function getIcon({ icon, color = "#FFFFFF" }) {
    const [set, name] = String(icon).split(":");
    if (!SETS.includes(set) || !/^[a-z0-9-]+$/.test(name || "")) throw new Error("Use a name from search_icons, e.g. mdi:bus");
    const svg = await (await get(`${API}/${set}/${name}.svg?${new URLSearchParams({ color, height: "1024" })}`)).text();
    return save(svg, name);
}
