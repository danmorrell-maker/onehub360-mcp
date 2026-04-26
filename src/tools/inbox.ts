import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerInboxTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_email_threads",
    "List OH360 inbox conversations (email/SMS/call) with last-message preview. Hits /api/v1/inbox/conversations.",
    {
      status: z.enum(["waiting", "active", "closed"]).optional(),
      channel: z.string().optional().describe("e.g. 'email', 'sms', 'call'"),
      contactId: z.string().optional(),
      q: z.string().optional().describe("Search across subject, contact name/email/phone"),
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
      businessId: z.string().optional(),
    },
    async ({ status, channel, contactId, q, page, perPage, businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/inbox/conversations",
          client.withBusinessId(
            { status, channel, contactId, q, page, perPage: perPage ?? 25 },
            businessId
          )
        );
        return asTextResult(data, { maxStringLen: 1200 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_get_email_thread",
    "Fetch all messages in an inbox conversation thread, ordered chronologically. Hits /api/v1/inbox/conversations/[id]/messages.",
    {
      id: z.string().describe("Conversation id"),
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
    },
    async ({ id, page, perPage }) => {
      try {
        const data = await client.get(
          `/api/v1/inbox/conversations/${encodeURIComponent(id)}/messages`,
          { page, perPage: perPage ?? 50 }
        );
        return asTextResult(data, { maxStringLen: 6000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
