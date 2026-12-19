"""Create users and 5 financial tables

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-18
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("username", sa.String(100), nullable=False, unique=True),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("password", sa.String(255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    op.create_table(
        "institutions",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("code", sa.String(32), nullable=False, unique=True),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("country", sa.CHAR(2), nullable=False),
        sa.Column("swift_code", sa.String(16), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_institutions_country", "institutions", ["country"])

    op.create_table(
        "customers",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("institution_id", sa.BigInteger(), sa.ForeignKey("institutions.id"), nullable=False),
        sa.Column("tax_id", sa.String(40), nullable=False),
        sa.Column("full_name", sa.String(160), nullable=False),
        sa.Column("email", sa.String(200), nullable=False),
        sa.Column("risk_tier", sa.String(16), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_customers_institution_id", "customers", ["institution_id"])
    op.create_index("idx_customers_risk_tier", "customers", ["risk_tier"])

    op.create_table(
        "accounts",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("customer_id", sa.BigInteger(), sa.ForeignKey("customers.id"), nullable=False),
        sa.Column("institution_id", sa.BigInteger(), sa.ForeignKey("institutions.id"), nullable=False),
        sa.Column("account_number", sa.String(40), nullable=False),
        sa.Column("account_type", sa.String(24), nullable=False),
        sa.Column("currency", sa.CHAR(3), nullable=False),
        sa.Column("balance_cents", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_accounts_customer_id", "accounts", ["customer_id"])
    op.create_index("idx_accounts_institution_id", "accounts", ["institution_id"])
    op.create_index("idx_accounts_currency_type", "accounts", ["currency", "account_type"])

    op.create_table(
        "ledger_entries",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("account_id", sa.BigInteger(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("reference_code", sa.String(48), nullable=False),
        sa.Column("entry_type", sa.String(16), nullable=False),
        sa.Column("amount_cents", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.CHAR(3), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_ledger_entries_account_id", "ledger_entries", ["account_id"])
    op.create_index("idx_ledger_entries_occurred_at", "ledger_entries", ["occurred_at"])

    op.create_table(
        "settlements",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("ledger_entry_id", sa.BigInteger(), sa.ForeignKey("ledger_entries.id"), nullable=False),
        sa.Column("account_id", sa.BigInteger(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("institution_id", sa.BigInteger(), sa.ForeignKey("institutions.id"), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("settled_amount_cents", sa.BigInteger(), nullable=False),
        sa.Column("fee_cents", sa.BigInteger(), nullable=False),
        sa.Column("settlement_batch", sa.String(32), nullable=False),
        sa.Column("settled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("idx_settlements_ledger_entry_id", "settlements", ["ledger_entry_id"])
    op.create_index("idx_settlements_account_id", "settlements", ["account_id"])
    op.create_index("idx_settlements_institution_id", "settlements", ["institution_id"])
    op.create_index("idx_settlements_status_settled_at", "settlements", ["status", "settled_at"])
    op.create_index(
        "idx_settlements_inst_status_settled_at",
        "settlements",
        ["institution_id", "status", "settled_at"],
    )


def downgrade() -> None:
    op.drop_table("settlements")
    op.drop_table("ledger_entries")
    op.drop_table("accounts")
    op.drop_table("customers")
    op.drop_table("institutions")
    op.drop_table("users")
