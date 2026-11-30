<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\MediaImageSerializer;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\PetType;
use App\Models\User;
use App\Models\VaccinationRecord;
use App\Support\Media\PrivateMedia;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\PathGeneratorFactory;
use Tests\TestCase;

class PrivateHealthMediaTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Pet $pet;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('private');
        $this->seed(PetTypeSeeder::class);
        $this->owner = User::factory()->create();
        $this->pet = Pet::factory()->create([
            'created_by' => $this->owner->id,
            'pet_type_id' => PetType::query()->where('slug', 'cat')->value('id'),
            'country' => 'VN',
        ]);
    }

    public function test_a_medical_photo_is_stored_privately_and_served_by_its_signed_link(): void
    {
        [$record, $url] = $this->uploadMedicalPhoto();

        $media = $record->getFirstMedia('photos');
        $this->assertSame('private', $media->disk);
        Storage::disk('private')->assertExists($media->getPathRelativeToRoot());
        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertStringStartsWith(url('/media/'.$media->uuid.'/'), $url);

        $response = $this->get($url)->assertOk();
        $this->assertSame($this->png(), $response->streamedContent());
        $this->assertStringContainsString('private', (string) $response->headers->get('Cache-Control'));
        $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        $this->assertStringContainsString('sandbox', (string) $response->headers->get('Content-Security-Policy'));
        $this->assertSame([], $response->headers->getCookies());
    }

    public function test_tampered_and_expired_links_are_refused(): void
    {
        [, $url] = $this->uploadMedicalPhoto();
        preg_match('#/media/([^/]+)/(\d+)/([0-9a-f]{64})/(.+)$#', $url, $parts);
        [, $uuid, $expires, $signature, $file] = $parts;

        $flipped = ($signature[0] === 'a' ? 'b' : 'a').substr($signature, 1);
        $this->get(url("/media/{$uuid}/{$expires}/{$flipped}/{$file}"))->assertForbidden();
        $later = (string) ((int) $expires + 3600);
        $this->get(url("/media/{$uuid}/{$later}/{$signature}/{$file}"))->assertForbidden();

        $this->travelTo(now()->setTimestamp((int) $expires + 1));
        $this->get($url)->assertForbidden();
    }

    public function test_a_valid_signature_reaches_only_that_items_files(): void
    {
        [$record, $url] = $this->uploadMedicalPhoto();
        $media = $record->getFirstMedia('photos');
        Storage::disk('private')->put($this->dir($media).'secret.txt', 'not a media file');
        $prefix = substr($url, 0, strrpos($url, '/') + 1);

        $this->get($prefix.'secret.txt')->assertNotFound();
        $this->get($prefix.'..%2F..%2F.env')->assertNotFound();
        $this->get($prefix.'conversions/'.rawurlencode('missing-thumb.jpg'))->assertNotFound();

        Storage::disk('private')->delete($media->getPathRelativeToRoot());
        $this->get($url)->assertNotFound();
    }

    public function test_only_people_who_may_see_the_record_get_a_fresh_link(): void
    {
        // No earlier request as the owner: test guards cache the first user.
        $record = MedicalRecord::query()->create([
            'pet_id' => $this->pet->id,
            'record_type' => 'X-Ray',
            'record_date' => '2026-11-29',
        ]);
        $record->addMedia(UploadedFile::fake()->createWithContent('xray.png', $this->png()))
            ->toMediaCollection('photos');
        $stranger = User::factory()->create();

        $response = $this->actingAs($stranger)->getJson("/api/pets/{$this->pet->id}/medical-records");

        $this->assertContains($response->status(), [403, 404]);
        $this->assertStringNotContainsString('/media/', (string) $response->getContent());
    }

    public function test_srcset_entries_are_signed_and_served(): void
    {
        [$record] = $this->uploadMedicalPhoto();
        $media = $record->getFirstMedia('photos');
        $media->responsive_images = [
            'media_library_original' => ['urls' => ['photo___media_library_original_320_320.png'], 'base64svg' => null],
        ];
        $media->save();
        Storage::disk('private')->put(
            $this->dir($media).'responsive-images/photo___media_library_original_320_320.png',
            $this->png(),
        );

        $srcset = (string) MediaImageSerializer::serialize($media->fresh())['srcset'];
        $this->assertMatchesRegularExpression(
            '#^'.preg_quote(url('/media/'.$media->uuid), '#').'/\d+/[0-9a-f]{64}/responsive-images/photo___media_library_original_320_320\.png(\?v=\d+)? 320w$#',
            $srcset,
        );
        $this->get(strtok($srcset, ' '))->assertOk();
    }

    public function test_a_vaccination_photo_is_private_and_public_pet_media_is_untouched(): void
    {
        $vaccination = VaccinationRecord::factory()->create(['pet_id' => $this->pet->id]);
        $vaccination->addMedia(UploadedFile::fake()->createWithContent('v.png', $this->png()))
            ->toMediaCollection('photo');
        $this->pet->addMedia(UploadedFile::fake()->createWithContent('cat.png', $this->png()))
            ->toMediaCollection('photos');

        $vaccinationMedia = $vaccination->getFirstMedia('photo');
        $petMedia = $this->pet->getFirstMedia('photos');
        $this->assertSame('private', $vaccinationMedia->disk);
        $this->assertStringContainsString('/media/', $vaccinationMedia->getUrl());
        $this->assertSame('public', $petMedia->disk);
        $this->assertStringNotContainsString('/media/', $petMedia->getUrl());
        $this->get(PrivateMedia::url($petMedia, rawurlencode($petMedia->file_name)))->assertNotFound();
    }

    public function test_the_command_moves_legacy_public_health_media_and_deletes_the_public_copy(): void
    {
        $record = MedicalRecord::query()->create([
            'pet_id' => $this->pet->id,
            'record_type' => 'X-Ray',
            'record_date' => '2026-11-29',
        ]);
        $media = $record->addMedia(UploadedFile::fake()->createWithContent('legacy.png', $this->png()))
            ->toMediaCollection('photos', 'public');
        $path = $media->getPathRelativeToRoot();
        Storage::disk('public')->put($this->dir($media).'conversions/legacy-thumb.jpg', 'thumb');
        Storage::disk('public')->assertExists($path);

        $this->artisan('media:make-private', ['--dry-run' => true])->assertSuccessful();
        $this->assertSame('public', $media->fresh()->disk);
        Storage::disk('public')->assertExists($path);

        $this->artisan('media:make-private')->assertSuccessful();
        $moved = $media->fresh();
        $this->assertSame('private', $moved->disk);
        $this->assertSame('private', $moved->conversions_disk);
        Storage::disk('private')->assertExists($path);
        Storage::disk('private')->assertExists($this->dir($media).'conversions/legacy-thumb.jpg');
        $this->assertSame([], Storage::disk('public')->allFiles($this->dir($media)));

        $this->artisan('media:make-private')->expectsOutputToContain('Moved 0 item(s), cleaned up 0')->assertSuccessful();
    }

    public function test_a_rerun_deletes_a_public_copy_an_interrupted_run_left_behind(): void
    {
        $record = MedicalRecord::query()->create([
            'pet_id' => $this->pet->id,
            'record_type' => 'X-Ray',
            'record_date' => '2026-11-29',
        ]);
        $media = $record->addMedia(UploadedFile::fake()->createWithContent('scan.png', $this->png()))
            ->toMediaCollection('photos');
        // As if a run switched the row and died before deleting the public copy.
        Storage::disk('public')->put($media->getPathRelativeToRoot(), $this->png());

        $this->artisan('media:make-private')->expectsOutputToContain('Moved 0 item(s), cleaned up 1')->assertSuccessful();
        $this->assertSame([], Storage::disk('public')->allFiles($this->dir($media)));
        Storage::disk('private')->assertExists($media->getPathRelativeToRoot());
    }

    /**
     * @return array{0: MedicalRecord, 1: string}
     */
    private function uploadMedicalPhoto(): array
    {
        $record = MedicalRecord::query()->create([
            'pet_id' => $this->pet->id,
            'record_type' => 'X-Ray',
            'record_date' => '2026-11-29',
        ]);
        $this->travel(1)->seconds();
        $response = $this->actingAs($this->owner)->post(
            "/api/pets/{$this->pet->id}/medical-records/{$record->id}/photos",
            [
                'photo' => UploadedFile::fake()->createWithContent('xray.png', $this->png()),
                'base_version' => $record->updated_at?->toISOString(),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        return [$record->fresh(), (string) $response->json('data.photos.0.url')];
    }

    /** The item's directory, whichever path scheme is in force. */
    private function dir(Media $media): string
    {
        return PathGeneratorFactory::create($media)->getPath($media);
    }

    private function png(): string
    {
        return (string) base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
        );
    }
}
