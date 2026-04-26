# OH360 MCP — Master Overview

**Owner:** Dan Morrell
**Author:** HAL
**Created:** 2026-04-25
**Status:** Phase 1 (v0.1) shipped. Phases 2–3 in planning.

---

## What this is

A Model Context Protocol (MCP) server that turns OneHub360 into an addressable surface for AI agents — Claude Desktop, Claude Code, ChatGPT, or any other MCP-compatible client. The agent gets typed tools (`search_contacts`, `list_deals`, etc.) instead of raw HTTP endpoints, and OH360 stays in control of auth, scope, and rate limits.

It is the OneHub360 answer to Salesforce's "Headless 360" announcement (April 2026): platform capabilities exposed as APIs + MCP + CLI so agents can drive the product without a browser. Salesforce had a 20-year-old public API to layer MCP on top of. We have a 2-year-old internal Next.js API. The phased plan reflects that reality: harden the API, then layer MCP, then ship a customer-facing remote MCP — not the other way around.

## Why

1. **Strategic positioning.** Agent-accessible SaaS is table stakes by end of 2026. SMB CRMs that ship a real MCP early own a real differentiator.
2. **Operator leverage today.** Dan runs OH360 from Claude all day. Pulling contacts / deals / proposals from natural language without screen-context-switching saves real time.
3. **Forces good API hygiene.** An MCP cannot ride on undocumented, drifting, session-cookie-only routes. Building it pressure-tests the public API surface and surfaces every shape inconsistency before customers ever see it.
4. **Path to customer-facing remote MCP.** Phase 3 lets OH360 customers connect their own Claude/ChatGPT to their own OH360 tenant — a feature that's harder to retrofit than to design for from day one.

## Who it's for

| Phase | Audience | Access mechanism |
|---|---|---|
| v0.1 | Dan only, on his Mac | stdio MCP, key in keychain |
| v0.2 | Dan only, full read surface | stdio MCP, key in keychain |
| v1.0 | OH360 customers | Remote MCP (HTTP + SSE), key per tenant |

## Phased scope

### Phase 1 — v0.1 (shipped 2026-04-25 morning)

Read-only, Dan-only, stdio. Wraps the existing `/api/v1/*` routes that already accept Bearer API keys (contacts, deals, tasks list). 6 tools. Smoke-tested against prod, registered in Claude Code as user-scoped MCP.

### Phase 2 — v0.2 (shipped 2026-04-25 afternoon)

Extended the OH360 v1 API surface with 13 new read routes (12 net-new + GET on `/api/v1/tasks/[id]`) covering proposals, invoices, inbox, chat, businesses, tenant, dashboard, search. Added 13 matching MCP tools, bringing the total to 19. Still read-only, still Dan-only, still stdio.

Pattern: every new route uses `requireApiAuth({readOnly:true})` → tenant-scoped Prisma read → standardized `{data, meta, error}` envelope. Models without a direct `tenantId` column (Proposal, Invoice, Conversation, ChatConversation) scope via `business: { tenantId }` relation.

### Phase 3a — v0.3 (shipped 2026-04-25 evening)

7 narrow write tools wrapping existing `/api/v1/*` POST/PATCH/DELETE routes — no OH360 deploy needed (routes already accepted Bearer keys for `requireApiAuth({readOnly:false})`). Total tool count: 26.

  - `oh360_create_contact`, `oh360_update_contact`, `oh360_delete_contact` (DESTRUCTIVE, confirm-flag-gated)
  - `oh360_create_deal`, `oh360_move_deal` (narrow: stageId/value/contactId only)
  - `oh360_create_task`, `oh360_complete_task` (narrow: status only)

Mutations: gated by plan tier (Growth+ required, enforced server-side at `lib/api-auth-dual.ts:45`). Tenant isolation: same hard-bind to API key's businessId as reads. Verified end-to-end on prod with a throwaway test contact (create → update → delete → 404 verify).

### Phase 3a.1 — v0.4 (shipped 2026-04-25)

Three additional mutation tools to close the create/edit/delete asymmetry. Total tool count: **29 (19 read + 7 write + 3 destructive)**.

  - `oh360_update_deal` — full deal edit (title, value, stageId, contactId, probability, expectedClose, notes). Broadens the underlying `/api/v1/deals/[id]` PATCH; `oh360_move_deal` stays as the narrow alias.
  - `oh360_delete_deal` — DESTRUCTIVE, confirm-flag-gated. New DELETE handler on `/api/v1/deals/[id]`.
  - `oh360_delete_task` — DESTRUCTIVE, confirm-flag-gated. New DELETE handler on `/api/v1/tasks/[id]`.

All three new server routes use `withMutationGuards` so audit + idempotency are enforced automatically.

### Phase 3b — v1.0 (next, planned)

Three buckets, all needing OH360-side work:
- **Send/reply mutations** + new `/api/v1/*` routes for `proposals/[id]/send`, `invoices/[id]/send`, `inbox/conversations/[id]/reply`, `calls`. All confirm-flag-gated.
- **AuditEvent model** in Prisma + insert hooks on every mutation route + `Idempotency-Key` header support.
- **Remote MCP** at `mcp.onehub360.com` (HTTP+SSE transport) + customer-facing "Connect to Claude" panel in `/settings/api-keys`.

### Phase 3 — v1.0 (customer-facing)

- Mutations: `add_contact`, `move_deal`, `send_invoice`, `log_call`, `reply_in_inbox`, `update_task`. Each mutation goes through the same `requireApiAuth({readOnly:false})` gate that today blocks free/starter plans.
- Remote MCP: an HTTP+SSE MCP server hosted at `https://mcp.onehub360.com` (or `/mcp` on the main domain), so customers can connect Claude/ChatGPT to their own tenant. API key per tenant, scoped by `businessId`, plan-tier-gated.
- UI: API key management page already exists at `/settings/api-keys`. Add an "Connect to Claude" panel that copies an MCP config snippet to clipboard.
- Docs: a public `/developers` page with the MCP tool catalog, scope model, and rate limits.

## Success criteria

| Phase | Done when |
|---|---|
| v0.1 | Dan can ask Claude "what are my newest ASP contacts" and get accurate live data, in <2s, without leaving the chat. ✅ |
| v0.2 | Dan can ask Claude "did we send a proposal to Acme last week, and what was the price" — proposals + invoices + email threads all reachable. |
| v1.0 | An OH360 customer connects their Claude account to OH360, performs read+write operations, and the audit log shows API-key authorship. |

## Non-goals

- Replacing the OH360 web UI. The MCP is an alternate interface, not a substitute.
- Generic LLM agent framework. We are not building autonomous workflows that run themselves; we are exposing surface for the user's chosen agent to call.
- Public OAuth at v0.1. API keys are sufficient for Dan and for v1.0 customers; OAuth is a future consideration if we ever ship a third-party app marketplace.

## Risks

| Risk | Mitigation |
|---|---|
| Agent writes to fields the UI silently mutates and breaks invariants | Keep v1.0 mutations narrow and well-typed; no generic "update record" tool. Each mutation is a code path the OH360 team has explicitly designed for. |
| Rate-limit collision (chat + agent dashboard + MCP all hitting `/api/chat/`) | Per-API-key rate buckets are already in place (`lib/rate-limit.ts`). v0.2 routes inherit the same pattern. |
| API key leak | Keychain-only on Dan's Mac. Customers get scoped keys per business with revoke-on-rotate. No key in `.env` files. |
| OH360 schema drift breaks MCP tools | All v1 routes return a stable envelope (`{ data, meta, error }`); MCP tools clamp string sizes to keep response shapes predictable. |
| Plan-tier gate confuses customers | Already enforced server-side; v1.0 will surface a clear 403 message + upgrade CTA in the MCP error response. |

## Files

| Path | What |
|---|---|
| `/Users/hal/oh360-mcp/` | MCP server source (this repo) |
| `/Users/hal/oh360-mcp/dist/index.js` | compiled MCP entry |
| `/Users/hal/oh360-mcp/scripts/run-mcp.sh` | wrapper that pulls keychain creds and execs the server |
| `/Users/hal/oh360-mcp/scripts/mint-api-key.sh` | mints a key, writes hash to OH360 DB, raw key to keychain |
| `/Users/hal/.claude.json` | Claude Code MCP registration |
| OH360 routes: `app/api/v1/contacts`, `app/api/v1/deals`, `app/api/v1/tasks` | the existing dual-auth routes the v0.1 MCP wraps |
| OH360 routes (v0.2): proposals, invoices, inbox/conversations, chat/conversations, dashboard, businesses, tenant, search | to be added under `/api/v1/*` |

## Ownership

- **HAL** builds, deploys, monitors. Logs every mint/revoke to the bulletin.
- **Dan** approves code changes that deploy to OH360 prod (per OH360 deploy lockdown in CLAUDE.md).
- **Codex** audits the v0.1 code + auth model + key handling before v0.2 work begins.
