use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    let stmts = [
        r#"CREATE TABLE IF NOT EXISTS institutions (
            id BIGSERIAL PRIMARY KEY,
            code VARCHAR(32) NOT NULL UNIQUE,
            name VARCHAR(160) NOT NULL,
            country CHAR(2) NOT NULL,
            swift_code VARCHAR(16) NOT NULL,
            status VARCHAR(24) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )"#,
        "CREATE INDEX IF NOT EXISTS idx_institutions_country ON institutions(country)",
        r#"CREATE TABLE IF NOT EXISTS customers (
            id BIGSERIAL PRIMARY KEY,
            institution_id BIGINT NOT NULL REFERENCES institutions(id),
            tax_id VARCHAR(40) NOT NULL,
            full_name VARCHAR(160) NOT NULL,
            email VARCHAR(200) NOT NULL,
            risk_tier VARCHAR(16) NOT NULL,
            status VARCHAR(24) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )"#,
        "CREATE INDEX IF NOT EXISTS idx_customers_institution_id ON customers(institution_id)",
        "CREATE INDEX IF NOT EXISTS idx_customers_risk_tier ON customers(risk_tier)",
        r#"CREATE TABLE IF NOT EXISTS accounts (
            id BIGSERIAL PRIMARY KEY,
            customer_id BIGINT NOT NULL REFERENCES customers(id),
            institution_id BIGINT NOT NULL REFERENCES institutions(id),
            account_number VARCHAR(40) NOT NULL,
            account_type VARCHAR(24) NOT NULL,
            currency CHAR(3) NOT NULL,
            balance_cents BIGINT NOT NULL,
            status VARCHAR(24) NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )"#,
        "CREATE INDEX IF NOT EXISTS idx_accounts_customer_id ON accounts(customer_id)",
        "CREATE INDEX IF NOT EXISTS idx_accounts_institution_id ON accounts(institution_id)",
        "CREATE INDEX IF NOT EXISTS idx_accounts_currency_type ON accounts(currency, account_type)",
        r#"CREATE TABLE IF NOT EXISTS ledger_entries (
            id BIGSERIAL PRIMARY KEY,
            account_id BIGINT NOT NULL REFERENCES accounts(id),
            reference_code VARCHAR(48) NOT NULL,
            entry_type VARCHAR(16) NOT NULL,
            amount_cents BIGINT NOT NULL,
            currency CHAR(3) NOT NULL,
            category VARCHAR(32) NOT NULL,
            description TEXT NOT NULL,
            occurred_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )"#,
        "CREATE INDEX IF NOT EXISTS idx_ledger_entries_account_id ON ledger_entries(account_id)",
        "CREATE INDEX IF NOT EXISTS idx_ledger_entries_occurred_at ON ledger_entries(occurred_at)",
        r#"CREATE TABLE IF NOT EXISTS settlements (
            id BIGSERIAL PRIMARY KEY,
            ledger_entry_id BIGINT NOT NULL REFERENCES ledger_entries(id),
            account_id BIGINT NOT NULL REFERENCES accounts(id),
            institution_id BIGINT NOT NULL REFERENCES institutions(id),
            status VARCHAR(24) NOT NULL,
            settled_amount_cents BIGINT NOT NULL,
            fee_cents BIGINT NOT NULL,
            settlement_batch VARCHAR(32) NOT NULL,
            settled_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )"#,
        "CREATE INDEX IF NOT EXISTS idx_settlements_ledger_entry_id ON settlements(ledger_entry_id)",
        "CREATE INDEX IF NOT EXISTS idx_settlements_account_id ON settlements(account_id)",
        "CREATE INDEX IF NOT EXISTS idx_settlements_institution_id ON settlements(institution_id)",
        "CREATE INDEX IF NOT EXISTS idx_settlements_status_settled_at ON settlements(status, settled_at)",
        "CREATE INDEX IF NOT EXISTS idx_settlements_inst_status_settled_at ON settlements(institution_id, status, settled_at)",
    ];

    for sql in stmts {
        tx.query(laravel::db::AssertSqlSafe(sql)).update().await?;
    }
    Ok(())
}
