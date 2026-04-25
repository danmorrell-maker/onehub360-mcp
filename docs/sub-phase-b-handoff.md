# Sub-Phase B Handoff — v1.0 / Hosted Remote MCP

**Status as of 2026-04-25 (end of day):** v0.3 shipped. 26 tools (19 read + 7 narrow write) live on Dan's Mac via stdio. Mutations verified end-to-end on prod. Customer-facing surface still v0.2 (read preview).

This doc captures everything sub-phase B needs to pick up. Read it cold and you should be able to start coding within 15 minutes.

---

## Scope of sub-phase B

Three buckets, in priority order. Each can ship independently — no need to do all three in one cycle.

### Bucket 1: Send/reply mutation routes (OH360 + MCP)

Add the destructive customer-facing actions that v0.3 deliberately skipped:

| Route | New OH360 file | MCP tool | Confirm flag |
|---|---|---|---|
| `POST /api/v1/proposals/[id]/send` | new | `oh360_send_proposal` | required |
| `POST /api/v1/invoices/[id]/send` | new | `oh360_send_invoice` | required |
| `POST /api/v1/inbox/conversations/[id]/reply` | new | `oh360_reply_to_email` | required |
| `POST /api/v1/calls` | new | `oh360_log_call` | not destructive — skip |

**OH360 implementation pattern:** wrap the existing v0 send/reply handlers. The v0 routes are session-only; new v1 routes call `requireApiAuth({readOnly:false})`, then delegate to the same internal logic.

**MCP confirm-flag pattern (already proven in v0.3 with `oh360_delete_contact`):**

```ts
server.tool("oh360_send_proposal", "...", {
  id: z.string(),
  confirm: z.literal(true).describe("..."),
}, async ({ id, confirm }) => {
  if (confirm !== true) {
    return asErrorResult(new Error("Refusing to send without confirm:true. Re-call with confirm:true."));
  }
  // ... POST
});
```

**Estimated effort:** ~1 day for all four (plus one OH360 deploy).

### Bucket 2: AuditEvent + Idempotency-Key

#### AuditEvent

Add to `prisma/schema.prisma`:

```prisma
model ApiAuditEvent {
  id           String   @id @default(cuid())
  tenantId     String
  businessId   String?
  apiKeyId     String?
  userId       String?
  method       String   // "POST", "PATCH", "DELETE"
  path         String   // e.g. "/api/v1/contacts/cmoet..."
  toolName     String?  // e.g. "oh360_create_contact" — only set when called via MCP
  args         String?  // JSON-encoded payload (redact sensitive fields)
  status       Int
  errorCode    String?
  errorMessage String?
  durationMs   Int?
  createdAt    DateTime @default(now())

  @@index([tenantId, createdAt])
  @@index([apiKeyId, createdAt])
  @@index([businessId, createdAt])
}
```

After deploy, run `docker exec onehub360-prod npx prisma db push --accept-data-loss` per CLAUDE.md.

**Helper at `lib/api-audit.ts`:**

```ts
export async function recordAuditEvent(
  auth: ApiAuthResult,
  request: NextRequest,
  result: { status: number; errorMessage?: string },
  startedAt: number,
  toolName?: string
) {
  const url = new URL(request.url);
  await prisma.apiAuditEvent.create({
    data: {
      tenantId: auth.tenantId,
      businessId: auth.businessId,
      apiKeyId: auth.apiKeyId,
      userId: auth.userId,
      method: request.method,
      path: url.pathname,
      toolName: request.headers.get("x-mcp-tool") || null,
      args: /* redacted JSON of request body */,
      status: result.status,
      errorMessage: result.errorMessage,
      durationMs: Date.now() - startedAt,
    },
  });
}
```

Wire into every mutation route. Lightweight — single insert, async, doesn't block the response.

**MCP side:** add `X-MCP-Tool` header in `OH360Client.request()` so audit rows can attribute calls to specific tools (vs raw API).

#### Idempotency-Key

Add to `lib/api-auth-dual.ts` (or a new middleware file):

```ts
// Cache: { idempotencyKey: { status, body, expires } }
// Cache key: hash(apiKeyId + idempotencyKey)
// TTL: 24 hours
// Backed by: Tenant.settings.idempotency JSON, OR a new IdempotencyCache table
```

For mutation routes: read `Idempotency-Key` header. If present, check cache. If hit, return cached response. If miss, run the mutation, cache the response keyed by the header.

**MCP side:** auto-generate a UUID idempotency key for every write tool call (or accept one as an optional argument).

**Estimated effort:** ~2 days (audit ~0.5d, idempotency ~1d, integration testing ~0.5d).

### Bucket 3: Remote MCP at mcp.onehub360.com

Customer-facing. Biggest piece.

#### DNS + cert

- Add `mcp.onehub360.com` A record pointing to `50.62.182.183` (same VPS).
- cPanel-managed cert via Let's Encrypt — should auto-issue once DNS resolves.
- Apache vhost config to route `mcp.onehub360.com` → `127.0.0.1:3801` (the same Next.js process), with the `/mcp` prefix stripped.

#### Server side

Two new routes in OH360:

```
GET  /mcp/sse        # SSE stream: server → client events
POST /mcp/messages   # client → server JSON-RPC
```

Implementation: thin Next.js handler wrapping `@modelcontextprotocol/sdk/server/sse.js`. Auth via `requireApiAuth(...)` on the initial GET — once the SSE connection is established, subsequent messages inherit that auth.

**Tool registry**: dynamically built per request based on `auth.planTier` and `auth.businessId`. Filter `tools/list` so customers only see what their plan allows. Free tier sees nothing (already 403'd at auth). Starter sees reads only. Growth+ sees reads + non-destructive writes. Pro+ sees everything including destructive (delete_contact, etc).

#### Customer UX

`/settings/api-keys` page additions:

1. New section header: **"Connect to Claude or ChatGPT"**
2. "Generate MCP key" button (mints a new key, displays once)
3. Inline JSON snippet ready to paste:
   ```json
   {
     "mcpServers": {
       "onehub360": {
         "url": "https://mcp.onehub360.com/sse",
         "headers": { "Authorization": "Bearer nhk_<KEY>" }
       }
     }
   }
   ```
4. "Copy snippet" button
5. Sidebar showing tools available for current plan (filtered list)
6. Link to `/developers/mcp` (already live)

#### Marketing page updates

When v1.0 ships:
- Promote the Remote MCP card on `/developers/mcp` from "Coming with v1.0" to live
- Update `/pricing` to add MCP rows back to tier features (but only for plans that actually get it)
- Update `/developers` MCP card from "Developer preview" to a confidence-tier badge

**Estimated effort:** ~1 week (DNS + cert ~0.5d, server ~2d, UX ~2d, docs/marketing ~0.5d, integration testing ~1d).

---

## Architecture decisions already made

These should NOT be revisited unless there's a strong reason:

1. **API key auth, not OAuth.** Customers mint keys in the dashboard. OAuth deferred to v1.1+ if a third-party app marketplace materializes.
2. **Tenant isolation hard-bound to API key.** A key can NEVER read or write outside its bound businessId. Server-side enforcement at `lib/api-auth-dual.ts:56-61` and `app/api/v1/utils.ts:resolveBusinessId`. Already verified — even if a tool passes a different businessId in the request, it's silently coerced back to the key's bound business.
3. **Confirm-flag pattern for destructive actions.** Proven in v0.3 with `oh360_delete_contact`. The MCP tool refuses without a literal `confirm:true`, returning an error before any HTTP roundtrip. Mirror this for `send_proposal`, `send_invoice`, `reply_to_email`.
4. **Narrow input schemas.** `move_deal` only exposes stageId/value/contactId (not title, not metadata). `complete_task` only exposes status. Don't add fields just because the underlying PATCH route supports them.
5. **Stable response envelope:** every v1 route returns `{ data, meta, error }`. Don't break this.

---

## Pre-flight checklist before any deploy

1. `git fetch --all && git rebase origin/main`
2. Read `.claude/DEPLOY-COORDINATION.md` — claim the lock if free, or wait if claimed
3. `next build` (production) — confirm exit 0 + new routes registered
4. If schema changed: deploy first, then `docker exec onehub360-prod npx prisma db push --accept-data-loss`
5. Smoke-test at least one mutation per category (contact/deal/task/proposal/invoice/inbox) with a throwaway target
6. Append to deploy log in `.claude/DEPLOY-COORDINATION.md`
7. Release the lock

## Files to read first

- `/Users/hal/oh360-mcp/src/client.ts` — HTTP wrapper (post/patch/delete added in v0.3)
- `/Users/hal/oh360-mcp/src/tools/contacts.ts` — confirm-flag pattern reference (lines around `oh360_delete_contact`)
- `/Users/hal/clawd/oh360/lib/api-auth-dual.ts` — auth gate including plan tier check
- `/Users/hal/clawd/oh360/app/api/v1/utils.ts` — pagination, rate limit, businessId resolution helpers
- `/Users/hal/clawd/oh360/.claude/DEPLOY-COORDINATION.md` — multi-agent deploy lock
- `/Users/hal/oh360-mcp/docs/master-overview.md` — phase history
- `/Users/hal/oh360-mcp/docs/prd.md` — original v1.0 spec (some details superseded by v0.3 actuals)

## Active session

The Phase 3a session is winding down at end-of-day 2026-04-25. Sub-phase B can start in any future session. Both Dan and codex have visibility into this handoff.
