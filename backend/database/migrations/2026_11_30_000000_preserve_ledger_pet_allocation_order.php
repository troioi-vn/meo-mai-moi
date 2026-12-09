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
    }

    public function down(): void
    {
        Schema::table('ledger_transaction_pets', function (Blueprint $table): void {
            $table->dropColumn('pet_id_snapshot');
        });
    }
};
