import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  username: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255 })
  password: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('institutions')
@Index('idx_institutions_country', ['country'])
export class Institution {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'varchar', length: 32, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'char', length: 2 })
  country: string;

  @Column({ name: 'swift_code', type: 'varchar', length: 16 })
  swiftCode: string;

  @Column({ type: 'varchar', length: 24 })
  status: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => Customer, (c) => c.institution)
  customers: Customer[];

  @OneToMany(() => Account, (a) => a.institution)
  accounts: Account[];

  @OneToMany(() => Settlement, (s) => s.institution)
  settlements: Settlement[];
}

@Entity('customers')
@Index('idx_customers_institution_id', ['institutionId'])
@Index('idx_customers_risk_tier', ['riskTier'])
export class Customer {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'institution_id', type: 'bigint' })
  institutionId: string;

  @Column({ name: 'tax_id', type: 'varchar', length: 40 })
  taxId: string;

  @Column({ name: 'full_name', type: 'varchar', length: 160 })
  fullName: string;

  @Column({ type: 'varchar', length: 200 })
  email: string;

  @Column({ name: 'risk_tier', type: 'varchar', length: 16 })
  riskTier: string;

  @Column({ type: 'varchar', length: 24 })
  status: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Institution, (i) => i.customers)
  @JoinColumn({ name: 'institution_id' })
  institution: Institution;

  @OneToMany(() => Account, (a) => a.customer)
  accounts: Account[];
}

@Entity('accounts')
@Index('idx_accounts_customer_id', ['customerId'])
@Index('idx_accounts_institution_id', ['institutionId'])
@Index('idx_accounts_currency_type', ['currency', 'accountType'])
export class Account {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'customer_id', type: 'bigint' })
  customerId: string;

  @Column({ name: 'institution_id', type: 'bigint' })
  institutionId: string;

  @Column({ name: 'account_number', type: 'varchar', length: 40 })
  accountNumber: string;

  @Column({ name: 'account_type', type: 'varchar', length: 24 })
  accountType: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ name: 'balance_cents', type: 'bigint' })
  balanceCents: string;

  @Column({ type: 'varchar', length: 24 })
  status: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Customer, (c) => c.accounts)
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @ManyToOne(() => Institution, (i) => i.accounts)
  @JoinColumn({ name: 'institution_id' })
  institution: Institution;

  @OneToMany(() => LedgerEntry, (l) => l.account)
  ledgerEntries: LedgerEntry[];

  @OneToMany(() => Settlement, (s) => s.account)
  settlements: Settlement[];
}

@Entity('ledger_entries')
@Index('idx_ledger_entries_account_id', ['accountId'])
@Index('idx_ledger_entries_occurred_at', ['occurredAt'])
export class LedgerEntry {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'account_id', type: 'bigint' })
  accountId: string;

  @Column({ name: 'reference_code', type: 'varchar', length: 48 })
  referenceCode: string;

  @Column({ name: 'entry_type', type: 'varchar', length: 16 })
  entryType: string;

  @Column({ name: 'amount_cents', type: 'bigint' })
  amountCents: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ type: 'varchar', length: 32 })
  category: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'occurred_at', type: 'timestamptz' })
  occurredAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Account, (a) => a.ledgerEntries)
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @OneToMany(() => Settlement, (s) => s.ledgerEntry)
  settlements: Settlement[];
}

@Entity('settlements')
@Index('idx_settlements_ledger_entry_id', ['ledgerEntryId'])
@Index('idx_settlements_account_id', ['accountId'])
@Index('idx_settlements_institution_id', ['institutionId'])
@Index('idx_settlements_status_settled_at', ['status', 'settledAt'])
@Index('idx_settlements_inst_status_settled_at', ['institutionId', 'status', 'settledAt'])
export class Settlement {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'ledger_entry_id', type: 'bigint' })
  ledgerEntryId: string;

  @Column({ name: 'account_id', type: 'bigint' })
  accountId: string;

  @Column({ name: 'institution_id', type: 'bigint' })
  institutionId: string;

  @Column({ type: 'varchar', length: 24 })
  status: string;

  @Column({ name: 'settled_amount_cents', type: 'bigint' })
  settledAmountCents: string;

  @Column({ name: 'fee_cents', type: 'bigint' })
  feeCents: string;

  @Column({ name: 'settlement_batch', type: 'varchar', length: 32 })
  settlementBatch: string;

  @Column({ name: 'settled_at', type: 'timestamptz' })
  settledAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => LedgerEntry, (l) => l.settlements)
  @JoinColumn({ name: 'ledger_entry_id' })
  ledgerEntry: LedgerEntry;

  @ManyToOne(() => Account, (a) => a.settlements)
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @ManyToOne(() => Institution, (i) => i.settlements)
  @JoinColumn({ name: 'institution_id' })
  institution: Institution;
}

export const ALL_ENTITIES = [User, Institution, Customer, Account, LedgerEntry, Settlement];
