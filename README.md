# oh360-mcp

OneHub360 MCP server. Read-only access to OH360 data (contacts, deals, tasks at v0.1) for Claude.

## Status: v0.1 — shipped 2026-04-25

- **Surface:** 6 tools wrapping `/api/v1/contacts`, `/api/v1/deals`, `/api/v1/tasks` (read-only routes only — `tasks/[id]` GET is not yet implemented in OH360, so `oh360_get_task` is held for v0.2)
- **Auth:** OH360 API key (`Bearer nhk_*`), stored in macOS keychain
- **Transport:** stdio (Claude Code subprocess)
- **Scope:** Dan's Mac only. Read-only. No mutations.

## Tools

| Tool | Endpoint |
|---|---|
| `oh360_whoami` | (no API call — returns local config) |
| `oh360_search_contacts` | `GET /api/v1/contacts` |
| `oh360_get_contact` | `GET /api/v1/contacts/[id]` |
| `oh360_list_deals` | `GET /api/v1/deals` |
| `oh360_get_deal` | `GET /api/v1/deals/[id]` |
| `oh360_list_tasks` | `GET /api/v1/tasks` |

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
