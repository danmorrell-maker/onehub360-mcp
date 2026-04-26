import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerProposalTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_proposals",
    "List OH360 proposals (lite metadata: status, sent/viewed timestamps, version). Hits /api/v1/proposals. Excludes proposals stuck in 'generating' with no content.",
    {
      dealId: z.string().optional().describe("Filter by deal id"),
      status: z.string().optional().describe("e.g. 'draft', 'ready', 'sent', 'viewed', 'accepted', 'rejected'"),
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
      businessId: z.string().optional(),
    },
    async ({ dealId, status, page, perPage, businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/proposals",
          client.withBusinessId({ dealId, status, page, perPage: perPage ?? 25 }, businessId)
        );
        return asTextResult(data, { maxStringLen: 1000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_get_proposal",
    "Fetch a single proposal with full sections (parsed JSON), HTML, cover email, and linked contact/deal. Strings >6KB are truncated.",
    {
      id: z.string().describe("Proposal id"),
    },
    async ({ id }) => {
      try {
        const data = await client.get(`/api/v1/proposals/${encodeURIComponent(id)}`);
        return asTextResult(data, { maxStringLen: 6000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
