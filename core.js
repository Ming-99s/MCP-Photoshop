// Tools shared by server.js (stdio) and http-server.js
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { searchImages, downloadImage } from "./web.js";
import { createSvg, searchIcons, getIcon } from "./icons.js";
import { CATEGORIES, findAsset, listTemplates, saveToLibrary } from "./library.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const APP = process.env.PS_APP || "Adobe Photoshop 2027";

// ASCII-only JS literal, so Khmer and other text survives ExtendScript intact
const literal = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g,
    (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

let queue = Promise.resolve(); // Photoshop runs one script at a time

function photoshop(command, args) {
    const job = queue.then(() => new Promise((resolve, reject) => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "psmcp-"));
        const script = path.join(tmp, "run.jsx");
        const out = path.join(tmp, "result.json");
        const preview = path.join(tmp, "preview.jpg");
        fs.writeFileSync(script,
            `$.evalFile(new File(${literal(path.join(DIR, "jsx", "lib.jsx"))}));\n` +
            `$.evalFile(new File(${literal(path.join(DIR, "jsx", "design.jsx"))}));\n` +
            `main(${literal(command)}, ${literal({ ...args, _preview: preview })}, ${literal(out)});\n`);
        const apple = `with timeout of 600 seconds\ntell application ${literal(APP)} to do javascript file ${JSON.stringify(script)}\nend timeout`;
        execFile("osascript", ["-e", apple], { timeout: 610000 }, (err, _o, stderr) => {
            try {
                if (err) throw new Error(stderr || err.message);
                if (!fs.existsSync(out)) throw new Error("Photoshop returned no result (is a dialog open?)");
                const res = JSON.parse(fs.readFileSync(out, "utf8"));
                if (!res.ok) throw new Error(res.error);
                const image = fs.existsSync(preview) ? fs.readFileSync(preview).toString("base64") : null;
                resolve({ data: res.data, image });
            } catch (e) {
                reject(e);
            } finally {
                fs.rmSync(tmp, { recursive: true, force: true });
            }
        });
    }));
    queue = job.catch(() => {});
    return job;
}

const str = (description) => ({ type: "string", description });
const num = (description) => ({ type: "number", description });
const bool = (description) => ({ type: "boolean", description });
const obj = (properties, required = []) => ({ type: "object", properties, required });
const id = num("Layer id from get_document");
const PLAYBOOKS = ["index", "vet", "bus", "island", "promo", "background"];
const category = { type: "string", enum: CATEGORIES };
const require = { type: "array", items: { type: "string", enum: ["headline", "logo", "price", "code"] },
    description: "What this poster must contain. Default: headline and logo. Add price and code for a promotion" };

const style = obj({
    stroke: obj({ color: str("#RRGGBB"), size: num("px"), position: { type: "string", enum: ["outside", "inside", "center"] } }, ["color", "size"]),
    shadow: obj({ color: str("#RRGGBB"), opacity: num("0-100"), distance: num("px"), blur: num("px"), angle: num("degrees") }),
    glow: obj({ color: str("#RRGGBB"), opacity: num("0-100"), blur: num("px") }, ["color"])
});

const layerSpec = obj({
    type: { type: "string", enum: ["rect", "ellipse", "text", "image"] },
    name: str("Unique, descriptive layer name"),
    x: num("Left edge in px (for text with align center/right: the centre/right edge)"),
    y: num("Top edge of the visible layer in px"),
    w: num("rect/ellipse/image: width. text: give it to wrap the text in a box"),
    h: num("rect/ellipse: height. text box: height"),
    fill: str("rect/ellipse colour #RRGGBB"),
    gradient: obj({
        colors: { type: "array", items: str("#RRGGBB"), minItems: 2 },
        angle: num("degrees; 90 = first colour at bottom"),
        fadeOut: bool("Fade the last colour to transparent")
    }, ["colors"]),
    radius: num("rect corner radius px"),
    text: str("Text content; use \\n for line breaks"),
    font: str("PostScript name from find_fonts"),
    size: num("Font size in px"),
    color: str("Text colour #RRGGBB"),
    align: { type: "string", enum: ["left", "center", "right"] },
    leading: num("Line height px"),
    tracking: num("Letter spacing, -100 to 500"),
    path: str("image: absolute path to PNG/JPG/PSD"),
    rotate: num("degrees"),
    opacity: num("0-100"),
    blendMode: str("e.g. multiply, screen, overlay, softlight"),
    clip: bool("Clip to the layer below"),
    removeBackground: bool("image: mask out the background with Select Subject"),
    style
}, ["type", "x", "y"]);

export const tools = [
    ["read_playbook", "Design rules and layout recipes. Read 'index' before designing a poster.",
        obj({ task: { type: "string", enum: PLAYBOOKS } })],
    ["get_document", "Active document size plus every layer (nested) with id, type, bounds, text and font.", obj({})],
    ["view_image", "SEE the current design as an image. Use it after every change that affects the look. The whole view is shrunk to 1200 px, so before saving also zoom in on the text, the logo and cut-out edges: pass a layer id, or x, y, w and h in document px.",
        obj({ id: num("Zoom in on this layer"), x: num("Left px"), y: num("Top px"), w: num("Width px"), h: num("Height px") })],
    ["list_documents", "List open documents.", obj({})],
    ["set_active_document", "Switch to an open document.", obj({ name: str("Document name") }, ["name"])],
    ["open_file", "Open an image or PSD.", obj({ path: str("Absolute path") }, ["path"])],
    ["find_asset", "Search the reusable picture library (real buses, logos, backgrounds, decor) and SEE thumbnails. Always look here first, before searching online.",
        obj({ category, query: str("Words that may be in the file name, e.g. 'phu quoc'") })],
    ["list_assets", "List image/PSD files in a folder, newest first. Use ~/Downloads for images the user just saved.", obj({ folder: str("Folder path") }, ["folder"])],
    ["search_images", "Search free-to-use photos online (Openverse). Returns thumbnails so you can pick the best one, then use download_image.",
        obj({ query: str("Short English words, e.g. 'tour bus road'") }, ["query"])],
    ["download_image", "Download an image link to this Mac. Returns the file path to use in add_layers (type image).",
        obj({ url: str("Direct image link"), name: str("Short file name"), credit: str("Creator and license") }, ["url"])],
    ["import_chat_image", "Import a picture made in ChatGPT, Gemini or another app. Supply an absolute local path or base64 image data. Give a category to keep it in the picture library for later posters.",
        obj({ path: str("Absolute local image path saved by the user or chat client"), base64: str("Base64 PNG/JPG data from the chat-generated image"), mime: str("image/png or image/jpeg"),
            name: str("Short descriptive file name, e.g. phu-quoc-coast-road"), category, credit: str("Creator and license, or the AI tool used") })],
    ["get_brand", "Brand colours, fonts, logo and rules. Read before designing anything.", obj({})],
    ["list_templates", "SEE the designer-made PSD templates with purpose and editable text. They define the house style. Give a name for the full layer list of one template.",
        obj({ name: str("Template file name") })],
    ["fill_template", "Make a new poster from a template copy. Find layer names first (list_templates). Long text shrinks to fit. Images are clipped into the named placeholder layer.",
        obj({ path: str("Template PSD"), name: str("New document name"), texts: obj({}), images: obj({}) }, ["path"])],
    ["check_design", "Check whether the poster is finished (not blank, has its headline, logo, price...) and find overlapping text, edge problems, tiny text and low contrast. Run before saving.", obj({ require })],
    ["arrange", "Align to the canvas, space evenly, or shrink to a width.", obj({
        ids: { type: "array", items: { type: "number" }, minItems: 1 },
        action: { type: "string", enum: ["left", "center", "right", "top", "middle", "bottom", "space_horizontal", "space_vertical", "fit_width"] },
        margin: num("px from the edge"), width: num("for fit_width") }, ["ids", "action"])],
    ["match_photo", "Blend a placed photo into the scene with clipped, editable adjustments and a ground shadow.", obj({
        id, brightness: num("-100 to 100"), contrast: num("-50 to 100"), saturation: num("-100 to 100"),
        warmth: num("-100 cool to 100 warm"), groundShadow: bool("Add a soft shadow under it") }, ["id"])],
    ["resize_design", "Copy the current design to another size (1080x1080 post, 1080x1920 story, 1200x628 banner). Check and fix the result.",
        obj({ width: num("px"), height: num("px"), name: str("Name") }, ["width", "height"])],
    ["search_icons", "Find small interface icons (ticket, map pin, calendar...). Only when the user asks for icons or vector artwork. Never for the bus or other main artwork.",
        obj({ query: str("One English word") }, ["query"])],
    ["get_icon", "Save an icon as SVG in the colour you choose. Returns a path for add_layers (type image).",
        obj({ icon: str("e.g. mdi:bus"), color: str("#RRGGBB") }, ["icon"])],
    ["create_svg", "Save vector artwork as SVG. Only when the user explicitly asks for vector artwork. Never draw buses, people, scenery or logos with it: use find_asset. Returns a path for add_layers (type image). Set width, height and viewBox. No text inside: add text with add_layers so it stays editable.",
        obj({ svg: str("Complete <svg> document"), name: str("Short name") }, ["svg"])],
    ["find_fonts", "Search installed fonts.", obj({ term: str("Part of the name") }, ["term"])],
    ["create_document", "New RGB document.", obj({ width: num("px"), height: num("px"), bg: str("#RRGGBB"), name: str("Name") }, ["width", "height"])],
    ["add_layers", "Add many layers in one call, listed bottom to top. Returns real bounds and any errors. Text stays editable, shapes are vector, images are Smart Objects.",
        obj({ group: str("Optional group name"), layers: { type: "array", items: layerSpec, minItems: 1 } }, ["layers"])],
    ["edit_layer", "Change one layer by id. Only the fields given are changed.", obj({
        id, name: str("New name"), x: num("Left px"), y: num("Top px"), w: num("Target width px, keeps proportions"),
        rotate: num("Rotate by degrees"), opacity: num("0-100"), visible: bool("Show/hide"), blendMode: str("Blend mode"),
        text: str("New text"), font: str("PostScript name"), size: num("px"), color: str("Text colour #RRGGBB"),
        order: { type: "string", enum: ["front", "back", "forward", "backward"] },
        duplicate: bool("Duplicate first, then edit the copy"), delete: bool("Delete the layer")
    }, ["id"])],
    ["set_layer_style", "Stroke, shadow, glow. Replaces ALL existing effects on the layer, so send every effect you want.",
        obj({ id, style }, ["id", "style"])],
    ["remove_background", "Mask out a layer's background with Select Subject (non-destructive).", obj({ id }, ["id"])],
    ["copy_layer_from_psd", "Copy a layer or group from another PSD.", obj({ path: str("Source PSD"), layerName: str("Exact name"), x: num("px"), y: num("px") }, ["path", "layerName"])],
    ["undo", "Undo recent history steps (one tool call is usually one step).", obj({ steps: num("Default 1") })],
    ["save_output", "Save PSD, PNG and/or JPG. Folders are created. Refuses a poster that is blank or lacks a required part.", obj({ require, draft: bool("Save unfinished work anyway, e.g. a background only. Tell the user it is a draft"), psdPath: str("Absolute"), pngPath: str("Absolute"), jpgPath: str("Absolute") })],
    ["run_script", "Run custom ExtendScript (ES3) for anything the other tools cannot do, such as adjustment layers, filters or masks. Use 'return' to send back a string. Never use it to touch files unrelated to the design.",
        obj({ code: str("Function body") }, ["code"])]
].map(([name, description, inputSchema]) => ({ name, description, inputSchema }));

export function createServer() {
    const server = new Server(
        { name: "bookmebus-poster-mcp", version: "11.0.0" },
        {
            capabilities: { tools: {} },
            instructions: "You control Photoshop. Start with get_brand and get_document. Then read_playbook index and look at list_templates to learn the house style. Create a polished poster as raster artwork: use find_asset first, then search_images/download_image. If no background fits, read_playbook background and give the user a prompt to run in ChatGPT or Gemini, then import_chat_image. Never build buses, people, scenery, or logos from shapes. Compose the artwork and image elements first, then add editable text and only essential text panels. Do not use SVG, create_svg, or get_icon unless the user explicitly asks for vector artwork. Never pass a chat sandbox path; save locally or use import_chat_image. Use view_image, critique honestly, refine, zoom in on text and edges, and run check_design before saving. A picture without its headline, logo and offer is not a finished poster."
        }
    );
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
    server.setRequestHandler(CallToolRequestSchema, async (req) => {
        const { name, arguments: args = {} } = req.params;
        try {
            if (!tools.some((t) => t.name === name)) throw new Error("Unknown tool: " + name);
            if (name === "read_playbook") {
                const task = PLAYBOOKS.includes(args.task) ? args.task : "index";
                return { content: [{ type: "text", text: fs.readFileSync(path.join(DIR, "playbooks", task + ".md"), "utf8") }] };
            }
            if (name === "list_assets") {
                const folder = args.folder.replace(/^~(?=$|\/)/, os.homedir());
                const files = fs.readdirSync(folder).filter((f) => /\.(png|jpe?g|webp|psd|tiff?)$/i.test(f))
                    .map((f) => path.join(folder, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
                return { content: [{ type: "text", text: files.join("\n") || "No images found" }] };
            }
            if (name === "search_images") return { content: await searchImages(args) };
            if (name === "download_image") return { content: await downloadImage(args) };
            if (name === "import_chat_image") {
                const dir = process.env.ASSET_DIR || path.join(os.homedir(), "Pictures", "mcp-assets");
                fs.mkdirSync(dir, { recursive: true });
                const safeName = (args.name || "chat-generated").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-|-$/g, "") || "chat-generated";
                let file;
                if (args.path) {
                    file = args.path.replace(/^~(?=$|\/)/, os.homedir());
                    if (!fs.existsSync(file)) throw new Error("Chat image path not found: " + file);
                } else {
                    if (!args.base64) throw new Error("Provide path or base64 for the chat-generated image");
                    const mime = args.mime === "image/jpeg" ? "image/jpeg" : "image/png";
                    const ext = mime === "image/jpeg" ? "jpg" : "png";
                    file = path.join(dir, `${safeName}-${Date.now()}.${ext}`);
                    fs.writeFileSync(file, Buffer.from(args.base64.replace(/^data:[^;]+;base64,/, ""), "base64"));
                }
                if (args.category) file = saveToLibrary(file, args.category, args.name, args.credit);
                return { content: [{ type: "text", text: file }] };
            }
            if (name === "find_asset") return { content: await findAsset(args) };
            if (name === "get_brand") return { content: [{ type: "text", text: fs.readFileSync(path.join(DIR, "brand.json"), "utf8") }] };
            if (name === "list_templates") return { content: await listTemplates(args) };
            if (name === "search_icons") return { content: await searchIcons(args) };
            if (name === "get_icon") return { content: await getIcon(args) };
            if (name === "create_svg") return { content: createSvg(args) };
            const { data, image } = await photoshop(name, args);
            const content = [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data) }];
            if (image) content.push({ type: "image", data: image, mimeType: "image/jpeg" });
            return { content };
        } catch (e) {
            return { content: [{ type: "text", text: "ERROR: " + e.message }], isError: true };
        }
    });
    return server;
}
