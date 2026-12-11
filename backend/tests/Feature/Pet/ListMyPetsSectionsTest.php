<?php

declare(strict_types=1);

namespace Tests\Feature\Pet;

use App\Enums\GroupRole;
use App\Enums\PetRelationshipType;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\GroupPet;
use App\Models\PetRelationship;
use App\Models\User;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ListMyPetsSectionsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PetTypeSeeder::class);
    }

    #[Test]
    public function it_returns_deduplicated_sections_with_viewer_permissions_and_shared(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();

        $owned = $this->createPetWithOwner($user);

        $foster = $this->createPetWithOwner($other);
        PetRelationship::factory()->foster()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $foster->id,
            'created_by' => $other->id,
        ]);

        $shared = $this->createPetWithOwner($other);
        PetRelationship::factory()->editor()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $shared->id,
            'created_by' => $other->id,
        ]);

        $viewerShared = $this->createPetWithOwner($other);
        PetRelationship::factory()->viewer()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $viewerShared->id,
            'created_by' => $other->id,
        ]);

        $pastFoster = $this->createPetWithOwner($other);
        PetRelationship::factory()->foster()->create([
            'user_id' => $user->id,
            'pet_id' => $pastFoster->id,
            'created_by' => $other->id,
            'end_at' => now()->subDay(),
        ]);

        Sanctum::actingAs($user);

        $response = $this->getJson('/api/my-pets/sections');

        $response->assertOk()
            ->assertJsonPath('data.context.type', 'all')
            ->assertJsonPath('data.owned.0.id', $owned->id)
            ->assertJsonPath('data.owned.0.viewer_permissions.is_owner', true)
            ->assertJsonPath('data.fostering_active.0.id', $foster->id)
            ->assertJsonPath('data.fostering_active.0.viewer_permissions.is_foster', true)
            ->assertJsonPath('data.fostering_past.0.id', $pastFoster->id);

        $sharedIds = collect($response->json('data.shared'))->pluck('id')->all();
        $this->assertEqualsCanonicalizing([$shared->id, $viewerShared->id], $sharedIds);

        $editorCard = collect($response->json('data.shared'))->firstWhere('id', $shared->id);
        $this->assertTrue($editorCard['viewer_permissions']['can_edit']);
        $this->assertTrue($editorCard['viewer_permissions']['is_editor']);
        $this->assertSame(
            [['type' => 'relationship', 'role' => PetRelationshipType::EDITOR->value]],
            $editorCard['viewer_permissions']['access_sources']
        );
    }

    #[Test]
    public function it_filters_by_group_id_for_members_and_forbids_non_members(): void
    {
        $admin = User::factory()->create();
        $member = User::factory()->create();
        $outsider = User::factory()->create();

        $group = Group::factory()->create([
            'name' => 'Sections Group',
            'created_by_user_id' => $admin->id,
        ]);
        GroupMembership::factory()->admin()->active()->create([
            'group_id' => $group->id,
            'user_id' => $admin->id,
        ]);
        GroupMembership::factory()->member()->active()->create([
            'group_id' => $group->id,
            'user_id' => $member->id,
            'invited_by_user_id' => $admin->id,
        ]);

        $inGroup = $this->createPetWithOwner($admin);
        $outside = $this->createPetWithOwner($admin);
        GroupPet::factory()->active()->create([
            'group_id' => $group->id,
            'pet_id' => $inGroup->id,
            'added_by_user_id' => $admin->id,
        ]);

        Sanctum::actingAs($member);

        $memberResponse = $this->getJson("/api/my-pets/sections?group_id={$group->id}");
        $memberResponse->assertOk()
            ->assertJsonPath('data.context.type', 'group')
            ->assertJsonPath('data.context.group_id', $group->id)
            ->assertJsonPath('data.context.group_name', 'Sections Group');

        $memberIds = collect([
            ...$memberResponse->json('data.owned'),
            ...$memberResponse->json('data.shared'),
            ...$memberResponse->json('data.fostering_active'),
            ...$memberResponse->json('data.fostering_past'),
        ])->pluck('id')->all();

        $this->assertEqualsCanonicalizing([$inGroup->id], $memberIds);
        $this->assertNotContains($outside->id, $memberIds);

        $sharedCard = collect($memberResponse->json('data.shared'))->firstWhere('id', $inGroup->id);
        $this->assertNotNull($sharedCard);
        $this->assertContains(
            [
                'type' => 'group',
                'id' => $group->id,
                'name' => 'Sections Group',
                'role' => GroupRole::MEMBER->value,
            ],
            $sharedCard['viewer_permissions']['access_sources']
        );

        Sanctum::actingAs($outsider);

        $this->getJson("/api/my-pets/sections?group_id={$group->id}")
            ->assertForbidden()
            ->assertJson([
                'success' => false,
                'data' => null,
                'message' => __('messages.forbidden'),
            ]);
    }

    #[Test]
    public function it_returns_group_history_with_no_viewer_permissions(): void
    {
        $member = User::factory()->create();
        $group = Group::factory()->create(['created_by_user_id' => $member->id]);
        GroupMembership::factory()->admin()->active()->create([
            'group_id' => $group->id,
            'user_id' => $member->id,
        ]);

        $pastPet = $this->createPetWithOwner($member);
        $returnedPet = $this->createPetWithOwner($member);
        foreach ([$pastPet, $returnedPet] as $pet) {
            GroupPet::factory()->ended()->create([
                'group_id' => $group->id,
                'pet_id' => $pet->id,
                'added_by_user_id' => $member->id,
            ]);
        }
        GroupPet::factory()->active()->create([
            'group_id' => $group->id,
            'pet_id' => $returnedPet->id,
            'added_by_user_id' => $member->id,
        ]);

        Sanctum::actingAs($member);

        $this->getJson("/api/my-pets/sections?group_id={$group->id}")
            ->assertOk()
            ->assertJsonCount(1, 'data.owned')
            ->assertJsonPath('data.owned.0.id', $returnedPet->id)
            ->assertJsonPath('data.owned.0.viewer_permissions.can_edit', true)
            ->assertJsonCount(1, 'data.group_past')
            ->assertJsonPath('data.group_past.0.id', $pastPet->id)
            ->assertJsonPath('data.group_past.0.viewer_permissions.can_edit', false)
            ->assertJsonPath('data.group_past.0.viewer_permissions.can_view_contact', false)
            ->assertJsonPath('data.group_past.0.viewer_permissions.access_sources', []);
    }

    #[Test]
    public function it_loads_media_for_group_pet_cards_in_one_query(): void
    {
        Storage::fake('public');
        Storage::fake('private');
        $member = User::factory()->create();
        $group = Group::factory()->create(['created_by_user_id' => $member->id]);
        GroupMembership::factory()->admin()->active()->create([
            'group_id' => $group->id,
            'user_id' => $member->id,
        ]);

        for ($index = 0; $index < 6; $index++) {
            $pet = $this->createPetWithOwner($member);
            GroupPet::factory()->active()->create([
                'group_id' => $group->id,
                'pet_id' => $pet->id,
                'added_by_user_id' => $member->id,
            ]);
        }

        $pet->addMedia(UploadedFile::fake()->image('active-card-photo.png'))->toMediaCollection('photos');
        $pet->addMedia(UploadedFile::fake()->image('removed-card-photo.png'))->toMediaCollection('deleted_photos');
        Sanctum::actingAs($member);
        DB::flushQueryLog();
        DB::enableQueryLog();

        try {
            $response = $this->getJson("/api/my-pets/sections?group_id={$group->id}")
                ->assertOk()
                ->assertJsonCount(6, 'data.owned')
                ->assertSee('active-card-photo')
                ->assertDontSee('removed-card-photo');

            foreach ($response->json('data.owned') as $card) {
                $this->assertArrayNotHasKey('media', $card);
                if ($card['id'] === $pet->id) {
                    $this->assertCount(1, $card['photos']);
                }
            }

            $mediaQueries = array_filter(
                DB::getQueryLog(),
                static fn (array $entry): bool => str_contains($entry['query'], 'from "media"'),
            );
            $this->assertCount(1, $mediaQueries);
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }
}
