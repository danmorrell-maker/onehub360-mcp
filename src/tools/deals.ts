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
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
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

  server.tool(
    "oh360_create_deal",
    "Create a new pipeline deal. POSTs /api/v1/deals. Requires an existing contact id.",
    {
      title: z.string().min(1).describe("Deal title"),
      contactId: z.string().describe("Linked contact id (must exist in same tenant + business)"),
      value: z.coerce.number().nonnegative().optional().describe("Deal value in dollars"),
      stageId: z.string().optional().describe("Pipeline stage id (defaults to 'new')"),
      businessId: z.string().optional(),
    },
    async ({ title, contactId, value, stageId, businessId }) => {
      try {
        const data = await client.post(
          "/api/v1/deals",
          { title, contactId, value, stageId },
          client.withBusinessId({}, businessId)
        );
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_move_deal",
    "Move a deal to a new stage, change its value, or reassign its contact. Narrow PATCH on /api/v1/deals/[id] — only stageId/value/contactId are exposed (no title, no metadata).",
    {
      id: z.string().describe("Deal id"),
      stageId: z.string().optional().describe("New pipeline stage id"),
      value: z.coerce.number().nonnegative().optional().describe("New deal value"),
      contactId: z.string().optional().describe("Reassign to a different contact (must exist in same tenant + business)"),
    },
    async ({ id, stageId, value, contactId }) => {
      const body: Record<string, unknown> = {};
      if (stageId !== undefined) body.stageId = stageId;
      if (value !== undefined) body.value = value;
      if (contactId !== undefined) body.contactId = contactId;
      if (Object.keys(body).length === 0) {
        return asErrorResult(new Error("Provide at least one of: stageId, value, contactId"));
      }
      try {
        const data = await client.patch(
          `/api/v1/deals/${encodeURIComponent(id)}`,
          body
        );
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
