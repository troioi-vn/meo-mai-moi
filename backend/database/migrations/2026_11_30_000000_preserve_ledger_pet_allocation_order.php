<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ledger_transaction_pets', function (Blueprint $table): void {
            // Keep the allocation order after a hard delete clears the foreign key.
            $table->unsignedBigInteger('pet_id_snapshot')->nullable();
        });

        DB::table('ledger_transaction_pets')
            ->whereNotNull('pet_id')
            ->update(['pet_id_snapshot' => DB::raw('pet_id')]);

        // Both app versions can insert links while traffic switches between slots.
        // migrate:fresh drops the table and trigger, but PostgreSQL keeps the function.
        DB::unprepared(<<<'SQL'
            CREATE OR REPLACE FUNCTION capture_ledger_transaction_pet_id() RETURNS trigger
            LANGUAGE plpgsql AS $$
            BEGIN
                NEW.pet_id_snapshot := NEW.pet_id;
                RETURN NEW;
            END;
            $$;

            CREATE TRIGGER capture_ledger_transaction_pet_id
                BEFORE INSERT ON ledger_transaction_pets
                FOR EACH ROW EXECUTE FUNCTION capture_ledger_transaction_pet_id();
            SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
            DROP TRIGGER capture_ledger_transaction_pet_id ON ledger_transaction_pets;
            DROP FUNCTION capture_ledger_transaction_pet_id();
            SQL);

        Schema::table('ledger_transaction_pets', function (Blueprint $table): void {
            $table->dropColumn('pet_id_snapshot');
        });
    }
};
