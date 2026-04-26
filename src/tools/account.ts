import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerAccountTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_businesses",
    "List businesses the API key / user can access in the current tenant. Hits /api/v1/businesses.",
    {},
    async () => {
      try {
        const data = await client.get("/api/v1/businesses");
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_get_tenant",
    "Fetch tenant info: plan, subscription status, branding, custom domain. Hits /api/v1/tenant.",
    {},
    async () => {
      try {
        const data = await client.get("/api/v1/tenant");
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_dashboard_stats",
    "Compute aggregate metrics for a business: totals (contacts/deals), pipeline value (raw + weighted), revenue this/last month, pending+overdue tasks, today's appointments. Hits /api/v1/dashboard/stats.",
    {
      businessId: z.string().optional(),
    },
    async ({ businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/dashboard/stats",
          client.withBusinessId({}, businessId)
        );
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_global_search",
    "Cross-object text search across contacts, businesses, deals, tasks, and inbox conversations. Hits /api/v1/search.",
    {
      q: z.string().min(2).describe("Search query (minimum 2 chars)"),
      type: z.enum(["contact", "business", "deal", "task", "conversation"]).optional(),
      limit: z.coerce.number().int().min(1).max(25).optional().describe("Max results per object type (default 5)"),
    },
    async ({ q, type, limit }) => {
      try {
        const data = await client.get("/api/v1/search", { q, type, limit });
        return asTextResult(data, { maxStringLen: 2000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
