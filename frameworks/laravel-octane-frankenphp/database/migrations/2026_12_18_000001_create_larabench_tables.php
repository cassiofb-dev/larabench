<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('institutions', function (Blueprint $table) {
            $table->id();
            $table->string('code', 32)->unique();
            $table->string('name', 160);
            $table->char('country', 2);
            $table->string('swift_code', 16);
            $table->string('status', 24);
            $table->timestampsTz();

            $table->index('country', 'idx_institutions_country');
        });

        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('institution_id')->constrained('institutions');
            $table->string('tax_id', 40);
            $table->string('full_name', 160);
            $table->string('email', 200);
            $table->string('risk_tier', 16);
            $table->string('status', 24);
            $table->timestampsTz();

            $table->index('institution_id', 'idx_customers_institution_id');
            $table->index('risk_tier', 'idx_customers_risk_tier');
        });

        Schema::create('accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_id')->constrained('customers');
            $table->foreignId('institution_id')->constrained('institutions');
            $table->string('account_number', 40);
            $table->string('account_type', 24);
            $table->char('currency', 3);
            $table->bigInteger('balance_cents');
            $table->string('status', 24);
            $table->timestampsTz();

            $table->index('customer_id', 'idx_accounts_customer_id');
            $table->index('institution_id', 'idx_accounts_institution_id');
            $table->index(['currency', 'account_type'], 'idx_accounts_currency_type');
        });

        Schema::create('ledger_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('account_id')->constrained('accounts');
            $table->string('reference_code', 48);
            $table->string('entry_type', 16);
            $table->bigInteger('amount_cents');
            $table->char('currency', 3);
            $table->string('category', 32);
            $table->text('description');
            $table->timestampTz('occurred_at');
            $table->timestampsTz();

            $table->index('account_id', 'idx_ledger_entries_account_id');
            $table->index('occurred_at', 'idx_ledger_entries_occurred_at');
        });

        Schema::create('settlements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ledger_entry_id')->constrained('ledger_entries');
            $table->foreignId('account_id')->constrained('accounts');
            $table->foreignId('institution_id')->constrained('institutions');
            $table->string('status', 24);
            $table->bigInteger('settled_amount_cents');
            $table->bigInteger('fee_cents');
            $table->string('settlement_batch', 32);
            $table->timestampTz('settled_at');
            $table->timestampsTz();

            $table->index('ledger_entry_id', 'idx_settlements_ledger_entry_id');
            $table->index('account_id', 'idx_settlements_account_id');
            $table->index('institution_id', 'idx_settlements_institution_id');
            $table->index(['status', 'settled_at'], 'idx_settlements_status_settled_at');
            $table->index(['institution_id', 'status', 'settled_at'], 'idx_settlements_inst_status_settled_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('settlements');
        Schema::dropIfExists('ledger_entries');
        Schema::dropIfExists('accounts');
        Schema::dropIfExists('customers');
        Schema::dropIfExists('institutions');
    }
};
