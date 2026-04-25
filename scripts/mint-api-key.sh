#!/usr/bin/env bash
# Mint an OH360 API key for the MCP server.
# - Generates nhk_<24 base64url bytes> locally on this Mac
# - Sends only the SHA-256 hash + metadata to the VPS to insert into Business.settings
# - Stores the raw key in macOS keychain (service=openclaw, account=OH360_API_KEY)
#
# Usage:
#   scripts/mint-api-key.sh [BUSINESS_ID] [LABEL]
# Defaults:
#   BUSINESS_ID = cml5w9hq30022kivpldimz44l (Acoustic Sound Panels)
#   LABEL       = "MCP v0.1 (local Mac)"

set -euo pipefail

BUSINESS_ID="${1:-cml5w9hq30022kivpldimz44l}"
LABEL="${2:-MCP v0.1 (local Mac)}"
VPS_HOST="${VPS_HOST:-root@mixmastered.com}"
CONTAINER="${CONTAINER:-onehub360-prod}"

# 1. Generate raw key locally (24 random bytes -> base64url, no padding)
RAW_TOKEN="$(node -e "const c=require('crypto');process.stdout.write(c.randomBytes(24).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''))")"
RAW_KEY="nhk_${RAW_TOKEN}"
PREFIX="${RAW_KEY:0:8}"
LAST4="${RAW_KEY: -4}"
HASH="$(node -e "const c=require('crypto');process.stdout.write(c.createHash('sha256').update(process.argv[1]).digest('hex'))" "$RAW_KEY")"
KEY_ID="key_$(node -e "process.stdout.write(require('crypto').randomBytes(12).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''))")"
NOW="$(date -u +%Y-%m-%dT%H:%M:%S.000Z)"

echo "[mint] business: $BUSINESS_ID"
echo "[mint] label:    $LABEL"
echo "[mint] prefix:   $PREFIX  last4: $LAST4  hash: ${HASH:0:16}…"
echo "[mint] key_id:   $KEY_ID"

# 2. Build the StoredApiKey JSON entry (no raw key — only the hash)
STORED_JSON=$(cat <<EOF
{"id":"$KEY_ID","label":"$LABEL","prefix":"$PREFIX","last4":"$LAST4","hash":"$HASH","createdAt":"$NOW","lastUsedAt":null,"revokedAt":null}
EOF
)

# 3. Upload helper into the container's /app dir (so it can resolve @prisma/client),
#    then send hash-only payload via stdin.
echo "[mint] uploading mint helper to VPS…"
scp "$(dirname "$0")/mint-api-key-helper.js" "$VPS_HOST":/tmp/oh360-mint-key-stub.js >/dev/null
ssh "$VPS_HOST" "docker cp /tmp/oh360-mint-key-stub.js $CONTAINER:/app/oh360-mint-key-stub.js" >/dev/null

echo "[mint] sending hash to VPS…"
SSH_RESULT="$(printf '%s' "$STORED_JSON" | ssh "$VPS_HOST" "docker exec -i -w /app $CONTAINER node /app/oh360-mint-key-stub.js '$BUSINESS_ID'" 2>&1 || true)"

echo "[mint] VPS response:"
echo "$SSH_RESULT" | sed 's/^/    /'

if ! echo "$SSH_RESULT" | grep -q '"ok":true'; then
  echo "[mint] ERROR: minting failed. Aborting before keychain write."
  exit 1
fi

# 4. Store raw key in macOS keychain (overwrite if present)
security delete-generic-password -s openclaw -a OH360_API_KEY >/dev/null 2>&1 || true
security add-generic-password -s openclaw -a OH360_API_KEY -w "$RAW_KEY" -U
security add-generic-password -s openclaw -a OH360_DEFAULT_BUSINESS_ID -w "$BUSINESS_ID" -U 2>/dev/null || \
  security add-generic-password -s openclaw -a OH360_DEFAULT_BUSINESS_ID -w "$BUSINESS_ID"

echo
echo "[mint] DONE."
echo "[mint] Raw key stored in keychain: service=openclaw account=OH360_API_KEY"
echo "[mint] Default businessId stored:  service=openclaw account=OH360_DEFAULT_BUSINESS_ID"
echo "[mint] Read it with: security find-generic-password -s openclaw -a OH360_API_KEY -w"
echo
echo "[mint] Key fingerprint (do NOT share full key): $PREFIX…$LAST4"
