package models

import "time"

type Institution struct {
	ID        int64     `json:"id"`
	Code      string    `json:"code"`
	Name      string    `json:"name"`
	Country   string    `json:"country"`
	SwiftCode string    `json:"swift_code"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (Institution) TableName() string { return "institutions" }

type Customer struct {
	ID            int64     `json:"id"`
	InstitutionID int64     `json:"institution_id"`
	TaxID         string    `json:"tax_id"`
	FullName      string    `json:"full_name"`
	Email         string    `json:"email"`
	RiskTier      string    `json:"risk_tier"`
	Status        string    `json:"status"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (Customer) TableName() string { return "customers" }

type Account struct {
	ID            int64     `json:"id"`
	CustomerID    int64     `json:"customer_id"`
	InstitutionID int64     `json:"institution_id"`
	AccountNumber string    `json:"account_number"`
	AccountType   string    `json:"account_type"`
	Currency      string    `json:"currency"`
	BalanceCents  int64     `json:"balance_cents"`
	Status        string    `json:"status"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (Account) TableName() string { return "accounts" }

type LedgerEntry struct {
	ID            int64     `json:"id"`
	AccountID     int64     `json:"account_id"`
	ReferenceCode string    `json:"reference_code"`
	EntryType     string    `json:"entry_type"`
	AmountCents   int64     `json:"amount_cents"`
	Currency      string    `json:"currency"`
	Category      string    `json:"category"`
	Description   string    `json:"description"`
	OccurredAt    time.Time `json:"occurred_at"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (LedgerEntry) TableName() string { return "ledger_entries" }

type Settlement struct {
	ID                 int64     `json:"id"`
	LedgerEntryID      int64     `json:"ledger_entry_id"`
	AccountID          int64     `json:"account_id"`
	InstitutionID      int64     `json:"institution_id"`
	Status             string    `json:"status"`
	SettledAmountCents int64     `json:"settled_amount_cents"`
	FeeCents           int64     `json:"fee_cents"`
	SettlementBatch    string    `json:"settlement_batch"`
	SettledAt          time.Time `json:"settled_at"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}

func (Settlement) TableName() string { return "settlements" }
