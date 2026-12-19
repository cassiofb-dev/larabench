import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Response } from 'express';
import * as jwt from 'jsonwebtoken';
import { Repository } from 'typeorm';
import { Account, Customer, Institution, LedgerEntry, Settlement, User } from './entities';

const JWT_SECRET = process.env.JWT_SECRET || 'larabench-benchmark-secret-key-change-in-prod';

const CSV_HEADER =
  'settlement_id,settlement_batch,status,settled_amount_cents,fee_cents,settled_at,ledger_entry_id,reference_code,entry_type,amount_cents,category,account_id,account_number,account_type,currency,customer_id,full_name,risk_tier,institution_id,institution_code,institution_name,country\n';

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const serInst = (r: Institution) => ({
  id: Number(r.id),
  code: r.code,
  name: r.name,
  country: r.country.trim(),
  swift_code: r.swiftCode,
  status: r.status,
  created_at: r.createdAt.toISOString(),
  updated_at: r.updatedAt.toISOString(),
});

const serCust = (r: Customer) => ({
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

const serAcct = (r: Account) => ({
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

const serEntry = (r: LedgerEntry) => ({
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

const serSett = (r: Settlement) => ({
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

@Controller('api')
export class AppController {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Institution) private readonly institutions: Repository<Institution>,
    @InjectRepository(Customer) private readonly customers: Repository<Customer>,
    @InjectRepository(Account) private readonly accounts: Repository<Account>,
    @InjectRepository(LedgerEntry) private readonly ledgerEntries: Repository<LedgerEntry>,
    @InjectRepository(Settlement) private readonly settlements: Repository<Settlement>,
  ) {}

  @Get('hello')
  hello() {
    return { message: 'Hello, World!' };
  }

  @Post('login')
  async login(@Body() body: { username?: string; password?: string }, @Res() res: Response) {
    const username = body?.username;
    const password = body?.password;
    if (!username || !password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = await this.users.findOne({ where: { username: String(username) } });
    if (!user || !(await bcrypt.compare(String(password), user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { sub: String(user.id), username: user.username },
      JWT_SECRET,
      { expiresIn: '24h' },
    );
    return res.status(200).json({
      token,
      user: { id: Number(user.id), username: user.username, email: user.email },
    });
  }

  @Get('simple')
  async simple() {
    const [institutions, customers, accounts, ledgerEntries, settlements] = await Promise.all([
      this.institutions.find({ order: { id: 'ASC' }, take: 20 }),
      this.customers.find({ order: { id: 'ASC' }, take: 20 }),
      this.accounts.find({ order: { id: 'ASC' }, take: 20 }),
      this.ledgerEntries.find({ order: { id: 'ASC' }, take: 20 }),
      this.settlements.find({ order: { id: 'ASC' }, take: 20 }),
    ]);

    return {
      institutions: institutions.map(serInst),
      customers: customers.map(serCust),
      accounts: accounts.map(serAcct),
      ledger_entries: ledgerEntries.map(serEntry),
      settlements: settlements.map(serSett),
    };
  }

  @Get('paginated')
  async paginated(@Query('page') pageParam?: string, @Query('per_page') perPageParam?: string) {
    const page = Math.max(1, parseInt(pageParam || '1', 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(perPageParam || '25', 10) || 25));
    const skip = (page - 1) * perPage;
    const take = perPage + 1;

    const [institutions, customers, accounts, ledgerEntries, settlements] = await Promise.all([
      this.institutions.find({ order: { id: 'ASC' }, skip, take }),
      this.customers.find({ order: { id: 'ASC' }, skip, take }),
      this.accounts.find({ order: { id: 'ASC' }, skip, take }),
      this.ledgerEntries.find({ order: { id: 'ASC' }, skip, take }),
      this.settlements.find({ order: { id: 'ASC' }, skip, take }),
    ]);

    const pack = <T>(rows: T[], ser: (r: T) => unknown) => ({
      data: rows.slice(0, perPage).map(ser),
      has_more: rows.length > perPage,
    });

    return {
      page,
      per_page: perPage,
      institutions: pack(institutions, serInst),
      customers: pack(customers, serCust),
      accounts: pack(accounts, serAcct),
      ledger_entries: pack(ledgerEntries, serEntry),
      settlements: pack(settlements, serSett),
    };
  }

  @Get('complex')
  async complex(
    @Query('country') countryParam?: string,
    @Query('status') statusParam?: string,
    @Query('days') daysParam?: string,
  ) {
    const country = (countryParam || 'US').toUpperCase().slice(0, 2);
    const status = statusParam || 'settled';
    const days = Math.min(365, Math.max(1, parseInt(daysParam || '30', 10) || 30));
    const since = new Date(Date.now() - days * 86400 * 1000);

    const [summaryRows, topRows] = await Promise.all([
      this.settlements
        .createQueryBuilder('s')
        .innerJoin('s.ledgerEntry', 'l')
        .innerJoin('s.account', 'a')
        .innerJoin('a.customer', 'c')
        .innerJoin('s.institution', 'i')
        .select('i.country', 'country')
        .addSelect('c.risk_tier', 'risk_tier')
        .addSelect('a.currency', 'currency')
        .addSelect('a.account_type', 'account_type')
        .addSelect('COUNT(s.id)', 'entry_count')
        .addSelect('COALESCE(SUM(s.settled_amount_cents), 0)', 'total_settled_cents')
        .addSelect('COALESCE(SUM(s.fee_cents), 0)', 'total_fees_cents')
        .addSelect('COALESCE(AVG(l.amount_cents), 0)', 'avg_amount_cents')
        .addSelect('COALESCE(MAX(s.settled_amount_cents), 0)', 'max_settled_cents')
        .where('i.country = :country', { country })
        .andWhere('s.status = :status', { status })
        .andWhere('s.settled_at >= :since', { since })
        .groupBy('i.country')
        .addGroupBy('c.risk_tier')
        .addGroupBy('a.currency')
        .addGroupBy('a.account_type')
        .orderBy('total_settled_cents', 'DESC')
        .limit(50)
        .getRawMany(),
      this.settlements
        .createQueryBuilder('s')
        .innerJoin('s.ledgerEntry', 'l')
        .innerJoin('s.account', 'a')
        .innerJoin('a.customer', 'c')
        .innerJoin('s.institution', 'i')
        .select('i.id', 'institution_id')
        .addSelect('i.code', 'code')
        .addSelect('i.name', 'name')
        .addSelect('COUNT(DISTINCT c.id)', 'customer_count')
        .addSelect('COUNT(DISTINCT a.id)', 'account_count')
        .addSelect('COUNT(s.id)', 'settlement_count')
        .addSelect('COALESCE(SUM(s.settled_amount_cents), 0)', 'total_settled_cents')
        .where('i.country = :country', { country })
        .andWhere('s.status = :status', { status })
        .andWhere('s.settled_at >= :since', { since })
        .groupBy('i.id')
        .addGroupBy('i.code')
        .addGroupBy('i.name')
        .orderBy('total_settled_cents', 'DESC')
        .limit(10)
        .getRawMany(),
    ]);

    return {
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
    };
  }

  @Get('report/csv')
  async reportCsv(
    @Query('limit') limitParam: string | undefined,
    @Query('country') countryParam: string | undefined,
    @Res() res: Response,
  ) {
    const limit = Math.min(100000, Math.max(1, parseInt(limitParam || '10000', 10) || 10000));
    const country = (countryParam || 'US').toUpperCase().slice(0, 2);

    const rows = await this.settlements
      .createQueryBuilder('s')
      .innerJoin('s.ledgerEntry', 'l')
      .innerJoin('s.account', 'a')
      .innerJoin('a.customer', 'c')
      .innerJoin('s.institution', 'i')
      .select([
        's.id AS settlement_id',
        's.settlement_batch AS settlement_batch',
        's.status AS status',
        's.settled_amount_cents AS settled_amount_cents',
        's.fee_cents AS fee_cents',
        's.settled_at AS settled_at',
        'l.id AS ledger_entry_id',
        'l.reference_code AS reference_code',
        'l.entry_type AS entry_type',
        'l.amount_cents AS amount_cents',
        'l.category AS category',
        'a.id AS account_id',
        'a.account_number AS account_number',
        'a.account_type AS account_type',
        'a.currency AS currency',
        'c.id AS customer_id',
        'c.full_name AS full_name',
        'c.risk_tier AS risk_tier',
        'i.id AS institution_id',
        'i.code AS institution_code',
        'i.name AS institution_name',
        'i.country AS country',
      ])
      .where('i.country = :country', { country })
      .orderBy('s.id', 'ASC')
      .limit(limit)
      .getRawMany();

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="financial_report.csv"');
    res.write(CSV_HEADER);

    let chunk = '';
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const settledAt = r.settled_at instanceof Date ? r.settled_at.toISOString() : String(r.settled_at);
      chunk +=
        [
          r.settlement_id,
          r.settlement_batch,
          r.status,
          r.settled_amount_cents,
          r.fee_cents,
          settledAt,
          r.ledger_entry_id,
          r.reference_code,
          r.entry_type,
          r.amount_cents,
          r.category,
          r.account_id,
          r.account_number,
          r.account_type,
          String(r.currency).trim(),
          r.customer_id,
          r.full_name,
          r.risk_tier,
          r.institution_id,
          r.institution_code,
          r.institution_name,
          String(r.country).trim(),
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
  }
}
