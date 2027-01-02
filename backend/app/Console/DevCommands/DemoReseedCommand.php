<?php

declare(strict_types=1);

namespace App\Console\DevCommands;

use App\Models\Settings;
use Database\Seeders\E2ETestingSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\PathGeneratorFactory;
use Throwable;

/**
 * Wipes the database and reseeds it as a demo/e2e environment.
 *
 * This lives outside app/Console/Commands on purpose. That directory is
 * auto-discovered by the framework; this one is not, so the command only
 * exists when AppServiceProvider registers it, which it declines to do on
 * production. See docs/e2e-ci.md.
 */
class DemoReseedCommand extends Command
{
    protected $signature = 'demo:reseed
        {--initialize : Bootstrap a database that does not carry the sentinel yet}
        {--dry-run : Run every guard and report the verdict without touching data}
        {--expect-local-database= : Verify the local Playwright target and use MailHog}';

    protected $description = 'Wipe and reseed the demo/e2e database (development only)';

    public function handle(): int
    {
        $verdict = $this->checkGuards();

        if ($verdict !== null) {
            $this->components->error($verdict);

            return self::FAILURE;
        }

        if ($this->option('dry-run')) {
            $this->components->info('All guards passed. No data was touched (--dry-run).');

            return self::SUCCESS;
        }

        $this->components->warn('Dropping every table in '.$this->databaseName().' and reseeding.');

        if ($this->option('expect-local-database') !== null) {
            config(['demo.mailer_profile' => 'mailhog']);
        }

        $mediaDirectories = $this->localMediaDirectories();

        $this->call('migrate:fresh', ['--force' => true]);
        $this->deleteMediaDirectories($mediaDirectories);
        $this->call('db:seed', ['--class' => E2ETestingSeeder::class, '--force' => true]);

        $this->writeSentinel();

        $this->components->info('Demo environment reseeded.');

        return self::SUCCESS;
    }

    /**
     * Returns a refusal reason, or null when every guard passes.
     *
     * Ordered cheapest first, and worded so the refusal says which layer
     * stopped it rather than leaving someone to guess.
     */
    private function checkGuards(): ?string
    {
        if ($this->getLaravel()->isProduction()) {
            return 'Refusing: the application reports the production environment.';
        }

        // config/app.php defaults APP_ENV to 'production', so a missing or
        // mangled environment lands here rather than sailing past.
        $env = (string) config('app.env');

        if ($env === '' || $env === 'production') {
            return sprintf('Refusing: APP_ENV is "%s".', $env === '' ? '<empty>' : $env);
        }

        if (config('demo.reseed_allowed') !== true) {
            return 'Refusing: DEMO_RESEED_ALLOWED is not true. This opt-in is absent by default and must be set deliberately.';
        }

        $url = rtrim((string) config('app.url'), '/');
        $allowed = array_map(static fn (string $candidate): string => rtrim($candidate, '/'), config('demo.reseed_allowed_urls'));

        if ($url === '' || ! in_array($url, $allowed, true)) {
            return sprintf(
                'Refusing: APP_URL "%s" is not in the reseed allowlist (%s).',
                $url === '' ? '<empty>' : $url,
                implode(', ', $allowed) ?: '<empty>'
            );
        }

        // Both stacks report the same APP_URL by design, so the check above
        // cannot separate the demo database from the e2e one. This can. It
        // fails closed on an unset value, because "no expectation" is exactly
        // the state a half-configured container is in.
        $expectedDatabase = (string) config('demo.reseed_expected_database');

        if ($expectedDatabase === '') {
            return 'Refusing: DEMO_RESEED_EXPECTED_DATABASE is not set, so this container cannot say which database it owns.';
        }

        if ($expectedDatabase !== $this->databaseName()) {
            return sprintf(
                'Refusing: connected to database "%s" but DEMO_RESEED_EXPECTED_DATABASE is "%s".',
                $this->databaseName() ?: '<empty>',
                $expectedDatabase
            );
        }

        $announcedDatabase = $this->option('expect-local-database');

        if ($announcedDatabase !== null) {
            $connection = config('database.connections.pgsql');

            if (
                $announcedDatabase !== $this->databaseName()
                || config('database.default') !== 'pgsql'
                || ($connection['url'] ?? '') !== ''
                || ($connection['host'] ?? null) !== 'db'
                || (string) ($connection['port'] ?? '') !== '5432'
            ) {
                return 'Refusing: the database does not match the announced local PostgreSQL target at db:5432 without DB_URL.';
            }
        }

        if ($this->option('initialize')) {
            return null;
        }

        if (! $this->hasSentinel()) {
            return 'Refusing: this database does not carry the demo sentinel, so it has never been seeded by this command. '
                .'If it really is a disposable demo database, bootstrap it once with --initialize.';
        }

        return null;
    }

    /**
     * migrate:fresh drops the media rows without firing model events, so the
     * files have to be looked up first or nothing ever points at them again.
     *
     * Only rows of this database on a local disk. An S3 bucket is left alone.
     *
     * @return array<string, array{disk: string, path: string}>
     */
    private function localMediaDirectories(): array
    {
        if (! Schema::hasTable('media')) {
            return [];
        }

        $directories = [];

        foreach (Media::query()->lazyById() as $media) {
            $path = trim(PathGeneratorFactory::create($media)->getPath($media), '/');

            foreach ([$media->disk, $media->conversions_disk] as $disk) {
                if ($path !== '' && config("filesystems.disks.{$disk}.driver") === 'local') {
                    $directories["{$disk}:{$path}"] = ['disk' => $disk, 'path' => $path];
                }
            }
        }

        return $directories;
    }

    /**
     * @param  array<string, array{disk: string, path: string}>  $directories
     */
    private function deleteMediaDirectories(array $directories): void
    {
        foreach ($directories as ['disk' => $disk, 'path' => $path]) {
            Storage::disk($disk)->deleteDirectory($path);
        }
    }

    /**
     * The sentinel is a property of the data, not of the configuration, which
     * is the whole point: it still refuses when every env var is wrong.
     *
     * A missing table means a database this command has never touched, which
     * is exactly the case worth refusing.
     */
    private function hasSentinel(): bool
    {
        try {
            if (! Schema::hasTable('settings')) {
                return false;
            }

            return Settings::query()
                ->where('key', (string) config('demo.sentinel_key'))
                ->where('value', 'true')
                ->exists();
        } catch (Throwable) {
            return false;
        }
    }

    private function writeSentinel(): void
    {
        Settings::updateOrCreate(
            ['key' => (string) config('demo.sentinel_key')],
            ['value' => 'true']
        );

        $this->components->info('Sentinel written: this database is now marked disposable.');
    }

    private function databaseName(): string
    {
        $connection = (string) config('database.default');

        return (string) config("database.connections.{$connection}.database");
    }
}
