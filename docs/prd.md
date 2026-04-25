# OH360 MCP — Product Requirements (Phases 2 + 3)

Phase 1 (v0.1) shipped 2026-04-25 and is documented in the README. This PRD covers Phase 2 (v0.2 — full read surface) and Phase 3 (v1.0 — customer-facing remote MCP with mutations).

---

## Phase 2 — v0.2: Full read surface

### Problem

v0.1 only exposes contacts, deals, tasks. Most of Dan's daily Claude questions are about proposals, invoices, the email inbox, or live chat — which the v0.1 MCP cannot answer because OH360 hasn't exposed those routes over the dual-auth wrapper. Dan still has to leave Claude and open the OH360 web app for ~70% of his "look something up" questions.

### Goal

Dan can answer any read-only question about OH360 from Claude in a single round-trip, against any business in his tenant.

### Scope

**OH360 changes (additive — no existing routes modified):**

New routes under `app/api/v1/*`, each using `requireApiAuth({readOnly:true})` and the existing `v1/utils.ts` helpers (rate limit, pagination, businessId resolution, error envelope):

| Route | Source endpoint it mirrors |
|---|---|
| `GET /api/v1/proposals` | `GET /api/proposals` |
| `GET /api/v1/proposals/[id]` | `GET /api/proposals/[id]` |
| `GET /api/v1/invoices` | `GET /api/invoices` |
| `GET /api/v1/invoices/[id]` | `GET /api/invoices/[id]` |
| `GET /api/v1/inbox/conversations` | `GET /api/inbox/conversations` |
| `GET /api/v1/inbox/conversations/[id]/messages` | `GET /api/inbox/conversations/[id]/messages` |
| `GET /api/v1/chat/conversations` | `GET /api/chat/conversations` |
| `GET /api/v1/chat/conversations/[id]/messages` | `GET /api/chat/conversations/[id]/messages` |
| `GET /api/v1/businesses` | `GET /api/businesses` |
| `GET /api/v1/tenant` | `GET /api/tenant` |
| `GET /api/v1/dashboard/stats` | `GET /api/dashboard/stats` |
| `GET /api/v1/search` | `GET /api/search` |

Each new route ~40–60 lines. All return the standard `{ data, meta, error }` envelope with `X-RateLimit-*` headers.

**MCP changes:** Add the matching tool definitions in `src/tools/`:

| Tool | New endpoint |
|---|---|
| `oh360_list_proposals` | `/api/v1/proposals` |
| `oh360_get_proposal` | `/api/v1/proposals/[id]` |
| `oh360_list_invoices` | `/api/v1/invoices` |
| `oh360_get_invoice` | `/api/v1/invoices/[id]` |
| `oh360_list_email_threads` | `/api/v1/inbox/conversations` |
| `oh360_get_email_thread` | `/api/v1/inbox/conversations/[id]/messages` |
| `oh360_list_chats` | `/api/v1/chat/conversations` |
| `oh360_get_chat_messages` | `/api/v1/chat/conversations/[id]/messages` |
| `oh360_list_businesses` | `/api/v1/businesses` |
| `oh360_get_tenant` | `/api/v1/tenant` |
| `oh360_dashboard_stats` | `/api/v1/dashboard/stats` |
| `oh360_global_search` | `/api/v1/search` |

### Requirements

1. **Auth.** Same Bearer API key as v0.1. No new credentials.
2. **Tenant isolation.** Every new route must call `resolveBusinessId(auth, url, headers)` and scope all Prisma queries by `tenantId + businessId`. No leakage across tenants — any new code path that bypasses this fails the codex audit.
3. **Response envelope.** `{ data, meta, error }` shape per `app/api/v1/utils.ts`. `data` is array for list endpoints, single object for `[id]` endpoints. `meta` carries `{ total, page, perPage, hasMore }` for lists.
4. **Pagination.** All list routes accept `page` (default 1) and `perPage` (default 25, max 100). Same `parsePagination` helper.
5. **Rate limiting.** All new routes call `enforceRateLimit(auth)` before touching the DB. Same per-API-key buckets as existing v1 routes.
6. **No side effects on GET.** None of the v1 read routes may write to the DB (no analytics writes, no last-read updates, no view-counter increments). Confirmed by code review and grep before merge.
7. **String clamping at the MCP layer.** The MCP tools clamp long strings (proposal sections, email bodies, chat transcripts) to 4–6KB to keep Claude context manageable. Full content available via the `[id]` route when explicitly requested.
8. **Backwards compatibility.** Existing v0 routes (`/api/proposals`, etc.) stay session-only and unchanged. v1 routes are additive. UI keeps using v0; MCP uses v1.

### Out of scope (Phase 2)

- Mutations. All POST/PUT/DELETE remains in Phase 3.
- Customer access. Still Dan-only.
- Public docs. Internal use only.
- New OH360 schema or model changes. v0.2 reads the same data v0.1 reads.

### Acceptance

- All 12 new routes pass an integration test (a `tests/v1-readonly.spec.ts` file that hits each with a valid API key and asserts response shape, status 200, and tenant isolation).
- The MCP `oh360_whoami` lists 19 tools (7 from v0.1 + 12 new).
- Codex audit passes on: tenant isolation, no GET side effects, no information leakage in error responses, no SSRF in any new query handler.

### Estimated effort

~1.5 days. Most time is in the integration test suite, not the route handlers.

---

## Phase 3 — v1.0: Mutations + customer-facing remote MCP

### Problem

Read-only MCP is useful for Dan but doesn't change customer behavior. The win is letting an OH360 customer say "Claude, draft and send the proposal to Acme that we discussed" and have it work — using their tenant, their data, their auth. Today they can't.

### Goal

OH360 customers can connect any MCP-compatible client (Claude.ai, ChatGPT with MCP, custom agents) to their tenant and perform read + write operations within their plan tier and per-key scope.

### Scope

#### 3.1 — Mutation tools (server-side)

New v1 routes (all `requireApiAuth({readOnly:false})` → blocks free/starter):

| Route | Tool | Notes |
|---|---|---|
| `POST /api/v1/contacts` | `oh360_create_contact` | already exists, expose as MCP tool |
| `PATCH /api/v1/contacts/[id]` | `oh360_update_contact` | new — narrow set of mutable fields |
| `POST /api/v1/deals` | `oh360_create_deal` | already exists, expose as MCP tool |
| `PATCH /api/v1/deals/[id]` | `oh360_move_deal` | new — limited to stage / value / contactId |
| `POST /api/v1/proposals/[id]/send` | `oh360_send_proposal` | wraps existing send action; idempotency-key required |
| `POST /api/v1/invoices/[id]/send` | `oh360_send_invoice` | same idempotency pattern |
| `POST /api/v1/inbox/conversations/[id]/reply` | `oh360_reply_to_email` | drafts only; final-send requires `confirm: true` |
| `POST /api/v1/calls` | `oh360_log_call` | for after-the-fact call logging |
| `POST /api/v1/tasks` | `oh360_create_task` | already exists, expose as MCP tool |
| `PATCH /api/v1/tasks/[id]` | `oh360_complete_task` | narrow patch — `status` only |

Notes:

- **Idempotency.** All mutation tools accept an optional `Idempotency-Key` header. Server stores hashes for 24h to dedupe agent retries.
- **Confirmations.** Destructive or send-to-customer actions (`oh360_send_proposal`, `oh360_send_invoice`, `oh360_reply_to_email`) require an explicit `confirm: true` flag — without it the route returns a "preview" payload and 202 status. This protects customers from agent-loop accidental sends.
- **Per-tool plan tiering.** A `planTier` map in `lib/plan-limits.ts` decides which tools are callable on starter / growth / pro / enterprise. Free tier can read but not write (already enforced in middleware).

#### 3.2 — Remote MCP server

New OH360 surface at `/mcp` (or `mcp.onehub360.com`):

- Transport: HTTP+SSE per the MCP remote-server spec.
- Auth: same `Bearer nhk_*` as REST API.
- Tool registry: dynamically built per request based on the API key's `businessId`, `tenantId`, and `planTier` — so a starter-plan key sees only read tools, a growth-plan key sees read + non-destructive write, etc.
- Hosted in the existing Next.js app (Vercel/Docker, doesn't need a separate process).

#### 3.3 — Customer UX

- New panel in `/settings/api-keys` titled "Connect to Claude":
  - "Copy MCP config" button → JSON snippet with the right URL and a per-key fingerprint, ready to paste into Claude Desktop's MCP settings.
  - Inline docs of available tools, filtered by current plan tier.
- New `/developers` page (public) with the full MCP tool catalog, scope model, rate limits, and a "What is this?" intro.
- Onboarding tour entry: "Use OneHub360 from Claude or ChatGPT" — surfaces this in the new-user flow.

#### 3.4 — Operational requirements

- **Audit log.** Every mutation creates an `AuditEvent` row with `apiKeyId`, `tool`, `args`, `responseStatus`, `tenantId`, `businessId`, `timestamp`. Visible in the customer's "Activity → API" tab.
- **Rate limits.** Existing per-API-key buckets, with stricter caps on send/destructive mutations (10/hour for `oh360_send_proposal`).
- **Monitoring.** Add Grafana panel for: MCP tool call rate, error rate per tool, per-tenant call volume, top-N customers by usage. SMS alert if MCP error rate > 5% over 5min.
- **Status page.** Add `https://status.onehub360.com/mcp` ping.

### Acceptance

- A new OH360 customer signs up, mints a key in `/settings/api-keys`, copies the MCP config, pastes into Claude Desktop, and within 5 minutes can successfully list their contacts and create a new deal — without reading any docs beyond the "Connect to Claude" panel.
- Audit log shows the `apiKeyId` for every mutation; revoking the key immediately blocks new calls.
- Plan tier enforcement passes a test matrix (free / starter / growth / pro × read / write / destructive) with zero leakage.
- Codex audit on the mutation set passes — specifically tenant isolation, idempotency, confirm-flag handling, and rate-limit fairness.

### Out of scope (Phase 3)

- OAuth / third-party app marketplace.
- Webhooks-out (the existing OH360 webhooks system continues to handle that).
- Workflow agents / agent chains running inside OH360. Customers run their own agents externally and call us via MCP.

### Estimated effort

~2 weeks once Phase 2 is shipped and audited.

---

## Open questions

1. Should the remote MCP at `/mcp` reuse the main domain or run as a subdomain (`mcp.onehub360.com`)? Subdomain is cleaner for routing but adds DNS + cert + middleware bypass logic. Lean: subdomain at v1.0, but verify with a 1-day spike before committing.
2. Do we want OAuth at v1.0 for customers who don't want to manage API keys, or is API key sufficient? Recommendation: API key at v1.0, OAuth at v1.1 if customer demand surfaces.
3. Confirm-flag UX: should `confirm: true` be on the tool args or on a separate `commit` tool? Args is simpler for the agent. Separate tool is clearer for the user reading the audit log. Lean: args, with the audit log surfacing the `confirm` value.
