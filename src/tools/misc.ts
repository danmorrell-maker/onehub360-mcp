import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult } from "../format.js";

export function registerMiscTools(_server: McpServer, _client: OH360Client) {
  // intentionally empty — placeholder for v0.2 (proposals, invoices, inbox, chat, etc.)
}

export function registerWhoamiTool(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_whoami",
    "Diagnostic: returns the configured base URL, default businessId, and an API key fingerprint. Use this first to confirm the MCP is wired up.",
    {},
    async () => {
      const apiKey = process.env.OH360_API_KEY ?? "";
      const keyHint = apiKey
        ? `${apiKey.slice(0, 8)}…${apiKey.slice(-4)} (${apiKey.length} chars)`
        : "MISSING";
      return asTextResult({
        baseUrl: process.env.OH360_BASE_URL ?? "https://onehub360.com",
        defaultBusinessId: client.defaultBusinessId ?? null,
        apiKeyFingerprint: keyHint,
        version: "0.1.0",
        scope: "read-only",
        availableTools: [
          "oh360_whoami",
          "oh360_search_contacts",
          "oh360_get_contact",
          "oh360_list_deals",
          "oh360_get_deal",
          "oh360_list_tasks",
          "oh360_get_task",
        ],
        notes: [
          "v0.1 ships against /api/v1/* (contacts, deals, tasks).",
          "v0.2 will add proposals, invoices, inbox, chat, dashboard, search once OH360 exposes those over the dual-auth wrapper.",
        ],
      });
    }
  );
}
