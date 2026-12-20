<?php

namespace Tests\Unit;

use App\Models\Settings;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Config;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class SettingsServiceTest extends TestCase
{
    use RefreshDatabase;

    private SettingsService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new SettingsService;
        Cache::flush(); // Clear cache before each test
    }

    public function test_get_public_settings_returns_correct_structure()
    {
        Config::set('telegram.user_bot.username', null);
        Config::set('services.mcp_connector.url', null);

        $settings = $this->service->getPublicSettings();

        $this->assertEquals([
            'email_verification_required' => true,
            'telegram_bot_username' => null,
            'telegram_oidc_enabled' => false,
            'litter_min_members' => 2,
            'litter_max_members' => 12,
            'mcp_base_url' => null,
        ], $settings);
    }

    public function test_mcp_base_url_is_published_without_a_trailing_slash()
    {
        Config::set('services.mcp_connector.url', 'https://mcp.example.test/');

        $settings = $this->service->getPublicSettings();

        $this->assertSame('https://mcp.example.test', $settings['mcp_base_url']);
    }

    public function test_mcp_base_url_is_null_when_no_gateway_is_configured()
    {
        Config::set('services.mcp_connector.url', '   ');

        $this->assertNull($this->service->getMcpBaseUrl());
    }

    public function test_get_public_settings_falls_back_to_configured_telegram_bot_username()
    {
        Config::set('telegram.user_bot.username', '@meo_test_bot');

        $settings = $this->service->getPublicSettings();

        $this->assertEquals('meo_test_bot', $settings['telegram_bot_username']);
    }

    public function test_database_settings_do_not_override_telegram_bot_username_from_env_config()
    {
        Config::set('telegram.user_bot.username', 'meo_config_bot');
        Settings::set('telegram_bot_username', 'meo_db_bot');

        $this->assertSame('meo_config_bot', $this->service->getTelegramBotUsername());
    }

    public function test_settings_are_cached()
    {
        // First call should hit database
        $this->service->configureEmailVerificationRequirement(false);

        // Clear the database but not cache
        Settings::where('key', 'email_verification_required')->delete();

        // Should still return false from cache
        $this->assertFalse($this->service->isEmailVerificationRequired());
    }

    public function test_clear_cache_removes_cached_values()
    {
        $this->service->configureEmailVerificationRequirement(false);

        // Clear cache
        $this->service->clearCache();

        // Delete from database
        Settings::where('key', 'email_verification_required')->delete();

        // Should now return true (default) since cache is cleared
        $this->assertTrue($this->service->isEmailVerificationRequired());
    }

    public function test_default_storage_limit_returns_fallback_when_not_configured()
    {
        $this->assertSame(50, $this->service->getDefaultStorageLimitMb());
    }

    public function test_premium_storage_limit_returns_fallback_when_not_configured()
    {
        $this->assertSame(5120, $this->service->getPremiumStorageLimitMb());
    }

    public function test_can_configure_storage_limits()
    {
        $this->service->configureDefaultStorageLimitMb(128);
        $this->service->configurePremiumStorageLimitMb(10240);

        $this->assertSame(128, $this->service->getDefaultStorageLimitMb());
        $this->assertSame(10240, $this->service->getPremiumStorageLimitMb());
    }

    public function test_storage_limit_bytes_for_regular_user_uses_default_limit()
    {
        $user = User::factory()->create();

        $this->assertSame(50 * 1024 * 1024, $this->service->getStorageLimitBytesForUser($user));
    }

    public function test_storage_limit_bytes_for_premium_user_uses_premium_limit()
    {
        Role::firstOrCreate(['name' => 'premium', 'guard_name' => 'web']);
        $user = User::factory()->create();
        $user->assignRole('premium');

        $this->assertSame(5 * 1024 * 1024 * 1024, $this->service->getStorageLimitBytesForUser($user));
    }
}
