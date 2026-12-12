<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\McpAgentClient;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DropInvitationsMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_removes_invitation_data_and_keeps_other_scopes(): void
    {
        $migration = require database_path('migrations/2026_12_12_000000_drop_invitations_table.php');
        $migration->down();
        $this->assertTrue(Schema::hasTable('invitations'));

        $user = User::factory()->create();
        $mixed = $user->createToken('mixed', ['pets:read', 'invitations:read', 'invitations:write'])->accessToken;
        $untouched = $user->createToken('untouched', ['sharing:read'])->accessToken;
        $onlyRetired = $user->createToken('retired', ['invitations:read'])->accessToken;
        $client = McpAgentClient::create([
            'user_id' => $user->id,
            'name' => 'Agent',
            'client_id' => 'agent-client',
            'secret_hash' => hash('sha256', 'secret'),
            'scopes' => ['invitations:read', 'pets:read'],
        ]);
        DB::table('settings')->insert(['key' => 'invite_only_enabled', 'value' => 'true']);

        $migration->up();

        $this->assertFalse(Schema::hasTable('invitations'));
        $this->assertTrue(Schema::hasTable('resource_invitations'));
        $this->assertDatabaseMissing('settings', ['key' => 'invite_only_enabled']);
        $this->assertSame(['pets:read'], $mixed->fresh()->abilities);
        $this->assertSame([], $onlyRetired->fresh()->abilities);
        $this->assertSame(['sharing:read'], $untouched->fresh()->abilities);
        $this->assertSame(['pets:read'], $client->fresh()->scopes);
    }
}
