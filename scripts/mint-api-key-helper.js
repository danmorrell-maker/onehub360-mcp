// Runs INSIDE the onehub360-prod container.
// Reads a StoredApiKey JSON object from stdin (no raw secret — only hash),
// appends it to Business.settings.api.keys[] for the given businessId.
//
// Invoked by mint-api-key.sh — do not run directly.

const { PrismaClient } = require('@prisma/client');

async function main() {
  const businessId = process.argv[2];
  if (!businessId) {
    console.log(JSON.stringify({ ok: false, error: 'businessId arg missing' }));
    process.exit(1);
  }

  let stdin = '';
  for await (const chunk of process.stdin) stdin += chunk;
  let stored;
  try {
    stored = JSON.parse(stdin);
  } catch (e) {
    console.log(JSON.stringify({ ok: false, error: 'invalid stored-key json: ' + e.message }));
    process.exit(1);
  }

  for (const required of ['id', 'label', 'prefix', 'last4', 'hash', 'createdAt']) {
    if (!stored[required]) {
      console.log(JSON.stringify({ ok: false, error: `missing field: ${required}` }));
      process.exit(1);
    }
  }

  const prisma = new PrismaClient();
  try {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true, name: true, tenantId: true, settings: true },
    });
    if (!business) {
      console.log(JSON.stringify({ ok: false, error: 'business not found: ' + businessId }));
      process.exit(1);
    }

    let settings = {};
    if (business.settings) {
      try { settings = JSON.parse(business.settings); } catch { settings = {}; }
    }
    const apiSettings = (settings && settings.api) || {};
    const keys = Array.isArray(apiSettings.keys) ? apiSettings.keys : [];

    // Refuse to insert if id collision
    if (keys.find((k) => k.id === stored.id)) {
      console.log(JSON.stringify({ ok: false, error: 'duplicate key id (collision)' }));
      process.exit(1);
    }

    const updatedSettings = {
      ...settings,
      api: { ...apiSettings, keys: [stored, ...keys] },
    };

    await prisma.business.update({
      where: { id: businessId },
      data: { settings: JSON.stringify(updatedSettings) },
    });

    console.log(JSON.stringify({
      ok: true,
      businessId,
      tenantId: business.tenantId,
      businessName: business.name,
      keyId: stored.id,
      prefix: stored.prefix,
      last4: stored.last4,
      totalActiveKeys: keys.filter((k) => !k.revokedAt).length + 1,
    }));
  } catch (err) {
    console.log(JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) }));
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
