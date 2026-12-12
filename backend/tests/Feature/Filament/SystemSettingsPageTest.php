<?php

declare(strict_types=1);

namespace Tests\Feature\Filament;

use App\Filament\Pages\SystemSettings;
use App\Models\Settings;
use App\Models\User;
use App\Services\SettingsService;
use Livewire\Livewire;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class SystemSettingsPageTest extends TestCase
{
    #[Test]
    public function page_opens_and_saves_with_a_leftover_daily_quota_setting(): void
    {
        // Older databases can still hold this row from the removed daily quota.
        Settings::set('api_daily_quota_regular', '1');
        Role::firstOrCreate(['name' => 'super_admin', 'guard_name' => 'web']);
        $admin = User::factory()->create();
        $admin->assignRole('super_admin');
        $this->actingAs($admin);

        Livewire::test(SystemSettings::class)
            ->assertOk()
            ->assertFormFieldDoesNotExist('api_daily_quota_regular')
            ->set('data.api_request_logs_retention_days', 45)
            ->assertHasNoErrors();

        $this->assertSame(45, app(SettingsService::class)->getApiRequestLogsRetentionDays());

        $user = User::factory()->create();
        $this->actingAs($user)->getJson('/api/users/me')->assertOk();
        $this->actingAs($user)->getJson('/api/users/me')->assertOk();
    }
}
