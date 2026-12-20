<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->bigInteger('telegram_link_token_issued_at_ms')->nullable();
        });

        // Remember a deliberate disconnect even after the user changes email.
        // No account reference or profile data is needed.
        Schema::create('telegram_disconnects', function (Blueprint $table): void {
            $table->bigInteger('telegram_user_id')->primary();
            $table->bigInteger('disconnected_at_ms');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_disconnects');
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('telegram_link_token_issued_at_ms');
        });
    }
};
