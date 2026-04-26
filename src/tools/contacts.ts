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
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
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

  server.tool(
    "oh360_create_contact",
    "Create a new OH360 contact in the active business. POSTs /api/v1/contacts. Requires Growth plan or higher.",
    {
      name: z.string().min(1).describe("Contact display name (required)"),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      company: z.string().optional(),
      tags: z.array(z.string()).optional(),
      businessId: z.string().optional(),
    },
    async ({ name, email, phone, company, tags, businessId }) => {
      try {
        const data = await client.post(
          "/api/v1/contacts",
          { name, email, phone, company, tags },
          client.withBusinessId({}, businessId)
        );
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_update_contact",
    "Update an existing OH360 contact's mutable fields. PATCHes /api/v1/contacts/[id]. Only the fields you pass are changed.",
    {
      id: z.string().describe("Contact id"),
      name: z.string().min(1).optional(),
      email: z.string().email().optional(),
      phone: z.string().optional(),
      company: z.string().optional(),
      tags: z.array(z.string()).optional(),
    },
    async ({ id, ...fields }) => {
      const body = Object.fromEntries(
        Object.entries(fields).filter(([, v]) => v !== undefined)
      );
      if (Object.keys(body).length === 0) {
        return asErrorResult(new Error("Provide at least one field to update"));
      }
      try {
        const data = await client.patch(
          `/api/v1/contacts/${encodeURIComponent(id)}`,
          body
        );
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_delete_contact",
    "Permanently delete an OH360 contact. DESTRUCTIVE — requires explicit `confirm: true` (without it the call refuses with no side effects).",
    {
      id: z.string().describe("Contact id"),
      confirm: z.literal(true).describe("Must be exactly `true` to actually delete. Anything else and the tool refuses."),
    },
    async ({ id, confirm }) => {
      if (confirm !== true) {
        return asErrorResult(
          new Error("Refusing to delete without explicit confirm:true. Re-call with confirm:true to proceed.")
        );
      }
      try {
        const data = await client.delete(
          `/api/v1/contacts/${encodeURIComponent(id)}`
        );
        return asTextResult({ deleted: id, server_response: data });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
