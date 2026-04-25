import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerDealTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_deals",
    "List OH360 pipeline deals. Hits /api/v1/deals.",
    {
      stageId: z.string().optional().describe("Filter by pipeline stage id"),
      page: z.number().int().min(1).optional(),
      perPage: z.number().int().min(1).max(100).optional(),
      businessId: z.string().optional(),
    },
    async ({ stageId, page, perPage, businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/deals",
          client.withBusinessId({ stageId, page, perPage: perPage ?? 25 }, businessId)
        );
        return asTextResult(data, { maxStringLen: 1200 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_get_deal",
    "Fetch a single deal by id. Hits /api/v1/deals/[id].",
    {
      id: z.string().describe("Deal id"),
    },
    async ({ id }) => {
      try {
        const data = await client.get(`/api/v1/deals/${encodeURIComponent(id)}`);
        return asTextResult(data, { maxStringLen: 3000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
