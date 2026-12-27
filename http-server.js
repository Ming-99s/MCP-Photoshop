import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./core.js";

const app = express();
app.use(express.json({ limit: "25mb" }));

// Allow local + Cloudflare quick tunnel hosts
const local = /^(localhost|127\.0\.0\.1)(:\d+)?$|\.trycloudflare\.com$/;
// Allow Claude Chat origins (plus direct/tunnel)
const allowedOrigin = /^https:\/\/(claude\.ai|.*\.claude\.ai|.*\.trycloudflare\.com)$/;

app.post("/mcp", async (req, res) => {
    const hostOk = local.test(req.headers.host || "");
    const origin = req.headers.origin;
    const originOk = !origin || allowedOrigin.test(origin);
    if (!hostOk || !originOk) return res.status(403).end();

    // MCP Streamable HTTP requires both content types
    const accept = req.headers.accept || "";
    if (!accept.includes("application/json")) {
        req.headers.accept = "application/json, text/event-stream";
    } else if (!accept.includes("text/event-stream")) {
        req.headers.accept = accept + ", text/event-stream";
    }

    const server = createServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
});

app.get("/health", (_, res) => res.send("OK"));
app.listen(3001, "127.0.0.1", () => console.log("MCP on http://127.0.0.1:3001/mcp"));
