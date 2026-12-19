const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const ROW_COUNT = parseInt(process.env.SEED_ROWS || '1000000', 10);
const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash('test', 10);
  await prisma.user.upsert({
    where: { username: 'test' },
    update: {},
    create: {
      username: 'test',
      email: 'test@larabench.local',
      password: hash,
    },
  });

  const existing = await prisma.institution.count();
  if (existing >= ROW_COUNT) {
    console.log(`Database already seeded (${existing} rows). Skipping.`);
    return;
  }

  await prisma.$executeRawUnsafe(
    'TRUNCATE settlements, ledger_entries, accounts, customers, institutions RESTART IDENTITY CASCADE'
  );

  console.log(`Seeding ${ROW_COUNT.toLocaleString()} institutions...`);
  await prisma.$executeRaw`
    INSERT INTO institutions (id, code, name, country, swift_code, status, created_at, updated_at)
    SELECT
      g,
      'INST-' || lpad(g::text, 7, '0'),
      'Institution ' || g,
      (ARRAY['US','BR','GB','DE','JP','FR','CA','AU','SG','NL'])[1 + ((g - 1) % 10)],
      'SW' || lpad((g % 1000000)::text, 6, '0') || 'XX',
      CASE WHEN g % 10 = 0 THEN 'pending' WHEN g % 33 = 0 THEN 'suspended' ELSE 'active' END,
      NOW() - ((g % 365) || ' days')::interval,
      NOW()
    FROM generate_series(1, ${ROW_COUNT}::int) AS g
  `;

  console.log(`Seeding ${ROW_COUNT.toLocaleString()} customers...`);
  await prisma.$executeRaw`
    INSERT INTO customers (id, institution_id, tax_id, full_name, email, risk_tier, status, created_at, updated_at)
    SELECT
      g,
      1 + ((g - 1) % 100000),
      'TAX-' || lpad(g::text, 9, '0'),
      'Customer ' || g,
      'customer' || g || '@larabench.local',
      (ARRAY['low','medium','high','critical'])[1 + ((g - 1) % 4)],
      CASE WHEN g % 20 = 0 THEN 'inactive' ELSE 'active' END,
      NOW() - ((g % 365) || ' days')::interval,
      NOW()
    FROM generate_series(1, ${ROW_COUNT}::int) AS g
  `;

  console.log(`Seeding ${ROW_COUNT.toLocaleString()} accounts...`);
  await prisma.$executeRaw`
    INSERT INTO accounts (id, customer_id, institution_id, account_number, account_type, currency, balance_cents, status, created_at, updated_at)
    SELECT
      g,
      g,
      1 + ((g - 1) % 100000),
      'ACC-' || lpad(g::text, 10, '0'),
      (ARRAY['checking','savings','investment','business'])[1 + ((g - 1) % 4)],
      (ARRAY['USD','BRL','EUR','GBP','JPY'])[1 + ((g - 1) % 5)],
      ((g::bigint * 7919) % 50000000)::bigint,
      CASE WHEN g % 25 = 0 THEN 'frozen' ELSE 'open' END,
      NOW() - ((g % 365) || ' days')::interval,
      NOW()
    FROM generate_series(1, ${ROW_COUNT}::int) AS g
  `;

  console.log(`Seeding ${ROW_COUNT.toLocaleString()} ledger_entries...`);
  await prisma.$executeRaw`
    INSERT INTO ledger_entries (id, account_id, reference_code, entry_type, amount_cents, currency, category, description, occurred_at, created_at, updated_at)
    SELECT
      g,
      g,
      'REF-' || lpad(g::text, 10, '0'),
      CASE WHEN g % 2 = 0 THEN 'credit' ELSE 'debit' END,
      100 + ((g::bigint * 104729) % 5000000)::bigint,
      (ARRAY['USD','BRL','EUR','GBP','JPY'])[1 + ((g - 1) % 5)],
      (ARRAY['transfer','payroll','invoice','refund','fee','interest'])[1 + ((g - 1) % 6)],
      'Financial ledger entry #' || g,
      NOW() - ((g % 365) || ' days')::interval,
      NOW() - ((g % 365) || ' days')::interval,
      NOW()
    FROM generate_series(1, ${ROW_COUNT}::int) AS g
  `;

  console.log(`Seeding ${ROW_COUNT.toLocaleString()} settlements...`);
  await prisma.$executeRaw`
    INSERT INTO settlements (id, ledger_entry_id, account_id, institution_id, status, settled_amount_cents, fee_cents, settlement_batch, settled_at, created_at, updated_at)
    SELECT
      g,
      g,
      g,
      1 + ((g - 1) % 100000),
      (ARRAY['settled','settled','settled','pending','failed'])[1 + ((g - 1) % 5)],
      100 + ((g::bigint * 104729) % 5000000)::bigint,
      10 + ((g::bigint * 31) % 2500)::bigint,
      'BATCH-' || lpad(((g - 1) / 1000 + 1)::text, 5, '0'),
      NOW() - ((g % 90) || ' days')::interval,
      NOW() - ((g % 90) || ' days')::interval,
      NOW()
    FROM generate_series(1, ${ROW_COUNT}::int) AS g
  `;

  for (const tbl of ['institutions', 'customers', 'accounts', 'ledger_entries', 'settlements']) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${tbl}', 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), true)`
    );
  }
  await prisma.$executeRawUnsafe('ANALYZE');
  console.log('Express + Prisma seeding completed.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
