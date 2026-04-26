import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerInvoiceTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_invoices",
    "List OH360 invoices, optionally filtered by status or contact. Hits /api/v1/invoices.",
    {
      status: z.string().optional().describe("e.g. 'draft', 'sent', 'paid', 'partial', 'overdue', 'cancelled'"),
      contactId: z.string().optional(),
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
      businessId: z.string().optional(),
    },
    async ({ status, contactId, page, perPage, businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/invoices",
          client.withBusinessId({ status, contactId, page, perPage: perPage ?? 25 }, businessId)
        );
        return asTextResult(data, { maxStringLen: 1500 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_get_invoice",
    "Fetch a single invoice with line items, payments, and linked contact/deal. Hits /api/v1/invoices/[id].",
    {
      id: z.string().describe("Invoice id"),
    },
    async ({ id }) => {
      try {
        const data = await client.get(`/api/v1/invoices/${encodeURIComponent(id)}`);
        return asTextResult(data, { maxStringLen: 4000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
