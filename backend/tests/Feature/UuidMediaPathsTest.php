<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\PetType;
use App\Models\User;
use App\Support\Media\UuidPathGenerator;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Tests\TestCase;

class UuidMediaPathsTest extends TestCase
{
    use RefreshDatabase;

    private Pet $pet;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('private');
        $this->seed(PetTypeSeeder::class);
        $this->pet = Pet::factory()->create([
            'created_by' => User::factory()->create()->id,
            'pet_type_id' => PetType::query()->where('slug', 'cat')->value('id'),
            'country' => 'VN',
        ]);
    }

    public function test_new_media_lives_under_its_uuid_not_its_id(): void
    {
        $media = $this->addPhoto('cat.png');

        $this->assertSame(UuidPathGenerator::UUID, $media->getCustomProperty(UuidPathGenerator::PROPERTY));
        $this->assertSame("{$media->uuid}/cat.png", $media->getPathRelativeToRoot());
        $paths = new UuidPathGenerator;
        $this->assertSame("{$media->uuid}/conversions/", $paths->getPathForConversions($media));
        $this->assertSame("{$media->uuid}/responsive-images/", $paths->getPathForResponsiveImages($media));
        Storage::disk('public')->assertExists("{$media->uuid}/cat.png");
        Storage::disk('public')->assertMissing("{$media->id}/cat.png");
        $this->assertStringContainsString("/{$media->uuid}/cat.png", $media->getUrl());
        $this->assertStringNotContainsString("/{$media->id}/", $media->getUrl());
    }

    public function test_a_row_written_before_the_change_still_points_at_its_files(): void
    {
        $media = $this->legacyPhoto('old.png');

        $this->assertSame("{$media->id}/old.png", $media->getPathRelativeToRoot());
        $this->assertStringContainsString("/{$media->id}/old.png", $media->getUrl());
    }

    public function test_a_copied_photo_gets_its_own_uuid_path(): void
    {
        $media = $this->addPhoto('cat.png');

        $copy = $media->copy($this->pet, 'deleted_photos');

        $this->assertNotSame($media->uuid, $copy->uuid);
        $this->assertSame("{$copy->uuid}/cat.png", $copy->getPathRelativeToRoot());
        Storage::disk($copy->disk)->assertExists("{$copy->uuid}/cat.png");
    }

    public function test_the_command_moves_legacy_files_and_deletes_the_guessable_copy(): void
    {
        $media = $this->legacyPhoto('old.png');
        Storage::disk('public')->put("{$media->id}/conversions/old-thumb.jpg", 'thumb');
        Storage::disk('public')->put("{$media->id}/responsive-images/old___media_library_original_10_10.png", 'r');

        $this->artisan('media:move-to-uuid-paths', ['--dry-run' => true])->assertSuccessful();
        Storage::disk('public')->assertExists("{$media->id}/old.png");
        $this->assertFalse(UuidPathGenerator::usesUuid($media->fresh()));

        $this->artisan('media:move-to-uuid-paths')->assertSuccessful();

        $moved = $media->fresh();
        $this->assertTrue(UuidPathGenerator::usesUuid($moved));
        $this->assertSame("{$moved->uuid}/old.png", $moved->getPathRelativeToRoot());
        Storage::disk('public')->assertExists("{$moved->uuid}/old.png");
        Storage::disk('public')->assertExists("{$moved->uuid}/conversions/old-thumb.jpg");
        Storage::disk('public')->assertExists("{$moved->uuid}/responsive-images/old___media_library_original_10_10.png");
        $this->assertSame([], Storage::disk('public')->allFiles((string) $media->id));

        $this->artisan('media:move-to-uuid-paths')->expectsOutputToContain('Moved 0 item(s)')->assertSuccessful();
    }

    public function test_a_rerun_deletes_an_old_directory_an_interrupted_run_left_behind(): void
    {
        $media = $this->addPhoto('cat.png');
        // As if a run marked the row and died before deleting {id}/.
        Storage::disk('public')->put("{$media->id}/cat.png", $this->png());

        $this->artisan('media:move-to-uuid-paths')->expectsOutputToContain('Moved 0 item(s), cleaned up 1')->assertSuccessful();

        $this->assertSame([], Storage::disk('public')->allFiles((string) $media->id));
        Storage::disk('public')->assertExists("{$media->uuid}/cat.png");
    }

    public function test_the_command_leaves_new_media_alone(): void
    {
        $media = $this->addPhoto('cat.png');

        $this->artisan('media:move-to-uuid-paths')->expectsOutputToContain('Moved 0 item(s)')->assertSuccessful();

        Storage::disk('public')->assertExists("{$media->uuid}/cat.png");
    }

    /**
     * @return array<string, array{0: list<string>}>
     */
    public static function commandOrders(): array
    {
        return [
            'uuid paths first' => [['media:move-to-uuid-paths', 'media:make-private']],
            'private first' => [['media:make-private', 'media:move-to-uuid-paths']],
        ];
    }

    /**
     * @param  list<string>  $commands
     */
    #[DataProvider('commandOrders')]
    public function test_legacy_health_media_ends_private_under_its_uuid_in_either_order(array $commands): void
    {
        $record = MedicalRecord::query()->create([
            'pet_id' => $this->pet->id,
            'record_type' => 'X-Ray',
            'record_date' => '2026-11-29',
        ]);
        $media = $record->addMedia(UploadedFile::fake()->createWithContent('xray.png', $this->png()))
            ->toMediaCollection('photos', 'public');
        $media->forgetCustomProperty(UuidPathGenerator::PROPERTY);
        $media->saveQuietly();
        Storage::disk('public')->move("{$media->uuid}/xray.png", "{$media->id}/xray.png");

        foreach ($commands as $command) {
            $this->artisan($command)->assertSuccessful();
        }

        $done = $media->fresh();
        $this->assertSame('private', $done->disk);
        $this->assertSame("{$done->uuid}/xray.png", $done->getPathRelativeToRoot());
        Storage::disk('private')->assertExists("{$done->uuid}/xray.png");
        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertSame($this->png(), $this->get($done->getUrl())->assertOk()->streamedContent());
    }

    private function addPhoto(string $name): Media
    {
        return $this->pet->addMedia(UploadedFile::fake()->createWithContent($name, $this->png()))
            ->toMediaCollection('photos');
    }

    /**
     * A row and files as they were before UuidPathGenerator: no path_scheme,
     * files under the sequential id.
     */
    private function legacyPhoto(string $name): Media
    {
        $media = $this->addPhoto($name);
        $media->forgetCustomProperty(UuidPathGenerator::PROPERTY);
        $media->saveQuietly();
        Storage::disk('public')->move("{$media->uuid}/{$name}", "{$media->id}/{$name}");

        return $media->fresh();
    }

    private function png(): string
    {
        return (string) base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
        );
    }
}
