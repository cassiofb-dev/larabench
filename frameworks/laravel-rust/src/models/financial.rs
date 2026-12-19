use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "institutions")]
pub struct Institution {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub country: String,
    pub swift_code: String,
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "customers")]
pub struct Customer {
    pub id: i64,
    pub institution_id: i64,
    pub tax_id: String,
    pub full_name: String,
    pub email: String,
    pub risk_tier: String,
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "accounts")]
pub struct Account {
    pub id: i64,
    pub customer_id: i64,
    pub institution_id: i64,
    pub account_number: String,
    pub account_type: String,
    pub currency: String,
    pub balance_cents: i64,
    pub status: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "ledger_entries")]
pub struct LedgerEntry {
    pub id: i64,
    pub account_id: i64,
    pub reference_code: String,
    pub entry_type: String,
    pub amount_cents: i64,
    pub currency: String,
    pub category: String,
    pub description: String,
    pub occurred_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[model(table = "settlements")]
pub struct Settlement {
    pub id: i64,
    pub ledger_entry_id: i64,
    pub account_id: i64,
    pub institution_id: i64,
    pub status: String,
    pub settled_amount_cents: i64,
    pub fee_cents: i64,
    pub settlement_batch: String,
    pub settled_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
