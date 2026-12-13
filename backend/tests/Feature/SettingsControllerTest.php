<?php

namespace Tests\Feature;

use App\Models\Settings;
use App\Services\SettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class SettingsControllerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush(); // Clear cache before each test
    }

    public function test_can_get_public_settings()
    {
        $response = $this->getJson('/api/settings/public');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'email_verification_required',
                    'litter_min_members',
                    'litter_max_members',
                ],
            ]);
    }

    public function test_public_settings_returns_default_values()
    {
        // TestCase switches verification off; drop the row to see the default.
        Settings::where('key', 'email_verification_required')->delete();

        $response = $this->getJson('/api/settings/public');

        $response->assertStatus(200)
            ->assertJson([
                'data' => [
                    'email_verification_required' => true,
                ],
            ]);
    }

    public function test_public_settings_returns_configured_values()
    {
        Settings::set('email_verification_required', 'true');

        $response = $this->getJson('/api/settings/public');

        $response->assertStatus(200)
            ->assertJson([
                'data' => [
                    'email_verification_required' => true,
                ],
            ]);
    }

    public function test_public_settings_endpoint_is_cached()
    {
        // First request
        $response1 = $this->getJson('/api/settings/public');
        $response1->assertStatus(200);

        // Change setting in database directly (bypassing cache)
        Settings::where('key', 'email_verification_required')->delete();
        Settings::create(['key' => 'email_verification_required', 'value' => 'true']);

        // Second request should still return cached value
        $response2 = $this->getJson('/api/settings/public');
        $response2->assertStatus(200);

        // The response should be the same due to caching
        $this->assertEquals($response1->json(), $response2->json());
    }

    public function test_public_settings_has_cache_headers()
    {
        $response = $this->getJson('/api/settings/public');

        $response->assertStatus(200);

        // Should have cache control headers
        $this->assertNotNull($response->headers->get('Cache-Control'));
    }

    public function test_public_settings_endpoint_handles_server_errors_gracefully()
    {
        $this->mock(SettingsService::class, function ($mock): void {
            $mock->shouldReceive('getPublicSettings')
                ->once()
                ->andThrow(new \RuntimeException('db password leaked'));
        });

        $response = $this->getJson('/api/settings/public');

        $response->assertStatus(500)
            ->assertJson([
                'success' => false,
                'message' => 'Unable to retrieve settings.',
            ])
            ->assertDontSee('db password leaked');
    }

    public function test_public_settings_endpoint_is_accessible_without_authentication()
    {
        // Ensure no authentication is required
        $response = $this->getJson('/api/settings/public');

        $response->assertStatus(200);
        $response->assertDontSee('Unauthenticated');
    }

    public function test_public_settings_response_structure_is_consistent()
    {
        $response = $this->getJson('/api/settings/public');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    'email_verification_required',
                    'litter_min_members',
                    'litter_max_members',
                ],
            ]);

        $data = $response->json('data');
        $this->assertIsBool($data['email_verification_required']);
    }

    public function test_public_settings_handles_different_boolean_representations()
    {
        // Test various boolean representations
        $testCases = [
            ['true', true],
            ['false', false],
            ['1', true],
            ['0', false],
            ['yes', true],
            ['no', false],
            ['on', true],
            ['off', false],
        ];

        foreach ($testCases as [$dbValue, $expectedResponse]) {
            Settings::set('email_verification_required', $dbValue);
            Cache::flush(); // Clear cache to ensure fresh read

            $response = $this->getJson('/api/settings/public');

            $response->assertStatus(200)
                ->assertJson([
                    'data' => [
                        'email_verification_required' => $expectedResponse,
                    ],
                ]);
        }
    }

    public function test_public_settings_endpoint_supports_cors()
    {
        $response = $this->getJson('/api/settings/public', [
            'Origin' => 'https://example.com',
        ]);

        $response->assertStatus(200);
        // CORS headers should be handled by middleware, but endpoint should still work
    }

    public function test_public_settings_endpoint_performance()
    {
        $startTime = microtime(true);

        $response = $this->getJson('/api/settings/public');

        $endTime = microtime(true);
        $executionTime = $endTime - $startTime;

        $response->assertStatus(200);

        // Keep this as a broad regression guard instead of a flaky micro-benchmark.
        $this->assertLessThan(0.25, $executionTime);
    }
}
