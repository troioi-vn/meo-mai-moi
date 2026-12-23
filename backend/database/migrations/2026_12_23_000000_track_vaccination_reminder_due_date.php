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
        Schema::table('vaccination_records', function (Blueprint $table): void {
            $table->date('reminder_due_at')->nullable();
        });

        // The scheduler has always looked ahead at most three calendar days.
        // Later dates were rescheduled. The timestamp stores app time (UTC)
        // without a zone, so casting to date preserves the original send day.
        DB::table('vaccination_records')
            ->whereRaw('due_at <= reminder_sent_at::date + 3')
            ->update(['reminder_due_at' => DB::raw('due_at')]);
    }

    public function down(): void
    {
        Schema::table('vaccination_records', function (Blueprint $table): void {
            $table->dropColumn('reminder_due_at');
        });
    }
};
