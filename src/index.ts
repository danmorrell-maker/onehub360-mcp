#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { OH360Client } from "./client.js";
import { registerContactTools } from "./tools/contacts.js";
import { registerDealTools } from "./tools/deals.js";
import { registerTaskTools } from "./tools/tasks.js";
import { registerProposalTools } from "./tools/proposals.js";
import { registerInvoiceTools } from "./tools/invoices.js";
import { registerInboxTools } from "./tools/inbox.js";
import { registerChatTools } from "./tools/chat.js";
import { registerAccountTools } from "./tools/account.js";
import { registerWhoamiTool } from "./tools/misc.js";

function readConfig() {
  const baseUrl = process.env.OH360_BASE_URL || "https://onehub360.com";
  const apiKey = process.env.OH360_API_KEY || "";
  const defaultBusinessId = process.env.OH360_DEFAULT_BUSINESS_ID || undefined;
  if (!apiKey) {
    process.stderr.write(
      "[oh360-mcp] WARNING: OH360_API_KEY is not set. All tool calls will return 401 until you configure it.\n"
    );
  }
  return { baseUrl, apiKey, defaultBusinessId };
}

async function main() {
  const config = readConfig();
  const client = new OH360Client(config);

  const server = new McpServer(
    { name: "oh360", version: "0.3.0" },
    {
      instructions:
        "OneHub360 MCP — 19 read tools + 7 write tools for contacts, deals, tasks (proposals/invoices/inbox/chat are read-only at v0.3). " +
        "All tools default to the configured businessId; pass `businessId` to override (server enforces tenant isolation). " +
        "Mutations require Growth plan or higher and respect server-side rate limits. " +
        "Destructive actions (oh360_delete_contact) require explicit confirm:true. " +
        "Start with `oh360_whoami` to confirm config.",
    }
  );

  registerWhoamiTool(server, client);
  registerContactTools(server, client);
  registerDealTools(server, client);
  registerTaskTools(server, client);
  registerProposalTools(server, client);
  registerInvoiceTools(server, client);
  registerInboxTools(server, client);
  registerChatTools(server, client);
  registerAccountTools(server, client);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(
    `[oh360-mcp] connected v0.3.0 (baseUrl=${config.baseUrl}, defaultBusinessId=${config.defaultBusinessId ?? "—"})\n`
  );
}

main().catch((err) => {
  process.stderr.write(
    `[oh360-mcp] fatal: ${err instanceof Error ? err.stack || err.message : String(err)}\n`
  );
  process.exit(1);
});
