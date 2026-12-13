<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\TestCase;
use PHPUnit\Framework\Attributes\DataProvider;

class DemoReseedCommandTest extends TestCase
{
    #[DataProvider('unexpectedLocalTargets')]
    public function test_it_refuses_a_target_that_differs_from_the_announced_local_database(
        string $announcedDatabase,
        array $connectionOverrides,
    ): void {
        config([
            'demo.reseed_allowed' => true,
            'demo.reseed_allowed_urls' => ['http://localhost:8000'],
            'demo.reseed_expected_database' => 'e2e_fixture',
            'app.url' => 'http://localhost:8000',
            'database.default' => 'pgsql',
            'database.connections.pgsql' => $connectionOverrides + [
                'host' => 'db',
                'port' => '5432',
                'url' => null,
                'database' => 'e2e_fixture',
            ],
        ]);

        $this->artisan('demo:reseed', [
            '--dry-run' => true,
            '--initialize' => true,
            '--expect-local-database' => $announcedDatabase,
        ])->expectsOutputToContain('does not match the announced local PostgreSQL target')
            ->assertFailed();
    }

    public static function unexpectedLocalTargets(): array
    {
        return [
            'different database' => ['stale_fixture', []],
            'different host' => ['e2e_fixture', ['host' => 'other']],
            'different port' => ['e2e_fixture', ['port' => '5433']],
            'URL override' => ['e2e_fixture', ['url' => 'postgresql://other/different_db']],
        ];
    }
}
