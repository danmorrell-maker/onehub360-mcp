# OH360 MCP — Tech Spec

Implementation-level detail for what was built (Phase 1) and what's planned (Phases 2 + 3). Companion to the Master Overview and PRD.

---

## Phase 1 — v0.1 (built)

### Architecture

```
┌──────────────┐     stdio JSON-RPC     ┌─────────────────────┐
│ Claude Code  │  ─────────────────▶   │  scripts/run-mcp.sh │
│ (or Desktop) │                        │  • read keychain     │
└──────────────┘                        │  • exec node         │
                                        └──────────┬───────────┘
                                                   │
                                        ┌──────────▼───────────┐
                                        │  dist/index.js       │
                                        │  • McpServer (stdio) │
                                        │  • registers 19 tools│
                                        └──────────┬───────────┘
                                                   │ HTTPS
                                                   │ Authorization: Bearer nhk_*
                                                   ▼
                                        https://onehub360.com
                                        /api/v1/contacts
                                        /api/v1/deals
                                        /api/v1/tasks
                                              │
                                              ▼
                                        SQLite at /opt/onehub360/data/prod.db
                                        (tenant + businessId scoped)
```

### Code layout

```
oh360-mcp/
  package.json
  tsconfig.json
  src/
    index.ts          # entry — McpServer + StdioServerTransport
    client.ts         # OH360Client (Bearer auth, businessId default, fetch wrapper, OH360Error)
    format.ts         # response shaping — clampDeep + asTextResult + asErrorResult
    smoke.ts          # standalone smoke test (npm run smoke)
    tools/
      contacts.ts     # oh360_search_contacts, oh360_get_contact
      deals.ts        # oh360_list_deals, oh360_get_deal
      tasks.ts        # oh360_list_tasks (oh360_get_task held — OH360 has no GET on /api/v1/tasks/[id])
      misc.ts         # oh360_whoami (diagnostic)
  scripts/
    run-mcp.sh             # wrapper — keychain → env → exec node
    mint-api-key.sh        # generate raw key, hash on Mac, send hash-only to VPS
    mint-api-key-helper.js # runs in container — appends to Business.settings.api.keys
  dist/                # compiled output (gitignored)
  docs/
    master-overview.md
    prd.md
    tech-spec.md       # (this file)
```

### Auth model

- Single `Bearer nhk_*` API key, format and validation match existing OH360 (`lib/api-key-auth.ts`, `lib/api-key-cache.ts`).
- Key is generated on the **Mac**, never on the VPS. The VPS only ever sees the SHA-256 hash + metadata (label, prefix, last4, createdAt).
- Raw key is stored in macOS keychain: `service=openclaw, account=OH360_API_KEY`.
- `scripts/run-mcp.sh` reads keychain at process-start and passes the key via env. The MCP process never reads the keychain itself.
- No `.env` file with the key. `.env.example` exists for reference only and contains a placeholder.
- Rotation: `scripts/mint-api-key.sh` overwrites the keychain entry. Old key remains active in OH360 until explicitly revoked via UI or the helper script.

### Tenant scoping

- Default `businessId` = `cml5w9hq30022kivpldimz44l` (Acoustic Sound Panels) is stored in keychain alongside the key.
- `OH360Client.withBusinessId()` injects `?businessId=...` into every list query unless the tool caller passes an override.
- The OH360 v1 routes themselves enforce isolation server-side via `resolveBusinessId(auth, url)` + `where: { tenantId, businessId }` in Prisma queries. The MCP cannot bypass this; the client-side default is convenience, not security.

### Response shaping

- `format.clampDeep()` walks the response tree and truncates any string > N chars (default 4000). Keeps Claude's context predictable.
- All tool results are returned as a single `text` content block. Long arrays are not paginated client-side — the MCP relies on OH360's `?perPage` for that.
- Errors are returned as `isError: true` content with the OH360 status code + body, so Claude can surface them clearly.

### MCP SDK

- `@modelcontextprotocol/sdk` ^1.0.4
- High-level `McpServer` API (registers tools with Zod schemas, automatic JSON-Schema generation)
- `StdioServerTransport` — Claude Code launches `run-mcp.sh` as a subprocess and pipes JSON-RPC over stdin/stdout
- Server announces protocol `2024-11-05`

### Verified behavior (smoke + e2e)

```
$ claude mcp list
oh360: /Users/hal/oh360-mcp/scripts/run-mcp.sh  - ✓ Connected

$ npm run smoke
OK   GET /api/v1/contacts (perPage=1)  →  data=1, total=13662
OK   GET /api/v1/deals (perPage=1)     →  data=1, total=3551
OK   GET /api/v1/tasks (perPage=1)     →  data=0, total=0
3/3 passed, 0 failed
```

End-to-end JSON-RPC pipe test confirmed `tools/list`, `oh360_whoami`, and `oh360_search_contacts` all return correct envelopes through the wrapper.

---

## Phase 2 — v0.2 (planned)

### OH360 API extensions

12 new files under `app/api/v1/*`, each ~40-60 lines, mirroring the existing v1 contacts/deals/tasks pattern. Specifically:

```ts
// Template — every new v1 read route looks like this.
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireApiAuth } from '@/lib/api-auth-dual'
import {
  attachRateLimitHeaders, buildMeta, createErrorResponse,
  enforceRateLimit, parsePagination, resolveBusinessId,
} from '@/app/api/v1/utils'

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth(request, { readOnly: true })
  if (auth instanceof NextResponse) return auth

  const rateLimit = enforceRateLimit(auth)
  if (rateLimit.response) return rateLimit.response

  const url = new URL(request.url)
  const businessId = resolveBusinessId(auth, url, rateLimit.headers)
  if (businessId instanceof NextResponse) return businessId

  const { page, perPage } = parsePagination(url)
  const where = { tenantId: auth.tenantId, businessId, /* + filters */ }

  const [data, total] = await Promise.all([
    prisma.<model>.findMany({ where, /* select, orderBy */, skip:(page-1)*perPage, take:perPage }),
    prisma.<model>.count({ where }),
  ])

  const response = NextResponse.json({ data, meta: buildMeta(total, page, perPage), error: null })
  attachRateLimitHeaders(response, rateLimit.headers)
  return response
}
```

For `[id]` routes, the `where` adds `id: params.id` and the response is `data: <single>` instead of an array.

### Deploy

Standard OH360 deploy via the source-first pipeline (per OH360 CLAUDE.md):

```bash
# on Dan's machine
git push  # to /opt/.git remote (post-receive hook checks out to /opt)

# on VPS — needs explicit Dan approval per OH360 deploy lockdown
cd /opt && docker build -t oh360 .
docker rm -f onehub360-prod && docker run -d ...  (full command in OH360 CLAUDE.md)
docker exec onehub360-prod npx prisma db push --accept-data-loss  # only if schema changed
docker system prune -f  # always
```

No schema changes expected for v0.2. The new routes read existing models.

### MCP tool additions

12 new tool definitions in `src/tools/`, one file per resource group. Pattern is identical to v0.1.

### Testing

- Add `tests/v1-readonly.spec.ts` running against a staging key (separate Business in OH360 with seeded test data).
- Each new route tested for: 200 with valid key, 401 with no key, 401 with wrong key, 403 with key from a different tenant, 200 response shape matches `{ data, meta, error }`, no side effects (verified by snapshotting the row's `updatedAt` before and after the GET).
- MCP-side tests added to `scripts/mint-api-key-helper.js` test harness.

### Estimated cost

~1.5 days engineering. Most time in the integration test suite. Deploy is one cycle.

---

## Phase 3 — v1.0 (planned)

### Remote MCP transport

Two routes added to OH360:

```
GET  /mcp/sse           # SSE stream — server-to-client events
POST /mcp/messages      # client-to-server JSON-RPC
```

Implementation: a thin Next.js handler that wraps `@modelcontextprotocol/sdk/server/sse.js` with the existing `requireApiAuth` middleware, routes JSON-RPC into the same tool registry the stdio server uses.

Key insight: the MCP tool *implementations* are environment-agnostic — they call OH360 HTTPs endpoints with a Bearer token. The same code runs in stdio (Dan's local) or SSE (customer remote) by swapping the transport.

### Tool gating per plan tier

```ts
// Conceptual — lives in lib/mcp-tool-registry.ts
const TOOLS_BY_TIER: Record<PlanId, ToolName[]> = {
  free:       [],                      // no API at all (already enforced upstream)
  starter:    [...READ_TOOLS],
  growth:     [...READ_TOOLS, ...NON_DESTRUCTIVE_WRITE_TOOLS],
  pro:        [...READ_TOOLS, ...ALL_WRITE_TOOLS],
  enterprise: [...READ_TOOLS, ...ALL_WRITE_TOOLS, ...ADMIN_TOOLS],
}
```

The remote MCP's `tools/list` response is filtered by the calling key's plan tier. Calls to ungated tools return a `403 PLAN_UPGRADE_REQUIRED` error.

### Mutation safety

Every mutation tool follows three rules:

1. **Narrow input.** Only the fields the agent should be able to change are accepted. No generic patch.
2. **Idempotency.** `Idempotency-Key` header dedupes retries within 24h.
3. **Confirm flag for destructive/send actions.** Without `confirm:true`, returns a preview payload + 202 status. The agent must explicitly confirm.

### Audit log

```prisma
model AuditEvent {
  id           String   @id @default(cuid())
  tenantId     String
  businessId   String
  apiKeyId     String?
  userId       String?
  tool         String      // e.g. "oh360_send_proposal"
  args         String      // JSON
  status       Int
  errorMessage String?
  createdAt    DateTime @default(now())

  @@index([tenantId, createdAt])
  @@index([apiKeyId, createdAt])
}
```

Inserted on every MCP mutation. Surfaced in `/settings/audit` (existing surface, just gets new rows).

### Customer onboarding

`/settings/api-keys` page gains a new section:

- **"Connect to Claude" card** — visible to growth-plan-or-higher customers.
- Button: "Generate MCP key" → mints a key (existing endpoint), shows it once, displays a JSON snippet ready to paste into Claude Desktop's MCP config:
  ```json
  {
    "mcpServers": {
      "onehub360": {
        "url": "https://mcp.onehub360.com/sse",
        "headers": { "Authorization": "Bearer nhk_..." }
      }
    }
  }
  ```
- Side panel: "Available tools" list, filtered by plan.

### Hosting + DNS

- New subdomain `mcp.onehub360.com` → CNAME to the same VPS, served by the same Next.js process. Apache vhost + cert via Let's Encrypt (existing infrastructure).
- Alternative considered: `/mcp` on main domain. Subdomain is cleaner for routing, future load-balancing, and rate-limiting at the proxy layer. Subdomain wins.

### Monitoring

- Grafana panel: MCP tool call rate (per-tenant + global), error rate, p50/p95 latency, top-N customers by call volume.
- SMS alert via existing voice-server alerting if MCP error rate > 5% over 5min.
- Status page entry at `https://status.onehub360.com/mcp`.

### Estimated cost

~2 weeks once Phase 2 is shipped and audited.

---

## Security review checklist (for codex audit)

### Phase 1 (currently shipped)

- [ ] Raw API key never written to disk (verify: keychain only, run-mcp.sh exports to env, no `.env` with real key)
- [ ] Mint script transmits SHA-256 hash, never the raw key, to the VPS (verify: read `mint-api-key.sh` lines around `STORED_JSON`)
- [ ] MCP process logs never include the API key (verify: stderr output in run-mcp.sh and index.ts)
- [ ] No business-data side effects on GET (verify: only `/api/v1/contacts|deals|tasks` GET routes are called, all session-only side-effect routes are excluded by design)
- [ ] Tenant isolation enforced server-side (verify: `requireApiAuth` + Prisma `where: { tenantId, businessId }` — no MCP-side trust)
- [ ] Plan tier check (verify: enterprise plan, key works; if downgraded to free, key would 403 — already tested in `lib/api-auth-dual.ts:38-43`)
- [ ] Rate limiting active (verify: `enforceRateLimit(auth)` in v1 routes; per-API-key buckets)
- [ ] No SSRF / template injection in tool args (verify: all args are query params, none used in URL paths beyond `encodeURIComponent`)
- [ ] No leaking of other-tenant data in error messages (verify: error responses come from OH360 envelope; MCP wraps them via `asErrorResult`)
- [ ] Key revocation works (verify: revoke via UI → cache invalidates within 60s → next call 401)

### Phase 2 (planned)

- [ ] Each new v1 route inherits the same `requireApiAuth + resolveBusinessId + tenantId+businessId where` pattern
- [ ] No new GET writes to DB (snapshot-based test in CI)
- [ ] String clamping at MCP layer caps Claude context exposure
- [ ] Integration test matrix: valid key, missing key, wrong tenant, free-plan key, growth-plan key

### Phase 3 (planned)

- [ ] Mutations require `Idempotency-Key` and dedupe correctly
- [ ] Send/destructive actions require `confirm: true` (preview-without-confirm test)
- [ ] Audit log row created for every mutation, with apiKeyId
- [ ] Plan-tier filtering removes ungated tools from `tools/list` per key
- [ ] Remote MCP SSE auth: Bearer header validated on initial GET; subsequent SSE messages don't bypass that
- [ ] Per-key per-tool rate limits (e.g. 10/hour for `oh360_send_proposal`)
