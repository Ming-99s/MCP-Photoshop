# BookMeBus MCP v11 (macOS + Photoshop)

1. Back up your old folder. Unzip this one, then run `npm install` inside it.
2. In Claude Desktop: Settings > Developer > Edit Config:

    {"mcpServers":{"bookmebus":{"command":"node","args":["/Users/Ming/PSD/MCP/bookmebus-mcp/server.js"]}}}

3. Quit and reopen Claude Desktop, open Photoshop, then ask: "What's in my document? Show me."

HTTP clients: `node http-server.js` (http://127.0.0.1:3001/mcp, local only).
Another Photoshop version: set the env var PS_APP to its exact app name.
Khmer text: use a Khmer font and, if clusters look broken, choose Type > Language Options > Middle Eastern and South Asian features.
`run_script` lets the AI run any Photoshop script, which can also read and write files.
Keep tool approval on for it, or delete it from core.js if you don't want that.

## Online images
search_images uses Openverse (CC0, public domain, CC BY). Downloads go to ~/Pictures/mcp-assets
(change with ASSET_DIR). CC BY photos need a credit: see credits.txt there, and check the source page.

## Picture library
Put reusable pictures in /Users/Ming/PSD/MCP/assets (change with LIBRARY_DIR): buses, logos, backgrounds, decor.
Use clear names such as vet-bus.png: `find_asset` searches file names and shows thumbnails.

## New backgrounds, no API key needed
Ask for a poster. If no background fits, the AI gives you a prompt for ChatGPT or Gemini. Save the picture to Downloads
and say so: `import_chat_image` files it in the library for later posters too.

## Designer tools
- brand.json: colours, fonts (PostScript names), logos. Add your contacts.
- templates/: see templates/README.md.
- `check_design` and `save_output` refuse a blank poster or one without a headline and logo. `draft: true` saves anyway.
- `view_image` can zoom in on a layer or an area.
