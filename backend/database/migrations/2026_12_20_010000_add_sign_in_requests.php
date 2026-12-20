<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('google_email')->nullable();
        });
        Schema::create('sign_in_requests', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('session_hash');
            $table->string('token_hash')->unique();
            $table->string('provider');
            $table->string('action');
            $table->bigInteger('issued_at_ms');
            $table->timestamp('expires_at')->index();
            $table->json('proof')->nullable();
            $table->string('confirmation')->nullable();
            $table->string('error')->nullable();
        });
        Schema::create('pending_emails', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('email');
            $table->string('token_hash')->unique();
            $table->timestamp('expires_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pending_emails');
        Schema::dropIfExists('sign_in_requests');
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('google_email'));
    }
};
