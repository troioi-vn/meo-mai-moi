<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\ChatUserRole;
use App\Filament\Resources\PetResource\Pages\ViewPet;
use App\Models\Chat;
use App\Models\ChatMessage;
use App\Models\HelperProfile;
use App\Models\Pet;
use App\Models\PetType;
use App\Models\User;
use App\Support\Media\ImageMetadata;
use Database\Seeders\CurrencySeeder;
use Database\Seeders\PetTypeSeeder;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Livewire\Livewire;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Tests\TestCase;

class StripMediaMetadataTest extends TestCase
{
    use RefreshDatabase;

    private const FIXTURES = __DIR__.'/../Fixtures/images/';

    private User $user;

    private Pet $pet;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('private');
        $this->seed([PetTypeSeeder::class, CurrencySeeder::class]);
        $this->user = User::factory()->create();
        $this->pet = $this->createPetWithOwner($this->user, [
            'pet_type_id' => PetType::query()->where('slug', 'cat')->value('id'),
        ]);
        Sanctum::actingAs($this->user);
    }

    public function test_an_uploaded_pet_photo_is_stored_without_metadata(): void
    {
        $this->post("/api/pets/{$this->pet->id}/photos", ['photo' => $this->upload('located.jpg')])->assertSuccessful();

        $media = Media::query()->sole();
        $this->assertStoredClean($media);
        // Still shown upright: 120x80 stored, 80x120 on screen.
        $this->assertSame([80, 120], [$media->getCustomProperty('image.width'), $media->getCustomProperty('image.height')]);
    }

    public function test_every_image_type_an_avatar_accepts_is_stored_without_metadata(): void
    {
        foreach (['located.jpg', 'located.png', 'located.gif'] as $name) {
            $this->post('/api/users/me/avatar', ['avatar' => $this->upload($name)])->assertSuccessful();
            $this->assertStoredClean($this->user->fresh()->getFirstMedia('avatar'));
        }
    }

    public function test_a_photo_uploaded_in_the_admin_panel_is_stored_without_metadata(): void
    {
        $this->app['auth']->shouldUse('web');
        $this->seed(RolesAndPermissionsSeeder::class);
        Storage::fake('local');
        $this->user->assignRole('admin');
        $this->actingAs($this->user);

        Livewire::test(ViewPet::class, ['record' => $this->pet->getRouteKey()])
            ->callAction('upload_photo', ['photo' => $this->upload('located.jpg')])
            ->assertHasNoErrors();

        $this->assertStoredClean(Media::query()->sole());
    }

    public function test_a_chat_image_is_stored_without_metadata(): void
    {
        $chat = Chat::factory()->create();
        $chat->participants()->attach($this->user->id, ['role' => ChatUserRole::MEMBER, 'joined_at' => now()]);
        $this->post("/api/msg/chats/{$chat->id}/messages", ['type' => 'image', 'image' => $this->upload('located.jpg')])->assertCreated();

        $bytes = Storage::disk('private')->get(ChatMessage::query()->sole()->content);
        $this->assertClean($bytes);
        $this->assertSame([80, 120], array_slice(getimagesizefromstring($bytes), 0, 2));
    }

    public function test_a_receipt_image_is_stored_without_metadata_and_a_pdf_is_stored_as_sent(): void
    {
        $ledger = $this->postJson('/api/ledgers', ['title' => 'Receipts', 'currency_code' => 'USD'])->json('data');
        $account = $this->getJson("/api/ledgers/{$ledger['id']}/accounts")->json('data.0');
        $transaction = $this->postJson("/api/ledgers/{$ledger['id']}/transactions", [
            'type' => 'expense', 'amount' => '4.25', 'occurred_on' => now()->toDateString(), 'account_id' => $account['id'],
        ])->json('data');
        $url = "/api/ledgers/{$ledger['id']}/transactions/{$transaction['id']}/receipt";

        $this->post($url, ['receipt' => $this->upload('located.webp')])->assertCreated();
        $this->assertStoredClean(Media::query()->sole());

        $pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
        $this->post($url, ['receipt' => UploadedFile::fake()->createWithContent('receipt.pdf', $pdf)])->assertCreated();
        $this->assertSame($pdf, Storage::disk('private')->get(Media::query()->sole()->getPathRelativeToRoot()));
    }

    public function test_the_callers_file_is_left_alone_when_it_asks_for_that(): void
    {
        $path = sys_get_temp_dir().'/strip-'.getmypid().'.jpg';
        copy(self::FIXTURES.'located.jpg', $path);

        $this->assertStoredClean($this->pet->addMedia($path)->preservingOriginal()->toMediaCollection('photos'));
        $this->assertFileEquals(self::FIXTURES.'located.jpg', $path);

        $media = $this->pet->addMedia($path)->toMediaCollection('photos');
        $this->assertFileDoesNotExist($path);
        $this->assertSame(basename($path), $media->file_name);
    }

    public function test_a_file_added_from_a_disk_is_stored_without_metadata(): void
    {
        Storage::disk('public')->put('incoming/cat.jpg', $this->bytes('located.jpg'));

        $this->assertStoredClean($this->pet->addMediaFromDisk('incoming/cat.jpg', 'public')->toMediaCollection('photos'));
        Storage::disk('public')->assertMissing('incoming/cat.jpg');
    }

    public function test_a_broken_image_is_refused_and_leaves_nothing_behind(): void
    {
        $this->postJson("/api/pets/{$this->pet->id}/photos", ['photo' => $this->brokenUpload()])->assertUnprocessable();
        $this->assertDatabaseCount('media', 0);
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_a_refused_avatar_keeps_the_old_one(): void
    {
        $this->post('/api/users/me/avatar', ['avatar' => $this->upload('located.png')])->assertSuccessful();
        $before = $this->user->fresh()->getFirstMedia('avatar');

        $this->postJson('/api/users/me/avatar', ['avatar' => $this->brokenUpload()])->assertUnprocessable();
        $this->assertSame($before->id, $this->user->fresh()->getMedia('avatar')->sole()->id);
        Storage::disk('public')->assertExists($before->getPathRelativeToRoot());

        $this->post('/api/users/me/avatar', ['avatar' => $this->upload('located.gif')])->assertSuccessful();
        $this->assertNotSame($before->id, $this->user->fresh()->getMedia('avatar')->sole()->id);
        Storage::disk('public')->assertMissing($before->getPathRelativeToRoot());
    }

    public function test_a_helper_profile_with_a_broken_photo_changes_nothing(): void
    {
        $profile = HelperProfile::factory()->create(['user_id' => $this->user->id, 'experience' => 'Before']);

        $this->postJson("/api/helper-profiles/{$profile->id}", [
            'experience' => 'After',
            'photos' => [$this->upload('located.jpg'), $this->brokenUpload()],
        ])->assertUnprocessable()->assertJsonValidationErrorFor('photos.1');

        $this->assertSame('Before', $profile->fresh()->experience);
        $this->assertDatabaseCount('media', 0);
    }

    public function test_the_command_strips_stored_images_once(): void
    {
        $photo = $this->storedBeforeStripping($this->pet, 'photos', 'located.jpg');
        $deleted = $this->storedBeforeStripping($this->pet, 'deleted_photos', 'located.png');
        $public = Storage::disk('public');
        $public->put('helper-profile-photos/old.jpg', $this->bytes('located.jpg'));
        $public->put('notes.txt', 'GPSLatitude');
        $before = $public->get($photo->getPathRelativeToRoot());
        $version = $photo->getUrl();

        $this->travel(1)->minutes();
        $this->assertSame(0, Artisan::call('media:strip-metadata', ['--dry-run' => true]));
        $this->assertMatchesRegularExpression('/public\s*\|\s*2\s*\|\s*2\s*\|\s*2\s*\|\s*0 /', Artisan::output());
        $this->assertSame($before, $public->get($photo->getPathRelativeToRoot()));

        $this->artisan('media:strip-metadata')->assertSuccessful();
        $this->assertStoredClean($photo->fresh());
        $this->assertStoredClean($deleted->fresh());
        $this->assertClean($public->get('helper-profile-photos/old.jpg'));
        $this->assertSame('GPSLatitude', $public->get('notes.txt'));
        $this->assertNotSame($version, $photo->fresh()->getUrl());

        $this->assertSame(0, Artisan::call('media:strip-metadata'));
        $this->assertMatchesRegularExpression('/public\s*\|\s*2\s*\|\s*0\s*\|\s*0\s*\|\s*0 /', Artisan::output());
    }

    public function test_the_command_finishes_what_an_interrupted_run_left(): void
    {
        $photo = $this->storedBeforeStripping($this->pet, 'photos', 'located.jpg');
        $path = $photo->getPathRelativeToRoot();
        // Killed after the file was replaced but before the row, and while writing another.
        // A file someone happened to name like ours is not ours.
        Storage::disk('public')->put($path, (new ImageMetadata($this->bytes('located.jpg')))->stripped);
        Storage::disk('public')->put('.strip-metadata/'.sha1('other'), 'half a fi');
        Storage::disk('public')->put('receipt.strip-metadata', '%PDF');

        $this->artisan('media:strip-metadata')->assertSuccessful();

        $this->assertStoredClean($photo->fresh());
        $this->assertEqualsCanonicalizing([$path, 'receipt.strip-metadata'], Storage::disk('public')->allFiles());
    }

    public function test_a_rewrite_that_keeps_the_size_still_changes_the_url_once(): void
    {
        // A little-endian orientation tag becomes our big-endian one, byte for byte as long.
        $clean = (new ImageMetadata($this->bytes('located.jpg')))->stripped;
        $dirty = preg_replace('/MM\0\*.{22}/s', "II*\0".pack('VvvvVvvV', 8, 1, 0x0112, 3, 1, 6, 0, 0), $clean, 1);
        $photo = $this->storedBeforeStripping($this->pet, 'photos', 'located.jpg');
        Storage::disk('public')->put($photo->getPathRelativeToRoot(), $dirty);
        $photo->size = strlen($dirty);
        $photo->saveQuietly();
        $this->assertSame(strlen($clean), strlen($dirty));
        $this->assertNotSame($clean, $dirty);

        $this->travel(1)->minutes();
        $this->artisan('media:strip-metadata')->assertSuccessful();
        $url = $photo->fresh()->getUrl();
        $this->assertNotSame($photo->getUrl(), $url);

        $this->travel(1)->minutes();
        $this->artisan('media:strip-metadata')->assertSuccessful();
        $this->assertSame($url, $photo->fresh()->getUrl());
    }

    public function test_the_command_leaves_a_photo_it_cannot_verify_and_goes_on(): void
    {
        $damaged = "\xFF\xD8\xFF\xE1\x00\x0AExif\0\0xx\xFF\xDA\x00\x04zz no such picture";
        Storage::disk('public')->put('a-damaged.jpg', $damaged);
        Storage::disk('public')->put('b-fine.jpg', $this->bytes('located.jpg'));

        $this->artisan('media:strip-metadata')->assertFailed();

        $this->assertSame($damaged, Storage::disk('public')->get('a-damaged.jpg'));
        $this->assertClean(Storage::disk('public')->get('b-fine.jpg'));
    }

    private function upload(string $name): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, $this->bytes($name));
    }

    private function brokenUpload(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('cat.jpg', "\xFF\xD8\xFF\xE1\x00\x10Exif\0\0 broken");
    }

    private function bytes(string $name): string
    {
        return (string) file_get_contents(self::FIXTURES.$name);
    }

    /** A row and file as they looked before uploads were stripped. */
    private function storedBeforeStripping(Pet $pet, string $collection, string $name): Media
    {
        $media = $pet->addMedia($this->upload($name))->toMediaCollection($collection);
        Storage::disk($media->disk)->put($media->getPathRelativeToRoot(), $this->bytes($name));
        $media->size = strlen($this->bytes($name));
        $media->saveQuietly();

        return $media;
    }

    private function assertStoredClean(?Media $media): void
    {
        $this->assertNotNull($media);
        $bytes = Storage::disk($media->disk)->get($media->getPathRelativeToRoot());
        $this->assertClean($bytes);
        $this->assertSame(strlen($bytes), $media->size);
        $this->assertSame((new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes), $media->mime_type);
    }

    private function assertClean(string $bytes): void
    {
        foreach (['GPS', 'Test_Owner', 'SERIAL', 'TestCam'] as $needle) {
            $this->assertStringNotContainsString($needle, $bytes);
        }
        $this->assertNotFalse(@imagecreatefromstring($bytes));
    }
}
