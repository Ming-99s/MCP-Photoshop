# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

An MCP server that lets an AI client design BookMeBus travel posters (Khmer and English) in the locally installed Adobe Photoshop. macOS only. Plain JavaScript ES modules, no build step.

## Commands

```bash
npm install
node server.js         # stdio server (what Claude Desktop launches)
node http-server.js    # Streamable HTTP on http://127.0.0.1:3001/mcp, plus /health
node --check core.js   # syntax check; there is no linter or test suite (`npm test` is a stub that fails)
```

Call one tool from the shell without an MCP client (`get_brand` does not need Photoshop):

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"t","version":"0"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_brand","arguments":{}}}' | node server.js
```

Environment variables: `PS_APP` (exact Photoshop app name, default `Adobe Photoshop 2027`) and `ASSET_DIR` (downloads and generated SVGs, default `~/Pictures/mcp-assets`) and `LIBRARY_DIR` (reusable pictures, default `../assets`).

After changing JS modules, restart the MCP client or server. `jsx/`, `playbooks/` and `brand.json` are read on every call, so changes there apply immediately.

## Architecture

`server.js` and `http-server.js` are thin transports around `createServer()` in `core.js`, which holds every tool schema and the dispatcher. The HTTP server is stateless: it creates a new server per request.

Tools take one of two paths in the `CallToolRequestSchema` handler:

1. **Node-side tools** (`read_playbook`, `find_asset`, `list_templates`, `search_images`, `get_brand`...) are handled by explicit `if (name === ...)` branches, some using `web.js` (Openverse search, image download), `icons.js` (Iconify, SVG saving) and `library.js` (picture library, template catalogue; thumbnails come from macOS `sips`). `psd.js` reads layer names straight from PSD files, so listing templates does not open Photoshop.
2. **Everything else falls through to `photoshop(name, args)`**, which writes a temporary `run.jsx`, runs it through `osascript` (`do javascript file`), and reads back a `result.json`. The script loads `jsx/lib.jsx`, then `jsx/design.jsx`, then calls `main(command, args, outPath)`, which looks up `COMMANDS[command]`. Calls are queued because Photoshop runs one script at a time.

To add a Photoshop tool, add its schema to `tools` in `core.js` and a function with the same name to `COMMANDS` (core operations in `lib.jsx`, higher-level design helpers in `design.jsx`). If it makes several edits to the current document, also add it to the `oneStep` list in `main()` so that one `undo` reverts the whole call.

### ExtendScript constraints (`jsx/`)

- ES3 only: no `let`/`const`, arrow functions or `JSON`. Use the `toJSON` helper in `lib.jsx`.
- Non-ASCII text must reach Photoshop as `\u` escapes, or Khmer is corrupted. `literal()` in `core.js` does this for arguments.
- The API works in pixels, but text sizes are set in points: convert with `doc.resolution / 72`. `main()` sets ruler and type units and restores them afterwards.
- `add_layers` and `fill_template` collect errors per item and still return success, so check the returned `error`/`errors` fields.
- `view_image` returns its picture by writing to `args._preview`, a path that `photoshop()` injects.

### Design guidance lives in several places

What the client AI is told about designing is spread over the `instructions` string and tool descriptions in `core.js`, `playbooks/*.md` and `brand.json`. Keep them consistent when changing a rule. The current rule is artwork first: raster photos or AI images, no SVG or icon tools unless the user explicitly asks for vector artwork, and never buses, people or logos faked from shapes.

A new playbook needs its name in `PLAYBOOKS` in `core.js`. A new template needs a purpose in `templates/catalog.json`.

`fill_template` finds layers by exact name, so PSDs in `templates/` need descriptive names for the layers that change (e.g. headline, price, date, photo).

`save_output` runs `finishCheck` (`design.jsx`) and refuses a blank poster or one missing a required part, unless `draft` is set. Artwork that is not live text is recognised by layer name (headline, logo, price, code), so layer naming matters.

Most templates have no visible live text: their words are smart objects or pixels, which `fill_template` cannot change. `list_templates` reports this per file.

The playbooks and `brand.json` hardcode absolute paths under `/Users/Ming/PSD/MCP/` (`output/` for finished work, `assets/` for logos).

## Security-relevant behaviour

- `run_script` executes arbitrary ExtendScript, which can read and write files. The README advises keeping tool approval on for it, or removing it.
- `http-server.js` binds to localhost but accepts `*.trycloudflare.com` hosts and has no authentication, so tunnelling it exposes every tool, including `run_script`, to anyone with the URL.
- `web.js` blocks private network addresses on every redirect hop, caps downloads at 25 MB and checks file types by magic bytes. `icons.js` rejects SVGs with scripts or external links. Preserve these checks when editing.
