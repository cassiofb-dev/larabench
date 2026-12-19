const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const PORT = parseInt(process.env.PORT || '8000', 10);
const JWT_SECRET = process.env.JWT_SECRET || 'larabench-benchmark-secret-key-change-in-prod';

const prisma = new PrismaClient({
  log: [],
});

const app = express();
app.disable('x-powered-by');
app.use(express.json());

const CSV_HEADER =
  'settlement_id,settlement_batch,status,settled_amount_cents,fee_cents,settled_at,ledger_entry_id,reference_code,entry_type,amount_cents,category,account_id,account_number,account_type,currency,customer_id,full_name,risk_tier,institution_id,institution_code,institution_name,country\n';

function csvCell(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const serInst = (r) => ({
  id: Number(r.id),
  code: r.code,
  name: r.name,
  country: r.country.trim(),
  swift_code: r.swiftCode,
  status: r.status,
  created_at: r.createdAt.toISOString(),
  updated_at: r.updatedAt.toISOString(),
});

const serCust = (r) => ({
  id: Number(r.id),
  institution_id: Number(r.institutionId),
  tax_id: r.taxId,
  full_name: r.fullName,
  email: r.email,
  risk_tier: r.riskTier,
  status: r.status,
  created_at: r.createdAt.toISOString(),
  updated_at: r.updatedAt.toISOString(),
});

const serAcct = (r) => ({
  id: Number(r.id),
  customer_id: Number(r.customerId),
  institution_id: Number(r.institutionId),
  account_number: r.accountNumber,
  account_type: r.accountType,
  currency: r.currency.trim(),
  balance_cents: Number(r.balanceCents),
  status: r.status,
  created_at: r.createdAt.toISOString(),
  updated_at: r.updatedAt.toISOString(),
});

const serEntry = (r) => ({
  id: Number(r.id),
  account_id: Number(r.accountId),
  reference_code: r.referenceCode,
  entry_type: r.entryType,
  amount_cents: Number(r.amountCents),
  currency: r.currency.trim(),
  category: r.category,
  description: r.description,
  occurred_at: r.occurredAt.toISOString(),
  created_at: r.createdAt.toISOString(),
  updated_at: r.updatedAt.toISOString(),
});

const serSett = (r) => ({
  id: Number(r.id),
  ledger_entry_id: Number(r.ledgerEntryId),
  account_id: Number(r.accountId),
  institution_id: Number(r.institutionId),
  status: r.status,
  settled_amount_cents: Number(r.settledAmountCents),
  fee_cents: Number(r.feeCents),
  settlement_batch: r.settlementBatch,
  settled_at: r.settledAt.toISOString(),
  created_at: r.createdAt.toISOString(),
  updated_at: r.updatedAt.toISOString(),
});

// UC1: Hello World JSON
app.get('/api/hello', (_req, res) => {
  res.json({ message: 'Hello, World!' });
});

// UC2: Simple Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const user = await prisma.user.findUnique({ where: { username: String(username) } });
  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const ok = await bcrypt.compare(String(password), user.password);
  if (!ok) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const token = jwt.sign(
    { sub: String(user.id), username: user.username },
    JWT_SECRET,
    { expiresIn: '24h' }
  );

  return res.json({
    token,
    user: { id: Number(user.id), username: user.username, email: user.email },
  });
});

// UC5: Simple return with 5 models
app.get('/api/simple', async (_req, res) => {
  const [institutions, customers, accounts, ledgerEntries, settlements] = await Promise.all([
    prisma.institution.findMany({ orderBy: { id: 'asc' }, take: 20 }),
    prisma.customer.findMany({ orderBy: { id: 'asc' }, take: 20 }),
    prisma.account.findMany({ orderBy: { id: 'asc' }, take: 20 }),
    prisma.ledgerEntry.findMany({ orderBy: { id: 'asc' }, take: 20 }),
    prisma.settlement.findMany({ orderBy: { id: 'asc' }, take: 20 }),
  ]);

  res.json({
    institutions: institutions.map(serInst),
    customers: customers.map(serCust),
    accounts: accounts.map(serAcct),
    ledger_entries: ledgerEntries.map(serEntry),
    settlements: settlements.map(serSett),
  });
});

// UC6: Paginated return with 5 models
app.get('/api/paginated', async (req, res) => {
  const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(String(req.query.per_page || '25'), 10) || 25));
  const skip = (page - 1) * perPage;
  const take = perPage + 1;

  const [institutions, customers, accounts, ledgerEntries, settlements] = await Promise.all([
    prisma.institution.findMany({ orderBy: { id: 'asc' }, skip, take }),
    prisma.customer.findMany({ orderBy: { id: 'asc' }, skip, take }),
    prisma.account.findMany({ orderBy: { id: 'asc' }, skip, take }),
    prisma.ledgerEntry.findMany({ orderBy: { id: 'asc' }, skip, take }),
    prisma.settlement.findMany({ orderBy: { id: 'asc' }, skip, take }),
  ]);

  const pack = (rows, ser) => ({
    data: rows.slice(0, perPage).map(ser),
    has_more: rows.length > perPage,
  });

  res.json({
    page,
    per_page: perPage,
    institutions: pack(institutions, serInst),
    customers: pack(customers, serCust),
    accounts: pack(accounts, serAcct),
    ledger_entries: pack(ledgerEntries, serEntry),
    settlements: pack(settlements, serSett),
  });
});

// UC7: Complex 5-model aggregation
app.get('/api/complex', async (req, res) => {
  const country = String(req.query.country || 'US').toUpperCase().slice(0, 2);
  const status = String(req.query.status || 'settled');
  const days = Math.min(365, Math.max(1, parseInt(String(req.query.days || '30'), 10) || 30));
  const since = new Date(Date.now() - days * 86400 * 1000);

  const [summaryRows, topRows] = await Promise.all([
    prisma.$queryRaw`
      SELECT
        i.country,
        c.risk_tier,
        a.currency,
        a.account_type,
        COUNT(s.id) AS entry_count,
        COALESCE(SUM(s.settled_amount_cents), 0) AS total_settled_cents,
        COALESCE(SUM(s.fee_cents), 0) AS total_fees_cents,
        COALESCE(AVG(l.amount_cents), 0) AS avg_amount_cents,
        COALESCE(MAX(s.settled_amount_cents), 0) AS max_settled_cents
      FROM settlements s
      INNER JOIN ledger_entries l ON s.ledger_entry_id = l.id
      INNER JOIN accounts a ON s.account_id = a.id
      INNER JOIN customers c ON a.customer_id = c.id
      INNER JOIN institutions i ON s.institution_id = i.id
      WHERE i.country = ${country}
        AND s.status = ${status}
        AND s.settled_at >= ${since}
      GROUP BY i.country, c.risk_tier, a.currency, a.account_type
      ORDER BY total_settled_cents DESC
      LIMIT 50
    `,
    prisma.$queryRaw`
      SELECT
        i.id AS institution_id,
        i.code,
        i.name,
        COUNT(DISTINCT c.id) AS customer_count,
        COUNT(DISTINCT a.id) AS account_count,
        COUNT(s.id) AS settlement_count,
        COALESCE(SUM(s.settled_amount_cents), 0) AS total_settled_cents
      FROM settlements s
      INNER JOIN ledger_entries l ON s.ledger_entry_id = l.id
      INNER JOIN accounts a ON s.account_id = a.id
      INNER JOIN customers c ON a.customer_id = c.id
      INNER JOIN institutions i ON s.institution_id = i.id
      WHERE i.country = ${country}
        AND s.status = ${status}
        AND s.settled_at >= ${since}
      GROUP BY i.id, i.code, i.name
      ORDER BY total_settled_cents DESC
      LIMIT 10
    `,
  ]);

  res.json({
    filters: { country, status, days },
    summary: summaryRows.map((r) => ({
      country: String(r.country).trim(),
      risk_tier: r.risk_tier,
      currency: String(r.currency).trim(),
      account_type: r.account_type,
      entry_count: Number(r.entry_count),
      total_settled_cents: Number(r.total_settled_cents),
      total_fees_cents: Number(r.total_fees_cents),
      avg_amount_cents: Number(r.avg_amount_cents),
      max_settled_cents: Number(r.max_settled_cents),
    })),
    top_institutions: topRows.map((r) => ({
      institution_id: Number(r.institution_id),
      code: r.code,
      name: r.name,
      customer_count: Number(r.customer_count),
      account_count: Number(r.account_count),
      settlement_count: Number(r.settlement_count),
      total_settled_cents: Number(r.total_settled_cents),
    })),
  });
});

// UC8: CSV Report Generator
app.get('/api/report/csv', async (req, res) => {
  const limit = Math.min(100000, Math.max(1, parseInt(String(req.query.limit || '10000'), 10) || 10000));
  const country = String(req.query.country || 'US').toUpperCase().slice(0, 2);

  const rows = await prisma.settlement.findMany({
    where: { institution: { country } },
    orderBy: { id: 'asc' },
    take: limit,
    include: {
      ledgerEntry: true,
      account: { include: { customer: true } },
      institution: true,
    },
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="financial_report.csv"');
  res.write(CSV_HEADER);

  let chunk = '';
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    chunk +=
      [
        r.id,
        r.settlementBatch,
        r.status,
        r.settledAmountCents,
        r.feeCents,
        r.settledAt.toISOString(),
        r.ledgerEntry.id,
        r.ledgerEntry.referenceCode,
        r.ledgerEntry.entryType,
        r.ledgerEntry.amountCents,
        r.ledgerEntry.category,
        r.account.id,
        r.account.accountNumber,
        r.account.accountType,
        r.account.currency.trim(),
        r.account.customer.id,
        r.account.customer.fullName,
        r.account.customer.riskTier,
        r.institution.id,
        r.institution.code,
        r.institution.name,
        r.institution.country.trim(),
      ]
        .map(csvCell)
        .join(',') + '\n';

    if ((i + 1) % 500 === 0) {
      res.write(chunk);
      chunk = '';
    }
  }
  if (chunk.length > 0) {
    res.write(chunk);
  }
  res.end();
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Express + Prisma listening on http://127.0.0.1:${PORT}`);
});
