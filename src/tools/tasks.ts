import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerTaskTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_tasks",
    "List OH360 tasks/reminders. Hits /api/v1/tasks.",
    {
      status: z.string().optional().describe("e.g. 'open', 'done'"),
      assignee: z.string().optional(),
      page: z.number().int().min(1).optional(),
      perPage: z.number().int().min(1).max(100).optional(),
      businessId: z.string().optional(),
    },
    async ({ status, assignee, page, perPage, businessId }) => {
      try {
        const data = await client.get(
          "/api/v1/tasks",
          client.withBusinessId({ status, assignee, page, perPage: perPage ?? 25 }, businessId)
        );
        return asTextResult(data, { maxStringLen: 1500 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  // NOTE: /api/v1/tasks/[id] only exposes PATCH (no GET) in OH360 today.
  // Re-add `oh360_get_task` once OH360 ships a GET handler — tracked in v0.2 PRD.
}
