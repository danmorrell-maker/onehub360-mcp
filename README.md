# oh360-mcp

OneHub360 MCP server. Full read access + narrow write tools (contacts, deals, tasks) for Claude.

## Status: v0.3 — shipped 2026-04-25

- **Surface:** 19 read tools + 7 write tools = **26 tools total**
- **Auth:** OH360 API key (`Bearer nhk_*`), stored in macOS keychain
- **Transport:** stdio (Claude Code subprocess)
- **Scope:** Dan's Mac only. Mutations require Growth plan or higher (server-side gate).
- **Safety:** destructive actions (`oh360_delete_contact`) require explicit `confirm:true`.

Send/reply tools (proposals/invoices/inbox/calls), audit log + idempotency, and the hosted remote MCP at `mcp.onehub360.com` land in sub-phase B / v1.0.

## Tools

| Tool | Endpoint |
|---|---|
| `oh360_whoami` | (no API call — returns local config) |
| `oh360_search_contacts` | `GET /api/v1/contacts` |
| `oh360_get_contact` | `GET /api/v1/contacts/[id]` |
| `oh360_list_deals` | `GET /api/v1/deals` |
| `oh360_get_deal` | `GET /api/v1/deals/[id]` |
| `oh360_list_tasks` | `GET /api/v1/tasks` |
| `oh360_get_task` | `GET /api/v1/tasks/[id]` |
| `oh360_list_proposals` | `GET /api/v1/proposals` |
| `oh360_get_proposal` | `GET /api/v1/proposals/[id]` |
| `oh360_list_invoices` | `GET /api/v1/invoices` |
| `oh360_get_invoice` | `GET /api/v1/invoices/[id]` |
| `oh360_list_email_threads` | `GET /api/v1/inbox/conversations` |
| `oh360_get_email_thread` | `GET /api/v1/inbox/conversations/[id]/messages` |
| `oh360_list_chats` | `GET /api/v1/chat/conversations` |
| `oh360_get_chat_messages` | `GET /api/v1/chat/conversations/[id]/messages` |
| `oh360_list_businesses` | `GET /api/v1/businesses` |
| `oh360_get_tenant` | `GET /api/v1/tenant` |
| `oh360_dashboard_stats` | `GET /api/v1/dashboard/stats` |
| `oh360_global_search` | `GET /api/v1/search` |
| `oh360_create_contact` | `POST /api/v1/contacts` |
| `oh360_update_contact` | `PATCH /api/v1/contacts/[id]` |
| `oh360_delete_contact` | `DELETE /api/v1/contacts/[id]` (DESTRUCTIVE — requires `confirm:true`) |
| `oh360_create_deal` | `POST /api/v1/deals` |
| `oh360_move_deal` | `PATCH /api/v1/deals/[id]` (narrow: stageId, value, contactId only) |
| `oh360_create_task` | `POST /api/v1/tasks` |
| `oh360_complete_task` | `PATCH /api/v1/tasks/[id]` (narrow: status only) |

## How it's wired

```
Claude Code  ──stdio──▶  scripts/run-mcp.sh
                              │
                              ├─ reads OH360_API_KEY from keychain (service=openclaw)
                              └─ exec node dist/index.js
                                       │
                                       └─ HTTPS Bearer to https://onehub360.com
```

API key lives **only** in the macOS keychain. It is never written to disk in plaintext, never committed, never logged. The wrapper script reads it at process-start and passes it through env to the node process.

## Setup (already done on Dan's Mac)

```bash
cd /Users/hal/oh360-mcp
npm install
npm run build

# Mint API key (writes hash to OH360 prod DB, raw key to keychain)
bash scripts/mint-api-key.sh

# Register with Claude Code
claude mcp add oh360 --scope user /Users/hal/oh360-mcp/scripts/run-mcp.sh
```

## Verify

```bash
claude mcp list                    # should show "oh360: ✓ Connected"
npm run smoke                       # hits /api/v1/* with the keychain key
```

Or from inside Claude: ask the model to call `oh360_whoami`, then `oh360_search_contacts` with `perPage: 5`.

## Revoking the key

In the OH360 UI: Settings → API Keys → revoke the row labeled "MCP v0.1 (local Mac)".

Or via prisma on the VPS:

```bash
ssh root@mixmastered.com 'docker exec -w /app onehub360-prod node -e "..."'
```
(see `scripts/mint-api-key-helper.js` for the prisma update pattern)

## What's next

See `docs/master-overview.md` and `docs/tech-spec.md` for v0.2 (extended read surface) and v1.0 (write surface + remote MCP for customers).
