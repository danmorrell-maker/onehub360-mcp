import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OH360Client } from "../client.js";
import { asTextResult, asErrorResult } from "../format.js";

export function registerTaskTools(server: McpServer, client: OH360Client) {
  server.tool(
    "oh360_list_tasks",
    "List OH360 tasks/reminders. Hits /api/v1/tasks.",
    {
      status: z.string().optional().describe("e.g. 'pending', 'done'"),
      assignee: z.string().optional(),
      page: z.coerce.number().int().min(1).optional(),
      perPage: z.coerce.number().int().min(1).max(100).optional(),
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

  server.tool(
    "oh360_get_task",
    "Fetch a single task by id. Hits /api/v1/tasks/[id].",
    {
      id: z.string().describe("Task id"),
    },
    async ({ id }) => {
      try {
        const data = await client.get(`/api/v1/tasks/${encodeURIComponent(id)}`);
        return asTextResult(data, { maxStringLen: 3000 });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_create_task",
    "Create a new task. POSTs /api/v1/tasks.",
    {
      title: z.string().min(1).describe("Task title"),
      description: z.string().optional(),
      dueDate: z.string().optional().describe("ISO timestamp"),
      priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
      assigneeId: z.string().optional().describe("User id of assignee"),
      businessId: z.string().optional(),
    },
    async ({ title, description, dueDate, priority, assigneeId, businessId }) => {
      try {
        const data = await client.post(
          "/api/v1/tasks",
          { title, description, dueDate, priority, assigneeId },
          client.withBusinessId({}, businessId)
        );
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_complete_task",
    "Mark a task complete (or set any status). Narrow PATCH on /api/v1/tasks/[id] — exposes only `status` (no other field changes).",
    {
      id: z.string().describe("Task id"),
      status: z.enum(["pending", "in_progress", "done", "cancelled"]).default("done"),
    },
    async ({ id, status }) => {
      try {
        const data = await client.patch(
          `/api/v1/tasks/${encodeURIComponent(id)}`,
          { status }
        );
        return asTextResult(data);
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );

  server.tool(
    "oh360_delete_task",
    "Permanently delete a task. DESTRUCTIVE — requires explicit `confirm: true`. Without it the call refuses with no side effects.",
    {
      id: z.string().describe("Task id"),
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
          `/api/v1/tasks/${encodeURIComponent(id)}`
        );
        return asTextResult({ deleted: id, server_response: data });
      } catch (err) {
        return asErrorResult(err);
      }
    }
  );
}
