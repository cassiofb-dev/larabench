package seeders

import (
	"context"
	"fmt"
	"os"
	"strconv"

	laravel "go.laravel.com"
	"go.laravel.com/db"
	"go.laravel.com/hash"
)

var All = []laravel.Seeder{
	{Name: "database", Run: database, WithoutEvents: true},
}

func database(ctx context.Context) error {
	rowCount := 1000000
	if raw := os.Getenv("SEED_ROWS"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			rowCount = n
		}
	}

	pwHash, err := hash.Make(ctx, "test")
	if err != nil {
		return err
	}

	if _, err := db.Exec(
		ctx,
		`INSERT INTO users (username, email, password, created_at, updated_at) VALUES (?, ?, ?, NOW(), NOW()) ON CONFLICT (username) DO NOTHING`,
		"test", "test@larabench.local", pwHash,
	); err != nil {
		return err
	}

	existing, err := db.Table("institutions").Count(ctx)
	if err != nil {
		return err
	}
	if int(existing) >= rowCount {
		return nil
	}

	if _, err := db.Exec(ctx, `TRUNCATE settlements, ledger_entries, accounts, customers, institutions RESTART IDENTITY CASCADE`); err != nil {
		return err
	}

	queries := []string{
		`INSERT INTO institutions (id, code, name, country, swift_code, status, created_at, updated_at)
		 SELECT g, 'INST-' || lpad(g::text, 7, '0'), 'Institution ' || g,
		   (ARRAY['US','BR','GB','DE','JP','FR','CA','AU','SG','NL'])[1 + ((g - 1) % 10)],
		   'SW' || lpad((g % 1000000)::text, 6, '0') || 'XX',
		   CASE WHEN g % 10 = 0 THEN 'pending' WHEN g % 33 = 0 THEN 'suspended' ELSE 'active' END,
		   NOW() - ((g % 365) || ' days')::interval, NOW()
		 FROM generate_series(1, ?::int) AS g`,
		`INSERT INTO customers (id, institution_id, tax_id, full_name, email, risk_tier, status, created_at, updated_at)
		 SELECT g, 1 + ((g - 1) % 100000), 'TAX-' || lpad(g::text, 9, '0'), 'Customer ' || g,
		   'customer' || g || '@larabench.local',
		   (ARRAY['low','medium','high','critical'])[1 + ((g - 1) % 4)],
		   CASE WHEN g % 20 = 0 THEN 'inactive' ELSE 'active' END,
		   NOW() - ((g % 365) || ' days')::interval, NOW()
		 FROM generate_series(1, ?::int) AS g`,
		`INSERT INTO accounts (id, customer_id, institution_id, account_number, account_type, currency, balance_cents, status, created_at, updated_at)
		 SELECT g, g, 1 + ((g - 1) % 100000), 'ACC-' || lpad(g::text, 10, '0'),
		   (ARRAY['checking','savings','investment','business'])[1 + ((g - 1) % 4)],
		   (ARRAY['USD','BRL','EUR','GBP','JPY'])[1 + ((g - 1) % 5)],
		   ((g::bigint * 7919) % 50000000)::bigint,
		   CASE WHEN g % 25 = 0 THEN 'frozen' ELSE 'open' END,
		   NOW() - ((g % 365) || ' days')::interval, NOW()
		 FROM generate_series(1, ?::int) AS g`,
		`INSERT INTO ledger_entries (id, account_id, reference_code, entry_type, amount_cents, currency, category, description, occurred_at, created_at, updated_at)
		 SELECT g, g, 'REF-' || lpad(g::text, 10, '0'),
		   CASE WHEN g % 2 = 0 THEN 'credit' ELSE 'debit' END,
		   100 + ((g::bigint * 104729) % 5000000)::bigint,
		   (ARRAY['USD','BRL','EUR','GBP','JPY'])[1 + ((g - 1) % 5)],
		   (ARRAY['transfer','payroll','invoice','refund','fee','interest'])[1 + ((g - 1) % 6)],
		   'Financial ledger entry #' || g,
		   NOW() - ((g % 365) || ' days')::interval, NOW() - ((g % 365) || ' days')::interval, NOW()
		 FROM generate_series(1, ?::int) AS g`,
		`INSERT INTO settlements (id, ledger_entry_id, account_id, institution_id, status, settled_amount_cents, fee_cents, settlement_batch, settled_at, created_at, updated_at)
		 SELECT g, g, g, 1 + ((g - 1) % 100000),
		   (ARRAY['settled','settled','settled','pending','failed'])[1 + ((g - 1) % 5)],
		   100 + ((g::bigint * 104729) % 5000000)::bigint,
		   10 + ((g::bigint * 31) % 2500)::bigint,
		   'BATCH-' || lpad(((g - 1) / 1000 + 1)::text, 5, '0'),
		   NOW() - ((g % 90) || ' days')::interval, NOW() - ((g % 90) || ' days')::interval, NOW()
		 FROM generate_series(1, ?::int) AS g`,
	}

	for _, q := range queries {
		if _, err := db.Exec(ctx, q, rowCount); err != nil {
			return err
		}
	}

	for _, tbl := range []string{"institutions", "customers", "accounts", "ledger_entries", "settlements"} {
		sql := fmt.Sprintf("SELECT setval(pg_get_serial_sequence('%s', 'id'), COALESCE((SELECT MAX(id) FROM %s), 1), true)", tbl, tbl)
		if _, err := db.Exec(ctx, sql); err != nil {
			return err
		}
	}

	_, err = db.Exec(ctx, "ANALYZE")
	return err
}
