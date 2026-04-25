#!/usr/bin/env bash
# Wrapper that loads OH360 credentials from macOS keychain and execs the MCP server.
# Used by Claude Code's MCP launcher.
set -euo pipefail

OH360_API_KEY="$(security find-generic-password -s openclaw -a OH360_API_KEY -w 2>/dev/null || true)"
OH360_DEFAULT_BUSINESS_ID="$(security find-generic-password -s openclaw -a OH360_DEFAULT_BUSINESS_ID -w 2>/dev/null || echo "")"
OH360_BASE_URL="${OH360_BASE_URL:-https://onehub360.com}"

if [ -z "${OH360_API_KEY}" ]; then
  echo "[run-mcp] FATAL: OH360_API_KEY not found in keychain (service=openclaw, account=OH360_API_KEY)" >&2
  echo "[run-mcp] Run scripts/mint-api-key.sh to provision one." >&2
  exit 1
fi

export OH360_API_KEY OH360_DEFAULT_BUSINESS_ID OH360_BASE_URL

exec node "$(dirname "$0")/../dist/index.js"
