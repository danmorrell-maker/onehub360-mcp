#!/usr/bin/env node
import { OH360Client, OH360Error } from "./client.js";

async function main() {
  const baseUrl = process.env.OH360_BASE_URL || "https://onehub360.com";
  const apiKey = process.env.OH360_API_KEY || "";
  const defaultBusinessId = process.env.OH360_DEFAULT_BUSINESS_ID || undefined;

  if (!apiKey) {
    console.error("OH360_API_KEY is required for smoke test");
    process.exit(2);
  }

  const client = new OH360Client({ baseUrl, apiKey, defaultBusinessId });

  const checks: Array<[string, () => Promise<unknown>]> = [
    ["GET /api/v1/contacts (perPage=1)", () => client.get("/api/v1/contacts", client.withBusinessId({ perPage: 1 }))],
    ["GET /api/v1/deals (perPage=1)", () => client.get("/api/v1/deals", client.withBusinessId({ perPage: 1 }))],
    ["GET /api/v1/tasks (perPage=1)", () => client.get("/api/v1/tasks", client.withBusinessId({ perPage: 1 }))],
  ];

  let ok = 0;
  let fail = 0;
  for (const [label, fn] of checks) {
    try {
      const result = await fn();
      const obj = result as { data?: unknown[]; meta?: { total?: number } } | undefined;
      const summary =
        obj && Array.isArray(obj.data)
          ? `data=${obj.data.length}, total=${obj.meta?.total ?? "?"}`
          : JSON.stringify(result).slice(0, 100);
      console.log(`OK   ${label}  →  ${summary}`);
      ok++;
    } catch (err) {
      const msg = err instanceof OH360Error ? `${err.status} ${err.message}` : (err as Error).message;
      console.log(`FAIL ${label}  →  ${msg}`);
      fail++;
    }
  }

  console.log(`\n${ok}/${checks.length} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main();
