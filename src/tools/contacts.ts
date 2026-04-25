import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerContactTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_search_contacts",
    "Search OH360 contacts by name, email, phone, or company. Hits /api/v1/contacts (paginated, rate-limited per plan).",
    {
      search: z.string().optional().describe("Free-text search across name/email/phone/company"),
      page: z.number().int().min(1).optional(),
      perPage: z.number().int().min(1).max(100).optional(),
      businessId: z.string().optional().describe(`Override default businessId (default: ${client.defaultBusinessId ?? "—"})`),
    },
    async ({ search, page, perPage, businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/contacts",
          client.withBusinessId({ search, page, perPage: perPage ?? 25 }, businessId)
        );
        return asTextResult(data, { maxStringLen: 1500 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_get_contact",
    "Fetch a single OH360 contact by id. Hits /api/v1/contacts/[id].",
    {
      id: z.string().describe("Contact id"),
    },
    async ({ id }) => {
      try {
        const data = await client.get(`/api/v1/contacts/${encodeURIComponent(id)}`);
        return asTextResult(data, { maxStringLen: 4000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
