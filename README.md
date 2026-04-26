# OneHub360 MCP

> Run your CRM from Claude, Claude Code, ChatGPT, or any MCP-compatible agent.

[![Hosted](https://img.shields.io/badge/Hosted-onehub360.com%2Fapi%2Fmcp-blue)](https://onehub360.com/developers/mcp)
[![License](https://img.shields.io/badge/License-MIT-green)](./LICENSE)
[![MCP Protocol](https://img.shields.io/badge/MCP-2024--11--05-purple)](https://modelcontextprotocol.io/)

OneHub360 is the **first SMB CRM with a native Model Context Protocol server**. Connect any MCP-compatible AI agent (Claude Desktop, Claude Code, ChatGPT) and it can read and write your contacts, deals, tasks, proposals, invoices, inbox, and live chat in plain language. No browser tab. No copy-paste. No SDK.

## Two ways to use it

### 1. Hosted (recommended for customers)

Already a OneHub360 customer? Skip this repo. Mint an API key in Settings → API Keys, paste this snippet into your agent's MCP config:

```json
{
  "mcpServers": {
    "onehub360": {
      "url": "https://onehub360.com/api/mcp",
      "headers": {
        "Authorization": "Bearer nhk_<your_key>"
      }
    }
  }
}
```

Restart your agent. 30 seconds. Full guide: [onehub360.com/developers/mcp](https://onehub360.com/developers/mcp).

### 2. Self-hosted (this repo — for developers who want to audit, fork, or air-gap)

Run the stdio server on your own machine. Connects to the same OneHub360 API but stays on your hardware.

```bash
git clone https://github.com/danmorrell-maker/onehub360-mcp.git
cd onehub360-mcp
npm install
npm run build

# Mint a key from your OneHub360 dashboard, then:
export OH360_API_KEY=nhk_your_key_here
export OH360_DEFAULT_BUSINESS_ID=your_business_id

# Test it
npm run smoke
```

Add to Claude Code:

```bash
claude mcp add oh360 --scope user /path/to/onehub360-mcp/scripts/run-mcp.sh
```

Or to Claude Desktop's config file:

```json
{
  "mcpServers": {
    "onehub360-local": {
      "command": "node",
      "args": ["/path/to/onehub360-mcp/dist/index.js"],
      "env": {
        "OH360_API_KEY": "nhk_your_key",
        "OH360_DEFAULT_BUSINESS_ID": "your_business_id"
      }
    }
  }
}
```

## What it does

29 tools, plan-tier filtered, tenant-scoped per API key.

### Read tools (Starter+)
| Tool | Purpose |
|---|---|
| `oh360_whoami` | Diagnostic |
| `oh360_search_contacts` | Search contacts |
| `oh360_get_contact` | Single contact w/ timeline |
| `oh360_list_deals` | Pipeline by stage |
| `oh360_get_deal` | Single deal |
| `oh360_list_tasks` | Tasks/reminders |
| `oh360_get_task` | Single task |
| `oh360_list_proposals` | Proposals (lite) |
| `oh360_get_proposal` | Full proposal w/ sections |
| `oh360_list_invoices` | Invoices |
| `oh360_get_invoice` | Invoice w/ line items |
| `oh360_list_email_threads` | Inbox |
| `oh360_get_email_thread` | Thread messages |
| `oh360_list_chats` | Live-chat sessions |
| `oh360_get_chat_messages` | Chat transcript |
| `oh360_list_businesses` | Businesses in tenant |
| `oh360_get_tenant` | Plan, branding, subscription |
| `oh360_dashboard_stats` | Aggregate metrics |
| `oh360_global_search` | Cross-object search |

### Write tools (Growth+)
| Tool | Purpose |
|---|---|
| `oh360_create_contact` | New contact |
| `oh360_update_contact` | Edit contact |
| `oh360_create_deal` | New deal |
| `oh360_move_deal` | Narrow alias of `oh360_update_deal` (stage/value/contact only) |
| `oh360_update_deal` | Full deal edit: title, value, stage, contact, probability, expectedClose, notes |
| `oh360_create_task` | New task |
| `oh360_complete_task` | Status change |

### Destructive tools (Pro+)
| Tool | Purpose |
|---|---|
| `oh360_delete_contact` | DESTRUCTIVE — requires `confirm: true` |
| `oh360_delete_deal` | DESTRUCTIVE — requires `confirm: true` |
| `oh360_delete_task` | DESTRUCTIVE — requires `confirm: true` |

## Security model

- **Tenant isolation**: every API key hard-binds to one business. Agents cannot read or write outside that scope, even if your tenant has multiple businesses.
- **Plan-tier filtering**: `tools/list` returns only the tools your plan allows. Free tier sees nothing.
- **Confirm flag** on destructive actions: `oh360_delete_contact` (and `oh360_send_proposal` / `oh360_send_invoice` on the hosted version) refuse without an explicit `confirm: true` argument.
- **Idempotency-Key** support on mutation routes (24h cache, body-hash enforcement, 409 on conflict).
- **Audit log**: every MCP call is recorded with API key id, tool name, arguments, status, and duration.
- **API key revocation**: revoke from `Settings → API Keys`, dead within 60 seconds.

## Example prompts

```
"Show me all contacts at Acme Corp added this month, then draft follow-up
emails to each."

"What's the top of my pipeline this week? Send any deals over $5k a
follow-up nudge, and book me a slot Thursday afternoon to call the
highest-value one."

"Find any duplicate proposal drafts for the same dealId. Keep the newest,
list the rest so I can review before deleting."

"Pull the Beacon Hill deal context and draft a proposal in the same
structure as the last three I sent. Show me the preview, send it once
I confirm."
```

## Local repo layout

```
onehub360-mcp/
  src/
    index.ts          # entry — McpServer + StdioServerTransport
    client.ts         # HTTP wrapper (Bearer auth, businessId default)
    format.ts         # response shaping
    tools/            # one file per resource group
      contacts.ts
      deals.ts
      tasks.ts
      proposals.ts
      invoices.ts
      inbox.ts
      chat.ts
      account.ts
      misc.ts         # whoami diagnostic
  scripts/
    run-mcp.sh        # wrapper that loads keychain creds + execs node
    mint-api-key.sh   # mint a key on your Mac, send hash-only to your VPS
  dist/               # compiled output (gitignored)
  docs/
    master-overview.md
    prd.md
    tech-spec.md
    sub-phase-b-handoff.md
```

## Compatibility

| Client | Status | Transport |
|---|---|---|
| Claude Desktop | ✓ | stdio (this repo) or HTTP (hosted) |
| Claude Code | ✓ | stdio (this repo) or HTTP (hosted) |
| ChatGPT (with MCP support) | ✓ | HTTP (hosted) |
| Custom MCP clients | ✓ | both |

Built with `@modelcontextprotocol/sdk` ^1.29.0, MCP protocol version `2024-11-05`.

## Versions

- **v0.1** (2026-04-25): 6 read tools, stdio, contacts/deals/tasks
- **v0.2** (2026-04-25): 19 read tools — proposals, invoices, inbox, chat, dashboard, search added
- **v0.3** (2026-04-25): 26 tools — narrow write tools added (create/update/delete contacts, create/move deals, create/complete tasks)
- **v1.0** (2026-04-25): hosted MCP at `onehub360.com/api/mcp`, audit log, idempotency, send-proposal/invoice/log-call mutations
- **v0.4** (2026-04-25): 29 tools — full deal edit (`oh360_update_deal`) plus delete tools for deals and tasks

## Status

Hosted MCP is live and stable. The local server in this repo is in private preview while the API surface stabilizes — public open-source release after we cut a tagged 1.0 of the local server. For preview access, email **dev@onehub360.com**.

## License

[MIT](./LICENSE)

## Links

- **Hosted MCP guide**: [onehub360.com/developers/mcp](https://onehub360.com/developers/mcp)
- **Pricing**: [onehub360.com/pricing](https://onehub360.com/pricing)
- **Use cases**: [onehub360.com/use-cases/run-crm-from-claude](https://onehub360.com/use-cases/run-crm-from-claude)
- **vs Salesforce Headless 360**: [onehub360.com/compare/salesforce-headless-360-alternative](https://onehub360.com/compare/salesforce-headless-360-alternative)
- **MCP spec**: [modelcontextprotocol.io](https://modelcontextprotocol.io)
