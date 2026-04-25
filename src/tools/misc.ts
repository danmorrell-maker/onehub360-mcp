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
        version: "0.3.0",
        scope: "read + narrow write (contacts, deals, tasks)",
        readTools: [
          "oh360_whoami",
          "oh360_search_contacts",
          "oh360_get_contact",
          "oh360_list_deals",
          "oh360_get_deal",
          "oh360_list_tasks",
          "oh360_get_task",
          "oh360_list_proposals",
          "oh360_get_proposal",
          "oh360_list_invoices",
          "oh360_get_invoice",
          "oh360_list_email_threads",
          "oh360_get_email_thread",
          "oh360_list_chats",
          "oh360_get_chat_messages",
          "oh360_list_businesses",
          "oh360_get_tenant",
          "oh360_dashboard_stats",
          "oh360_global_search",
        ],
        writeTools: [
          "oh360_create_contact",
          "oh360_update_contact",
          "oh360_delete_contact (DESTRUCTIVE — requires confirm:true)",
          "oh360_create_deal",
          "oh360_move_deal",
          "oh360_create_task",
          "oh360_complete_task",
        ],
        notes: [
          "v0.3 adds 7 narrow write tools wrapping existing v1 mutation routes. Mutations require Growth plan or higher.",
          "Destructive actions refuse without confirm:true.",
          "Audit log + idempotency support land in sub-phase B (planned).",
          "Send/reply tools (proposals/invoices/inbox/calls) need new OH360 routes — also sub-phase B.",
        ],
      });
    }
  );
}
