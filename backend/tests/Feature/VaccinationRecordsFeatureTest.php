<?php

namespace Tests\Feature;

use App\Models\Pet;
use App\Models\PetType;
use App\Models\User;
use App\Models\VaccinationRecord;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class VaccinationRecordsFeatureTest extends TestCase
{
    use RefreshDatabase;

    protected User $owner;

    protected User $otherUser;

    protected PetType $catType;

    protected PetType $dogType;

    protected Pet $cat;

    protected Pet $dog;

    protected function setUp(): void
    {
        parent::setUp();

        $this->owner = User::factory()->create();
        $this->otherUser = User::factory()->create();

        $this->catType = PetType::create([
            'id' => 1,
            'name' => 'Cat',
            'slug' => 'cat',
            'is_system' => true,
            'display_order' => 1,
        ]);

        $this->dogType = PetType::create([
            'id' => 2,
            'name' => 'Dog',
            'slug' => 'dog',
            'is_system' => true,
            'display_order' => 2,
        ]);

        $this->cat = Pet::factory()->create([
            'created_by' => $this->owner->id,
            'pet_type_id' => $this->catType->id,
        ]);

        $this->dog = Pet::factory()->create([
            'created_by' => $this->owner->id,
            'pet_type_id' => $this->dogType->id,
        ]);
    }

    public function test_owner_can_crud_vaccinations_for_cat()
    {
        Sanctum::actingAs($this->owner);

        // Create
        $create = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
            'due_at' => '2025-06-01',
            'notes' => 'Booster next year',
        ]);
        $create->assertStatus(201);
        $id = $create->json('data.id');

        // Index
        $this->getJson("/api/pets/{$this->cat->id}/vaccinations")
            ->assertOk()
            ->assertJsonStructure(['data' => ['data', 'links', 'meta']]);

        // Show
        $this->getJson("/api/pets/{$this->cat->id}/vaccinations/{$id}")
            ->assertOk()
            ->assertJsonPath('data.id', $id);

        // Update
        $this->putJson("/api/pets/{$this->cat->id}/vaccinations/{$id}", [
            'notes' => 'Updated notes',
        ])->assertOk()->assertJsonPath('data.notes', 'Updated notes');

        // Delete
        $this->deleteJson("/api/pets/{$this->cat->id}/vaccinations/{$id}")
            ->assertOk()->assertJson(['data' => true]);
    }

    public function test_non_owner_cannot_access_vaccinations()
    {
        Sanctum::actingAs($this->otherUser);

        $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ])->assertStatus(403);

        $this->getJson("/api/pets/{$this->cat->id}/vaccinations")->assertStatus(403);
    }

    public function test_unique_vaccination_per_date_and_name()
    {
        Sanctum::actingAs($this->owner);

        $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ])->assertCreated();

        $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ])->assertStatus(422)->assertJsonValidationErrors(['administered_at']);
    }

    public function test_vaccination_create_replays_without_creating_a_duplicate()
    {
        Cache::flush();
        Sanctum::actingAs($this->owner);

        $payload = [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
            'due_at' => '2025-06-01',
            'notes' => 'Offline replay',
        ];

        $first = $this->withHeader('Idempotency-Key', 'vaccination-create-1')
            ->postJson("/api/pets/{$this->cat->id}/vaccinations", $payload);

        $second = $this->withHeader('Idempotency-Key', 'vaccination-create-1')
            ->postJson("/api/pets/{$this->cat->id}/vaccinations", $payload);

        $first->assertCreated();
        $second->assertCreated()
            ->assertExactJson($first->json());

        $this->assertDatabaseCount('vaccination_records', 1);
    }

    public function test_vaccination_create_conflicts_when_reusing_idempotency_key_with_different_payload()
    {
        Cache::flush();
        Sanctum::actingAs($this->owner);

        $key = 'vaccination-create-2';

        $this->withHeader('Idempotency-Key', $key)
            ->postJson("/api/pets/{$this->cat->id}/vaccinations", [
                'vaccine_name' => 'Rabies',
                'administered_at' => '2024-06-01',
            ])
            ->assertCreated();

        $this->withHeader('Idempotency-Key', $key)
            ->postJson("/api/pets/{$this->cat->id}/vaccinations", [
                'vaccine_name' => 'FVRCP',
                'administered_at' => '2024-06-01',
            ])
            ->assertStatus(409)
            ->assertJson([
                'success' => false,
                'message' => __('messages.idempotency.conflict'),
            ]);

        $this->assertDatabaseCount('vaccination_records', 1);
    }

    public function test_vaccination_update_replays_without_applying_twice()
    {
        Cache::flush();
        Sanctum::actingAs($this->owner);

        $create = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ]);
        $create->assertCreated();
        $id = $create->json('data.id');

        $headers = ['Idempotency-Key' => 'vaccination-update-1'];
        $payload = ['notes' => 'Updated offline'];

        $first = $this->withHeader('Idempotency-Key', $headers['Idempotency-Key'])
            ->putJson("/api/pets/{$this->cat->id}/vaccinations/{$id}", $payload);

        $second = $this->withHeader('Idempotency-Key', $headers['Idempotency-Key'])
            ->putJson("/api/pets/{$this->cat->id}/vaccinations/{$id}", $payload);

        $first->assertOk()
            ->assertJsonPath('data.notes', 'Updated offline');
        $second->assertOk()
            ->assertExactJson($first->json());

        $this->assertDatabaseHas('vaccination_records', [
            'id' => $id,
            'notes' => 'Updated offline',
        ]);
    }

    public function test_vaccination_update_conflicts_when_reusing_idempotency_key_with_different_payload()
    {
        Cache::flush();
        Sanctum::actingAs($this->owner);

        $create = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ]);
        $create->assertCreated();
        $id = $create->json('data.id');

        $key = 'vaccination-update-2';

        $this->withHeader('Idempotency-Key', $key)
            ->putJson("/api/pets/{$this->cat->id}/vaccinations/{$id}", [
                'notes' => 'First edit',
            ])
            ->assertOk();

        $this->withHeader('Idempotency-Key', $key)
            ->putJson("/api/pets/{$this->cat->id}/vaccinations/{$id}", [
                'notes' => 'Different edit',
            ])
            ->assertStatus(409)
            ->assertJson([
                'success' => false,
                'message' => __('messages.idempotency.conflict'),
            ]);

        $this->assertDatabaseHas('vaccination_records', [
            'id' => $id,
            'notes' => 'First edit',
        ]);
    }

    public function test_vaccination_delete_replays_without_deleting_twice()
    {
        Cache::flush();
        Sanctum::actingAs($this->owner);

        $create = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ]);
        $create->assertCreated();
        $id = $create->json('data.id');

        $headers = ['Idempotency-Key' => 'vaccination-delete-1'];
        $url = "/api/pets/{$this->cat->id}/vaccinations/{$id}";

        $first = $this->withHeader('Idempotency-Key', $headers['Idempotency-Key'])
            ->deleteJson($url);

        $second = $this->withHeader('Idempotency-Key', $headers['Idempotency-Key'])
            ->deleteJson($url);

        $first->assertOk()
            ->assertJson(['data' => true, 'success' => true]);
        $second->assertOk()
            ->assertExactJson($first->json());

        $this->assertDatabaseMissing('vaccination_records', ['id' => $id]);
    }

    public function test_vaccination_delete_conflicts_when_reusing_idempotency_key_for_a_different_record()
    {
        Cache::flush();
        Sanctum::actingAs($this->owner);

        $firstCreate = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ]);
        $firstCreate->assertCreated();
        $firstId = $firstCreate->json('data.id');

        $secondCreate = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'FVRCP',
            'administered_at' => '2024-07-01',
        ]);
        $secondCreate->assertCreated();
        $secondId = $secondCreate->json('data.id');

        $key = 'vaccination-delete-2';

        $this->withHeader('Idempotency-Key', $key)
            ->deleteJson("/api/pets/{$this->cat->id}/vaccinations/{$firstId}")
            ->assertOk()
            ->assertJson(['data' => true]);

        $this->withHeader('Idempotency-Key', $key)
            ->deleteJson("/api/pets/{$this->cat->id}/vaccinations/{$secondId}")
            ->assertStatus(409)
            ->assertJson([
                'success' => false,
                'message' => __('messages.idempotency.conflict'),
            ]);

        $this->assertDatabaseMissing('vaccination_records', ['id' => $firstId]);
        $this->assertDatabaseHas('vaccination_records', ['id' => $secondId]);
    }

    public function test_admin_cannot_access_other_pets_vaccinations_via_main_app()
    {
        $admin = User::factory()->create();
        Role::firstOrCreate(['name' => 'admin']);
        $admin->assignRole('admin');

        Sanctum::actingAs($admin);
        $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-01',
        ])->assertForbidden();

        $this->getJson("/api/pets/{$this->cat->id}/vaccinations")->assertForbidden();
    }

    public function test_owner_can_record_and_clear_a_dogs_next_date(): void
    {
        Sanctum::actingAs($this->owner);
        $url = "/api/pets/{$this->dog->id}/vaccinations";
        $id = $this->postJson($url, [
            'vaccine_name' => 'Rabies',
            'administered_at' => today()->toDateString(),
            'due_at' => today()->addYear()->toDateString(),
        ])->assertCreated()->json('data.id');

        $this->putJson("$url/$id", ['due_at' => null])->assertOk()->assertJsonPath('data.due_at', null);
        $this->getJson("$url?status=all")->assertOk()->assertJsonPath('data.data.0.vaccine_name', 'Rabies');
    }

    public function test_owner_can_renew_vaccination()
    {
        Sanctum::actingAs($this->owner);

        // Create initial vaccination
        $create = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2023-06-01',
            'due_at' => '2024-06-01',
        ]);
        $create->assertStatus(201);
        $oldId = $create->json('data.id');

        // Renew the vaccination
        $renew = $this->postJson("/api/pets/{$this->cat->id}/vaccinations/{$oldId}/renew", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-15',
            'due_at' => '2025-06-15',
            'notes' => 'Annual renewal',
        ]);
        $renew->assertStatus(201);
        $newId = $renew->json('data.id');

        // Verify new record was created
        $this->assertNotEquals($oldId, $newId);
        $this->assertEquals('Rabies', $renew->json('data.vaccine_name'));
        $this->assertStringContainsString('2024-06-15', $renew->json('data.administered_at'));
        $this->assertNull($renew->json('data.completed_at'));

        // Verify old record was marked as completed
        $oldRecord = $this->getJson("/api/pets/{$this->cat->id}/vaccinations/{$oldId}");
        $oldRecord->assertOk();
        $this->assertNotNull($oldRecord->json('data.completed_at'));
    }

    public function test_owner_can_reactivate_overdue_record_after_deleting_mistaken_renewal(): void
    {
        Sanctum::actingAs($this->owner);
        $record = $this->cat->vaccinations()->create([
            'vaccine_name' => 'Rabies',
            'administered_at' => today()->subYears(2)->toDateString(),
            'due_at' => today()->subYear()->toDateString(),
            'notes' => 'Original notes',
        ]);
        $dueAt = $record->due_at->toDateString();
        $renewal = $this->postJson("/api/pets/{$this->cat->id}/vaccinations/{$record->id}/renew", [
            'vaccine_name' => 'Rabies',
            'administered_at' => today()->toDateString(),
            'due_at' => today()->addYear()->toDateString(),
        ])->assertCreated();
        $newId = $renewal->json('data.id');
        $this->deleteJson("/api/pets/{$this->cat->id}/vaccinations/{$newId}")->assertOk();
        $this->assertNotNull($record->fresh()->completed_at);

        $url = "/api/pets/{$this->cat->id}/vaccinations/{$record->id}/reactivate";
        $this->postJson($url)->assertOk()
            ->assertJsonPath('data.completed_at', null)
            ->assertJsonPath('data.is_overdue', true)
            ->assertJsonPath('data.notes', 'Original notes');
        $this->assertEquals($dueAt, $record->fresh()->due_at->toDateString());
        $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=active")
            ->assertOk()->assertJsonPath('data.data.0.id', $record->id);
        $this->postJson($url)->assertOk()->assertJsonPath('data.completed_at', null);
    }

    public function test_reactivation_requires_pet_access_and_matching_pet(): void
    {
        $record = $this->cat->vaccinations()->create([
            'vaccine_name' => 'Rabies',
            'administered_at' => today()->subYear()->toDateString(),
            'completed_at' => now(),
        ]);
        Sanctum::actingAs($this->otherUser);
        $this->postJson("/api/pets/{$this->cat->id}/vaccinations/{$record->id}/reactivate")->assertForbidden();
        Sanctum::actingAs($this->owner);
        $otherCat = Pet::factory()->create([
            'created_by' => $this->owner->id,
            'pet_type_id' => $this->catType->id,
        ]);
        $this->postJson("/api/pets/{$otherCat->id}/vaccinations/{$record->id}/reactivate")->assertNotFound();
        $this->assertNotNull($record->fresh()->completed_at);
    }

    public function test_reactivation_rejects_stale_version(): void
    {
        Sanctum::actingAs($this->owner);
        $record = $this->cat->vaccinations()->create([
            'vaccine_name' => 'Rabies',
            'administered_at' => today()->subYear()->toDateString(),
            'completed_at' => now(),
        ]);
        $this->postJson("/api/pets/{$this->cat->id}/vaccinations/{$record->id}/reactivate", [
            'base_version' => now()->subDay()->toJSON(),
        ])->assertConflict();
        $this->assertNotNull($record->fresh()->completed_at);
    }

    public function test_cannot_renew_completed_vaccination()
    {
        Sanctum::actingAs($this->owner);

        // Create initial vaccination
        $create = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2023-06-01',
            'due_at' => '2024-06-01',
        ]);
        $create->assertStatus(201);
        $oldId = $create->json('data.id');

        // Renew once
        $this->postJson("/api/pets/{$this->cat->id}/vaccinations/{$oldId}/renew", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-15',
            'due_at' => '2025-06-15',
        ])->assertStatus(201);

        // Try to renew the already-completed record
        $this->postJson("/api/pets/{$this->cat->id}/vaccinations/{$oldId}/renew", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-07-01',
            'due_at' => '2025-07-01',
        ])->assertStatus(422)->assertJsonValidationErrors(['record']);
    }

    public function test_list_vaccinations_filters_by_status()
    {
        Sanctum::actingAs($this->owner);

        // Create and renew a vaccination
        $create = $this->postJson("/api/pets/{$this->cat->id}/vaccinations", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2023-06-01',
            'due_at' => '2024-06-01',
        ]);
        $oldId = $create->json('data.id');

        $this->postJson("/api/pets/{$this->cat->id}/vaccinations/{$oldId}/renew", [
            'vaccine_name' => 'Rabies',
            'administered_at' => '2024-06-15',
            'due_at' => '2025-06-15',
        ]);

        // Default (active) should return 1 record
        $active = $this->getJson("/api/pets/{$this->cat->id}/vaccinations");
        $active->assertOk();
        $this->assertCount(1, $active->json('data.data'));
        $this->assertNull($active->json('data.data.0.completed_at'));

        // Completed should return 1 record
        $completed = $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=completed");
        $completed->assertOk();
        $this->assertCount(1, $completed->json('data.data'));
        $this->assertNotNull($completed->json('data.data.0.completed_at'));

        // All should return 2 records
        $all = $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=all");
        $all->assertOk();
        $this->assertCount(2, $all->json('data.data'));
    }

    public function test_list_vaccinations_filters_overdue_and_exposes_is_overdue(): void
    {
        Sanctum::actingAs($this->owner);
        Carbon::setTestNow(Carbon::parse('2026-07-23 12:00:00', 'UTC'));

        try {
            $overdue = VaccinationRecord::factory()->create([
                'pet_id' => $this->cat->id,
                'vaccine_name' => 'Rabies',
                'administered_at' => '2025-07-01',
                'due_at' => '2026-07-22',
                'completed_at' => null,
            ]);
            $dueToday = VaccinationRecord::factory()->create([
                'pet_id' => $this->cat->id,
                'vaccine_name' => 'FVRCP',
                'administered_at' => '2025-07-01',
                'due_at' => '2026-07-23',
                'completed_at' => null,
            ]);
            $dueTomorrow = VaccinationRecord::factory()->create([
                'pet_id' => $this->cat->id,
                'vaccine_name' => 'FeLV',
                'administered_at' => '2025-07-01',
                'due_at' => '2026-07-24',
                'completed_at' => null,
            ]);
            $noDue = VaccinationRecord::factory()->create([
                'pet_id' => $this->cat->id,
                'vaccine_name' => 'No Due',
                'administered_at' => '2025-07-01',
                'due_at' => null,
                'completed_at' => null,
            ]);
            $completedPastDue = VaccinationRecord::factory()->completed()->create([
                'pet_id' => $this->cat->id,
                'vaccine_name' => 'Old Rabies',
                'administered_at' => '2024-07-01',
                'due_at' => '2025-07-01',
            ]);

            $overdueList = $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=overdue");
            $overdueList->assertOk();
            $this->assertSame([$overdue->id], collect($overdueList->json('data.data'))->pluck('id')->all());
            $this->assertTrue($overdueList->json('data.data.0.is_overdue'));

            $active = $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=active");
            $active->assertOk();
            $activeIds = collect($active->json('data.data'))->pluck('id')->sort()->values()->all();
            $this->assertSame(
                collect([$overdue->id, $dueToday->id, $dueTomorrow->id, $noDue->id])->sort()->values()->all(),
                $activeIds
            );
            $byId = collect($active->json('data.data'))->keyBy('id');
            $this->assertTrue($byId[$overdue->id]['is_overdue']);
            $this->assertFalse($byId[$dueToday->id]['is_overdue']);
            $this->assertFalse($byId[$dueTomorrow->id]['is_overdue']);
            $this->assertFalse($byId[$noDue->id]['is_overdue']);

            $all = $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=all");
            $all->assertOk();
            $this->assertCount(5, $all->json('data.data'));
            $this->assertArrayHasKey('current_page', $all->json('data.meta'));
            $allById = collect($all->json('data.data'))->keyBy('id');
            $this->assertTrue($allById[$overdue->id]['is_overdue']);
            $this->assertFalse($allById[$completedPastDue->id]['is_overdue']);

            $show = $this->getJson("/api/pets/{$this->cat->id}/vaccinations/{$overdue->id}");
            $show->assertOk()->assertJsonPath('data.is_overdue', true);
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_vaccination_overdue_uses_application_timezone_calendar_date(): void
    {
        Sanctum::actingAs($this->owner);
        config(['app.timezone' => 'Asia/Ho_Chi_Minh']);
        date_default_timezone_set('Asia/Ho_Chi_Minh');
        // 2026-07-22 20:00 UTC == 2026-07-23 03:00 in Asia/Ho_Chi_Minh
        Carbon::setTestNow(Carbon::parse('2026-07-22 20:00:00', 'UTC'));

        try {
            $dueYesterdayApp = VaccinationRecord::factory()->create([
                'pet_id' => $this->cat->id,
                'vaccine_name' => 'App Yesterday',
                'administered_at' => '2025-07-01',
                'due_at' => '2026-07-22',
                'completed_at' => null,
            ]);
            $dueTodayApp = VaccinationRecord::factory()->create([
                'pet_id' => $this->cat->id,
                'vaccine_name' => 'App Today',
                'administered_at' => '2025-07-01',
                'due_at' => '2026-07-23',
                'completed_at' => null,
            ]);

            $this->assertTrue($dueYesterdayApp->fresh()->is_overdue);
            $this->assertFalse($dueTodayApp->fresh()->is_overdue);

            $overdueList = $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=overdue");
            $overdueList->assertOk();
            $this->assertSame(
                [$dueYesterdayApp->id],
                collect($overdueList->json('data.data'))->pluck('id')->all()
            );
        } finally {
            Carbon::setTestNow();
            config(['app.timezone' => 'UTC']);
            date_default_timezone_set('UTC');
        }
    }

    public function test_list_vaccinations_rejects_invalid_status(): void
    {
        Sanctum::actingAs($this->owner);

        $this->getJson("/api/pets/{$this->cat->id}/vaccinations?status=expired")
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
    }
}
