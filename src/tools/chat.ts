import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerChatTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_chats",
    "List OH360 live-chat conversations (visitor sessions). Hits /api/v1/chat/conversations. Excludes archived by default.",
    {
      status: z.string().optional().describe("e.g. 'open', 'closed', 'archived'"),
      archived: z.boolean().optional().describe("Set true to include archived conversations"),
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
      businessId: z.string().optional(),
    },
    async ({ status, archived, page, perPage, businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/chat/conversations",
          client.withBusinessId(
            { status, archived: archived ? "true" : undefined, page, perPage: perPage ?? 25 },
            businessId
          )
        );
        return asTextResult(data, { maxStringLen: 1500 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_get_chat_messages",
    "Fetch messages in a single chat conversation, ordered chronologically. Read-only — does NOT mark messages as read. Hits /api/v1/chat/conversations/[id]/messages.",
    {
      id: z.string().describe("Chat conversation id"),
      includeNotes: z.boolean().optional().describe("Include internal agent-only notes"),
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
    },
    async ({ id, includeNotes, page, perPage }) => {
      try {
        const data = await client.get(
          `/api/v1/chat/conversations/${encodeURIComponent(id)}/messages`,
          {
            includeNotes: includeNotes ? "true" : undefined,
            page,
            perPage: perPage ?? 50,
          }
        );
        return asTextResult(data, { maxStringLen: 4000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
