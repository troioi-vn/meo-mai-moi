<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\HelperProfileApprovalStatus;
use App\Enums\HelperProfileStatus;
use App\Enums\PlacementRequestStatus;
use App\Filament\Resources\PetResource\Pages\ViewPet;
use App\Models\City;
use App\Models\HelperProfile;
use App\Models\Pet;
use App\Models\PetType;
use App\Models\PlacementRequest;
use App\Models\PlacementRequestResponse;
use App\Models\User;
use Database\Seeders\PetTypeSeeder;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Livewire\Livewire;
use Tests\TestCase;

/**
 * Signed-out visitors get display photos (`photos`, `photo_url`), never the
 * raw media library rows.
 */
class PublicPhotoFieldsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('private');
        $this->seed([PetTypeSeeder::class, RolesAndPermissionsSeeder::class]);
    }

    public function test_public_pet_responses_carry_only_current_display_photos(): void
    {
        $city = City::factory()->create(['country' => 'VN', 'approved_at' => now()]);
        $pet = $this->listedPet(['city_id' => $city->id]);
        $this->addPhoto($pet, 'current.jpg');
        $this->addPhoto($pet, 'removed.jpg');
        $this->removeAsAdmin($pet, 'removed.jpg');
        $this->assertCount(1, $pet->fresh()->getMedia('deleted_photos'));

        $listing = $pet->placementRequests()->sole();
        $applicant = HelperProfile::factory()->create();
        $applicant->addMedia(UploadedFile::fake()->image('applicant.jpg'))->toMediaCollection('photos');
        PlacementRequestResponse::factory()->create([
            'placement_request_id' => $listing->id,
            'helper_profile_id' => $applicant->id,
        ]);
        foreach ([
            '/api/pets/placement-requests' => 'data.0',
            '/api/pets/featured' => 'data.0',
            "/api/pets/{$pet->id}" => 'data',
            "/api/pets/{$pet->id}/view" => 'data',
            "/api/placement-requests/{$listing->id}" => null,
            "/api/placement-cities/vn/{$city->slug}" => null,
        ] as $url => $petAt) {
            $response = $this->getJson($url)->assertOk();

            $this->assertStringNotContainsString('"media":', $response->content(), $url);
            $this->assertStringNotContainsString('removed.jpg', $response->content(), $url);
            if ($petAt !== null) {
                $response->assertJsonCount(1, "{$petAt}.photos");
                $this->assertStringContainsString('current.jpg', $response->json("{$petAt}.photo_url"), $url);
            }
        }
    }

    public function test_public_helper_responses_carry_only_display_photos(): void
    {
        $profile = HelperProfile::factory()->create([
            'status' => HelperProfileStatus::PUBLIC,
            'approval_status' => HelperProfileApprovalStatus::APPROVED,
        ]);
        $profile->addMedia(UploadedFile::fake()->image('helper.jpg'))->toMediaCollection('photos');

        foreach (['/api/helpers' => 'data.0', "/api/helpers/{$profile->id}" => 'data'] as $url => $profileAt) {
            $this->getJson($url)
                ->assertOk()
                ->assertJsonMissingPath("{$profileAt}.media")
                ->assertJsonCount(1, "{$profileAt}.photos");
        }
    }

    public function test_the_listing_loads_photos_for_all_pets_at_once(): void
    {
        foreach (range(1, 3) as $number) {
            $this->addPhoto($this->listedPet(), "pet-{$number}.jpg");
        }

        DB::enableQueryLog();
        $this->getJson('/api/pets/placement-requests')->assertOk()->assertJsonCount(3, 'data');
        $mediaQueries = array_filter(DB::getQueryLog(), fn (array $query): bool => str_contains($query['query'], 'from "media"'));

        $this->assertCount(1, $mediaQueries);
    }

    /** @param  array<string, mixed>  $attributes */
    private function listedPet(array $attributes = []): Pet
    {
        $owner = User::factory()->create();
        $pet = $this->createPetWithOwner($owner, [
            'pet_type_id' => PetType::query()->where('slug', 'cat')->value('id'),
            'country' => 'VN',
            ...$attributes,
        ]);
        PlacementRequest::factory()->create([
            'pet_id' => $pet->id,
            'user_id' => $owner->id,
            'status' => PlacementRequestStatus::OPEN,
        ]);

        return $pet;
    }

    private function addPhoto(Pet $pet, string $name): void
    {
        $pet->addMedia(UploadedFile::fake()->image($name))->toMediaCollection('photos');
    }

    private function removeAsAdmin(Pet $pet, string $name): void
    {
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin);
        Livewire::test(ViewPet::class, ['record' => $pet->getRouteKey()])
            ->call('removePhoto', $pet->fresh()->getMedia('photos')->firstWhere('file_name', $name)->id);
        $this->app['auth']->logout();
        $this->app['auth']->forgetGuards();
    }
}
