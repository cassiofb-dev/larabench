CREATE TABLE "users" (
    "id" BIGSERIAL NOT NULL,
    "username" VARCHAR(100) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "institutions" (
    "id" BIGSERIAL NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "country" CHAR(2) NOT NULL,
    "swift_code" VARCHAR(16) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "institutions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "institutions_code_key" ON "institutions"("code");
CREATE INDEX "idx_institutions_country" ON "institutions"("country");

CREATE TABLE "customers" (
    "id" BIGSERIAL NOT NULL,
    "institution_id" BIGINT NOT NULL,
    "tax_id" VARCHAR(40) NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "email" VARCHAR(200) NOT NULL,
    "risk_tier" VARCHAR(16) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "customers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "customers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_customers_institution_id" ON "customers"("institution_id");
CREATE INDEX "idx_customers_risk_tier" ON "customers"("risk_tier");

CREATE TABLE "accounts" (
    "id" BIGSERIAL NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "institution_id" BIGINT NOT NULL,
    "account_number" VARCHAR(40) NOT NULL,
    "account_type" VARCHAR(24) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "balance_cents" BIGINT NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "accounts_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "accounts_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_accounts_customer_id" ON "accounts"("customer_id");
CREATE INDEX "idx_accounts_institution_id" ON "accounts"("institution_id");
CREATE INDEX "idx_accounts_currency_type" ON "accounts"("currency", "account_type");

CREATE TABLE "ledger_entries" (
    "id" BIGSERIAL NOT NULL,
    "account_id" BIGINT NOT NULL,
    "reference_code" VARCHAR(48) NOT NULL,
    "entry_type" VARCHAR(16) NOT NULL,
    "amount_cents" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "category" VARCHAR(32) NOT NULL,
    "description" TEXT NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_ledger_entries_account_id" ON "ledger_entries"("account_id");
CREATE INDEX "idx_ledger_entries_occurred_at" ON "ledger_entries"("occurred_at");

CREATE TABLE "settlements" (
    "id" BIGSERIAL NOT NULL,
    "ledger_entry_id" BIGINT NOT NULL,
    "account_id" BIGINT NOT NULL,
    "institution_id" BIGINT NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "settled_amount_cents" BIGINT NOT NULL,
    "fee_cents" BIGINT NOT NULL,
    "settlement_batch" VARCHAR(32) NOT NULL,
    "settled_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "settlements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "settlements_ledger_entry_id_fkey" FOREIGN KEY ("ledger_entry_id") REFERENCES "ledger_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "settlements_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "settlements_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "idx_settlements_ledger_entry_id" ON "settlements"("ledger_entry_id");
CREATE INDEX "idx_settlements_account_id" ON "settlements"("account_id");
CREATE INDEX "idx_settlements_institution_id" ON "settlements"("institution_id");
CREATE INDEX "idx_settlements_status_settled_at" ON "settlements"("status", "settled_at");
CREATE INDEX "idx_settlements_inst_status_settled_at" ON "settlements"("institution_id", "status", "settled_at");
