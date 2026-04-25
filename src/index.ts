#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { OH360Client } from "./client.js";
import { registerContactTools } from "./tools/contacts.js";
import { registerDealTools } from "./tools/deals.js";
import { registerTaskTools } from "./tools/tasks.js";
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
    { name: "oh360", version: "0.1.0" },
    {
      instructions:
        "Read-only access to the OneHub360 SaaS platform: contacts, deals, tasks (v0.1). " +
        "All tools default to the configured businessId; pass `businessId` to override. " +
        "This server does not perform any writes. Start with `oh360_whoami` to confirm config.",
    }
  );

  registerWhoamiTool(server, client);
  registerContactTools(server, client);
  registerDealTools(server, client);
  registerTaskTools(server, client);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(
    `[oh360-mcp] connected (baseUrl=${config.baseUrl}, defaultBusinessId=${config.defaultBusinessId ?? "—"})\n`
  );
}

main().catch((err) => {
  process.stderr.write(
    `[oh360-mcp] fatal: ${err instanceof Error ? err.stack || err.message : String(err)}\n`
  );
  process.exit(1);
});
