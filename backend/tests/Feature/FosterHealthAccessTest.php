<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\PetRelationshipType;
use App\Models\MedicalRecord;
use App\Models\Pet;
use App\Models\PetMicrochip;
use App\Models\PetRelationship;
use App\Models\PetType;
use App\Models\User;
use App\Models\VaccinationRecord;
use App\Models\WeightHistory;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class FosterHealthAccessTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Pet $pet;

    /** @var array<string, int> */
    private array $records;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PetTypeSeeder::class);
        $this->owner = User::factory()->create();
        $this->pet = Pet::factory()->create([
            'created_by' => $this->owner->id,
            'pet_type_id' => PetType::query()->where('slug', 'cat')->value('id'),
        ]);
        $this->records = [
            'weights' => WeightHistory::factory()->create(['pet_id' => $this->pet->id])->id,
            'medical-records' => MedicalRecord::query()->create([
                'pet_id' => $this->pet->id,
                'record_type' => 'Medication',
                'record_date' => now()->subWeek()->toDateString(),
            ])->id,
            'vaccinations' => VaccinationRecord::factory()->create(['pet_id' => $this->pet->id, 'completed_at' => null])->id,
            'microchips' => PetMicrochip::factory()->create(['pet_id' => $this->pet->id])->id,
        ];
    }

    /** @return array<string, array{string}> */
    public static function healthResources(): array
    {
        return [
            'weights' => ['weights'],
            'medical records' => ['medical-records'],
            'vaccinations' => ['vaccinations'],
            'microchips' => ['microchips'],
        ];
    }

    #[DataProvider('healthResources')]
    public function test_an_active_foster_reads_health_records_but_cannot_change_them(string $resource): void
    {
        $url = "/api/pets/{$this->pet->id}/{$resource}";
        $id = $this->records[$resource];
        $this->actingAs($this->relatedUser(PetRelationshipType::FOSTER));

        $this->getJson($url)->assertOk()->assertJsonPath('data.data.0.id', $id);
        $this->getJson("{$url}/{$id}")->assertOk()->assertJsonPath('data.id', $id);

        $this->postJson($url, [])->assertForbidden();
        $this->putJson("{$url}/{$id}", [])->assertForbidden();
        $this->deleteJson("{$url}/{$id}")->assertForbidden();
    }

    #[DataProvider('healthResources')]
    public function test_a_finished_foster_loses_access(string $resource): void
    {
        $this->actingAs($this->relatedUser(PetRelationshipType::FOSTER, ended: true));

        $this->getJson("/api/pets/{$this->pet->id}/{$resource}")->assertForbidden();
        $this->getJson("/api/pets/{$this->pet->id}/{$resource}/{$this->records[$resource]}")->assertForbidden();
    }

    #[DataProvider('healthResources')]
    public function test_sitters_and_viewers_still_cannot_read_health_records(string $resource): void
    {
        foreach ([PetRelationshipType::SITTER, PetRelationshipType::VIEWER] as $type) {
            $this->app['auth']->forgetGuards();
            $this->actingAs($this->relatedUser($type));

            $this->getJson("/api/pets/{$this->pet->id}/{$resource}")->assertForbidden();
        }
    }

    #[DataProvider('healthResources')]
    public function test_a_foster_cannot_reach_another_pets_record(string $resource): void
    {
        $other = Pet::factory()->create([
            'created_by' => $this->owner->id,
            'pet_type_id' => $this->pet->pet_type_id,
        ]);
        PetRelationship::create([
            'pet_id' => $other->id,
            'user_id' => ($foster = User::factory()->create())->id,
            'relationship_type' => PetRelationshipType::FOSTER,
            'start_at' => now(),
            'created_by' => $this->owner->id,
        ]);
        $this->actingAs($foster);

        $this->getJson("/api/pets/{$other->id}/{$resource}/{$this->records[$resource]}")->assertNotFound();
    }

    public function test_the_pet_response_says_who_may_view_health(): void
    {
        foreach ([
            [PetRelationshipType::FOSTER, true],
            [PetRelationshipType::EDITOR, true],
            [PetRelationshipType::SITTER, false],
        ] as [$type, $expected]) {
            $this->app['auth']->forgetGuards();
            $this->actingAs($this->relatedUser($type));

            $this->getJson("/api/pets/{$this->pet->id}")
                ->assertOk()
                ->assertJsonPath('data.viewer_permissions.can_view_health', $expected);
        }
    }

    private function relatedUser(PetRelationshipType $type, bool $ended = false): User
    {
        $user = User::factory()->create();
        PetRelationship::create([
            'pet_id' => $this->pet->id,
            'user_id' => $user->id,
            'relationship_type' => $type,
            'start_at' => now()->subMonth(),
            'end_at' => $ended ? now()->subDay() : null,
            'created_by' => $this->owner->id,
        ]);

        return $user;
    }
}
