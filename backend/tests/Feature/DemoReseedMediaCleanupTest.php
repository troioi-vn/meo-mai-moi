<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Support\Media\UuidPathGenerator;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Console\ClosureCommand;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Tests\TestCase;

class DemoReseedMediaCleanupTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');

        config([
            'demo.reseed_allowed' => true,
            'demo.reseed_allowed_urls' => ['http://localhost:8000'],
            'demo.reseed_expected_database' => DB::connection()->getDatabaseName(),
            'app.url' => 'http://localhost:8000',
            'filesystems.disks.public.driver' => 'local',
        ]);

        // The real migrate:fresh would drop the tables under the suite's transaction.
        $kernel = $this->app->make(Kernel::class);
        $kernel->registerCommand(new ClosureCommand('migrate:fresh {--force}', function (): void {
            Media::query()->toBase()->delete();
        }));
        $kernel->registerCommand(new ClosureCommand('db:seed {--class=} {--force}', function (): void {
            Storage::disk('public')->put('new-seed/photo.jpg', 'new');
        }));
    }

    public function test_it_deletes_the_files_of_the_wiped_rows_and_nothing_else(): void
    {
        $uuid = $this->mediaRow()->uuid;
        $legacy = $this->mediaRow();
        // New rows are marked as uuid on creation; older ones carry no mark.
        $legacy->forgetCustomProperty(UuidPathGenerator::PROPERTY)->saveQuietly();
        $legacyId = $legacy->id;
        $disk = Storage::disk('public');
        $disk->put("{$uuid}/photo.jpg", 'old');
        $disk->put("{$uuid}/conversions/photo-thumb.jpg", 'old');
        $disk->put("{$legacyId}/photo.jpg", 'old');
        $disk->put('chat-images/keep.jpg', 'not media');

        $this->artisan('demo:reseed', ['--initialize' => true])->assertSuccessful();

        $disk->assertMissing([$uuid, (string) $legacyId]);
        $disk->assertExists(['chat-images/keep.jpg', 'new-seed/photo.jpg']);
    }

    public function test_it_leaves_files_on_a_disk_that_is_not_local(): void
    {
        $uuid = $this->mediaRow()->uuid;
        Storage::disk('public')->put("{$uuid}/photo.jpg", 'bucket');
        config(['filesystems.disks.public.driver' => 's3']);

        $this->artisan('demo:reseed', ['--initialize' => true])->assertSuccessful();

        Storage::disk('public')->assertExists("{$uuid}/photo.jpg");
    }

    public function test_a_dry_run_deletes_nothing(): void
    {
        $uuid = $this->mediaRow()->uuid;
        Storage::disk('public')->put("{$uuid}/photo.jpg", 'old');

        $this->artisan('demo:reseed', ['--initialize' => true, '--dry-run' => true])->assertSuccessful();

        Storage::disk('public')->assertExists("{$uuid}/photo.jpg");
    }

    private function mediaRow(): Media
    {
        return Media::query()->forceCreate([
            'model_type' => User::class,
            'model_id' => 1,
            'uuid' => (string) Str::uuid(),
            'collection_name' => 'photos',
            'name' => 'photo',
            'file_name' => 'photo.jpg',
            'mime_type' => 'image/jpeg',
            'disk' => 'public',
            'conversions_disk' => 'public',
            'size' => 3,
            'manipulations' => [],
            'custom_properties' => [],
            'generated_conversions' => [],
            'responsive_images' => [],
        ]);
    }
}
