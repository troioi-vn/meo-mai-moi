<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * Account invitations only. Pet, group and ledger sharing lives in
 * resource_invitations and is untouched.
 */
return new class extends Migration
{
    private const PERMISSIONS = [
        'view_any_invitation',
        'view_invitation',
        'create_invitation',
        'update_invitation',
        'delete_invitation',
        'delete_any_invitation',
        'force_delete_invitation',
        'force_delete_any_invitation',
        'restore_invitation',
        'restore_any_invitation',
        'replicate_invitation',
        'reorder_invitation',
    ];

    private const SCOPES = ['invitations:read', 'invitations:write'];

    public function up(): void
    {
        Schema::dropIfExists('invitations');

        DB::table('settings')->where('key', 'invite_only_enabled')->delete();
        Cache::forget('settings.invite_only_enabled');

        // role_has_permissions and model_has_permissions cascade on delete.
        DB::table('permissions')->whereIn('name', self::PERMISSIONS)->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $this->stripScopes('mcp_agent_clients', 'scopes', 'json');
        $this->stripScopes('personal_access_tokens', 'abilities', 'text');
    }

    public function down(): void
    {
        Schema::create('invitations', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->foreignId('inviter_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('recipient_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('email')->nullable();
            $table->string('status')->default('pending');
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();

            $table->index(['code', 'status']);
            $table->index('inviter_user_id');
            $table->index('recipient_user_id');
        });
    }

    /**
     * One statement per table: reading the list first and writing it back
     * could restore an ability its owner revoked in between.
     */
    private function stripScopes(string $table, string $column, string $type): void
    {
        DB::update(<<<SQL
            UPDATE {$table}
            SET {$column} = (
                SELECT COALESCE(jsonb_agg(item.value ORDER BY item.position), '[]'::jsonb)
                FROM jsonb_array_elements({$table}.{$column}::jsonb) WITH ORDINALITY AS item(value, position)
                WHERE item.value #>> '{}' NOT IN (?, ?)
            )::{$type}
            WHERE {$column}::text LIKE '%"invitations:%'
            SQL, self::SCOPES);
    }
};
