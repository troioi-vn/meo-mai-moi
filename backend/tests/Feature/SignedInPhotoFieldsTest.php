<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\HelperProfileStatus;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementResponseStatus;
use App\Models\City;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\GroupPet;
use App\Models\HelperProfile;
use App\Models\Pet;
use App\Models\PetType;
use App\Models\PlacementRequest;
use App\Models\PlacementRequestResponse;
use App\Models\User;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Signed-in responses carry display photos only, and an applicant's photos go
 * to the people who handle the listing and to the applicant.
 */
class SignedInPhotoFieldsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $volunteer;

    private Pet $pet;

    private PlacementRequest $listing;

    private HelperProfile $applicant;

    private HelperProfile $accepted;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('private');
        $this->seed(PetTypeSeeder::class);

        $this->owner = User::factory()->create();
        $this->pet = $this->createPetWithOwner($this->owner, [
            'pet_type_id' => PetType::query()->where('slug', 'cat')->value('id'),
        ]);
        $this->pet->addMedia(UploadedFile::fake()->image('current.jpg'))->toMediaCollection('photos');
        $this->pet->addMedia(UploadedFile::fake()->image('removed.jpg'))->toMediaCollection('deleted_photos');

        $this->volunteer = User::factory()->create();
        $group = Group::factory()->create();
        GroupPet::factory()->active()->create(['group_id' => $group->id, 'pet_id' => $this->pet->id]);
        GroupMembership::factory()->member()->active()->create([
            'group_id' => $group->id,
            'user_id' => $this->volunteer->id,
        ]);

        $this->listing = PlacementRequest::factory()->create([
            'pet_id' => $this->pet->id,
            'user_id' => $this->owner->id,
            'status' => PlacementRequestStatus::OPEN,
        ]);
        $this->applicant = $this->applicantWithPhoto('applicant.jpg', PlacementResponseStatus::RESPONDED);
        $this->accepted = $this->applicantWithPhoto('accepted.jpg', PlacementResponseStatus::ACCEPTED);
    }

    public function test_pet_and_helper_reads_have_no_raw_media(): void
    {
        $profileUrl = "/api/helper-profiles/{$this->applicant->id}";

        foreach ([$this->owner, $this->volunteer, $this->applicant->user] as $viewer) {
            $this->assertDisplayPhotosOnly($this->actingAs($viewer)->getJson('/api/helper-profiles'), 'data.0.photos');
            $this->assertDisplayPhotosOnly(
                $response = $this->actingAs($viewer)->getJson($profileUrl),
                'data.photos',
                'data.placement_responses.0.placement_request.pet.photos',
            );
            $this->assertStringContainsString('current.jpg', $response->content());
            $this->assertDisplayPhotosOnly($this->actingAs($viewer)->getJson("/api/pets/{$this->pet->id}"), 'data.photos');
        }

        $this->actingAs($this->owner);
        $this->assertDisplayPhotosOnly($this->getJson('/api/my-pets'), 'data.0.photos');
        $this->assertDisplayPhotosOnly($this->getJson('/api/my-pets/sections'), 'data.owned.0.photos');
    }

    public function test_helper_profile_writes_have_no_raw_media(): void
    {
        $city = City::factory()->create(['country' => 'VN', 'approved_at' => now()]);
        $user = User::factory()->create();
        $this->actingAs($user);
        $fields = [
            'country' => 'VN',
            'city_ids' => [$city->id],
            'phone_number' => '+84901234567',
            'experience' => 'Fostered before',
            'has_pets' => false,
            'has_children' => false,
            'request_types' => ['foster_free'],
            'photos' => [UploadedFile::fake()->image('one.jpg')],
        ];

        $created = $this->postJson('/api/helper-profiles', $fields);
        $this->assertDisplayPhotosOnly($created, 'data.photos');
        $url = '/api/helper-profiles/'.$created->json('data.id');

        $this->assertDisplayPhotosOnly($this->putJson($url, ['experience' => 'Two years']), 'data.photos');
        $photoId = $created->json('data.photos.0.id');
        $this->assertDisplayPhotosOnly($this->postJson("{$url}/photos/{$photoId}/set-primary"), 'data.photos');
        $this->assertDisplayPhotosOnly($this->postJson("{$url}/archive"), 'data.photos');
        $this->assertDisplayPhotosOnly($this->postJson("{$url}/restore"), 'data.photos');
    }

    public function test_only_the_rescue_and_the_applicant_get_an_applicants_photos(): void
    {
        $viewers = [
            'signed out' => [null, []],
            'unrelated user' => [User::factory()->create(), []],
            'applicant' => [$this->applicant->user, ['applicant.jpg']],
            'listing owner' => [$this->owner, ['applicant.jpg', 'accepted.jpg']],
            'group volunteer' => [$this->volunteer, ['applicant.jpg', 'accepted.jpg']],
        ];

        foreach ($viewers as $name => [$viewer, $expected]) {
            $this->app['auth']->forgetGuards();
            if ($viewer !== null) {
                $this->actingAs($viewer);
            }

            foreach ([
                "/api/pets/{$this->pet->id}",
                "/api/pets/{$this->pet->id}/view",
                "/api/placement-requests/{$this->listing->id}",
            ] as $url) {
                $content = $this->getJson($url)->assertOk()->content();
                foreach (['applicant.jpg', 'accepted.jpg'] as $photo) {
                    $this->assertSame(in_array($photo, $expected, true), str_contains($content, $photo), "{$name}: {$photo} in {$url}");
                }
            }
        }
    }

    private function applicantWithPhoto(string $photo, PlacementResponseStatus $status): HelperProfile
    {
        $profile = HelperProfile::factory()->create(['status' => HelperProfileStatus::PRIVATE]);
        $profile->addMedia(UploadedFile::fake()->image($photo))->toMediaCollection('photos');
        PlacementRequestResponse::factory()->create([
            'placement_request_id' => $this->listing->id,
            'helper_profile_id' => $profile->id,
            'status' => $status,
        ]);

        return $profile;
    }

    private function assertDisplayPhotosOnly(TestResponse $response, string ...$photosAt): void
    {
        $response->assertSuccessful();
        $this->assertStringNotContainsString('"media":', $response->content());
        $this->assertStringNotContainsString('removed.jpg', $response->content());
        foreach ($photosAt as $path) {
            $response->assertJsonCount(1, $path);
        }
    }
}
