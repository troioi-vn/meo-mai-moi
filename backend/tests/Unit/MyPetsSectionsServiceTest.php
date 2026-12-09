<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\GroupPet;
use App\Models\PetRelationship;
use App\Models\User;
use App\Services\MyPetsSectionsService;
use App\Services\PetAccessService;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class MyPetsSectionsServiceTest extends TestCase
{
    use RefreshDatabase;

    private MyPetsSectionsService $sections;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PetTypeSeeder::class);
        $this->sections = new MyPetsSectionsService(new PetAccessService);
    }

    #[Test]
    public function sections_deduplicate_by_priority_and_include_shared(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();

        $ownedPet = $this->createPetWithOwner($user);
        // Owner previously fostered this pet — should stay in owned only.
        PetRelationship::factory()->foster()->create([
            'user_id' => $user->id,
            'pet_id' => $ownedPet->id,
            'created_by' => $other->id,
            'start_at' => now()->subMonths(2),
            'end_at' => now()->subMonth(),
        ]);

        $activeFoster = $this->createPetWithOwner($other);
        PetRelationship::factory()->foster()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $activeFoster->id,
            'created_by' => $other->id,
        ]);

        $sharedEditor = $this->createPetWithOwner($other);
        PetRelationship::factory()->editor()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $sharedEditor->id,
            'created_by' => $other->id,
        ]);

        $sharedViewer = $this->createPetWithOwner($other);
        PetRelationship::factory()->viewer()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $sharedViewer->id,
            'created_by' => $other->id,
        ]);

        $sharedSitter = $this->createPetWithOwner($other);
        PetRelationship::factory()->sitter()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $sharedSitter->id,
            'created_by' => $other->id,
        ]);

        $pastFoster = $this->createPetWithOwner($other);
        PetRelationship::factory()->foster()->create([
            'user_id' => $user->id,
            'pet_id' => $pastFoster->id,
            'created_by' => $other->id,
            'start_at' => now()->subWeeks(2),
            'end_at' => now()->subWeek(),
        ]);

        // Past foster that is now shared via editor → shared only, not fostering_past.
        $pastFosterNowShared = $this->createPetWithOwner($other);
        PetRelationship::factory()->foster()->create([
            'user_id' => $user->id,
            'pet_id' => $pastFosterNowShared->id,
            'created_by' => $other->id,
            'start_at' => now()->subWeeks(2),
            'end_at' => now()->subWeek(),
        ]);
        PetRelationship::factory()->editor()->active()->create([
            'user_id' => $user->id,
            'pet_id' => $pastFosterNowShared->id,
            'created_by' => $other->id,
        ]);

        $sections = $this->sections->sectionsForUser($user);

        $this->assertSame([$ownedPet->id], $sections['owned']->pluck('id')->all());
        $this->assertSame([$activeFoster->id], $sections['fostering_active']->pluck('id')->all());
        $this->assertEqualsCanonicalizing(
            [$sharedEditor->id, $sharedViewer->id, $sharedSitter->id, $pastFosterNowShared->id],
            $sections['shared']->pluck('id')->all()
        );
        $this->assertSame([$pastFoster->id], $sections['fostering_past']->pluck('id')->all());

        $ownedPermissions = $sections['owned']->first()->viewer_permissions;
        $this->assertTrue($ownedPermissions['is_owner']);
        $this->assertTrue($ownedPermissions['can_edit']);

        $sharedPermissions = $sections['shared']->firstWhere('id', $sharedEditor->id)->viewer_permissions;
        $this->assertTrue($sharedPermissions['is_editor']);
        $this->assertTrue($sharedPermissions['can_edit']);

        $sitterPermissions = $sections['shared']->firstWhere('id', $sharedSitter->id)->viewer_permissions;
        $this->assertTrue($sitterPermissions['is_sitter']);
        $this->assertFalse($sitterPermissions['can_edit']);
    }

    #[Test]
    public function sections_all_includes_group_only_pets_in_shared_without_duplicating_owned(): void
    {
        $owner = User::factory()->create();
        $member = User::factory()->create();
        $group = Group::factory()->create(['created_by_user_id' => $owner->id]);
        GroupMembership::factory()->admin()->active()->create([
            'group_id' => $group->id,
            'user_id' => $owner->id,
        ]);
        GroupMembership::factory()->member()->active()->create([
            'group_id' => $group->id,
            'user_id' => $member->id,
            'invited_by_user_id' => $owner->id,
        ]);

        $ownedInGroup = $this->createPetWithOwner($member);
        $groupOnly = $this->createPetWithOwner($owner);
        GroupPet::factory()->active()->create([
            'group_id' => $group->id,
            'pet_id' => $ownedInGroup->id,
            'added_by_user_id' => $member->id,
        ]);
        GroupPet::factory()->active()->create([
            'group_id' => $group->id,
            'pet_id' => $groupOnly->id,
            'added_by_user_id' => $owner->id,
        ]);

        $sections = $this->sections->sectionsForUser($member);

        $this->assertSame([$ownedInGroup->id], $sections['owned']->pluck('id')->all());
        $this->assertSame([$groupOnly->id], $sections['shared']->pluck('id')->all());
        $this->assertSame('all', $sections['context']['type']);
    }

    #[Test]
    public function sections_for_group_context_requires_membership_and_filters_pets(): void
    {
        $admin = User::factory()->create();
        $member = User::factory()->create();
        $outsider = User::factory()->create();
        $group = Group::factory()->create([
            'name' => 'Context Group',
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

        $sections = $this->sections->sectionsForUser($member, $group->id);
        $this->assertSame('group', $sections['context']['type']);
        $this->assertSame($group->id, $sections['context']['group_id']);
        $this->assertSame('Context Group', $sections['context']['group_name']);
        $this->assertSame([$inGroup->id], $sections['shared']->pluck('id')->all());
        $this->assertNotContains($outside->id, $sections['shared']->pluck('id')->all());

        $this->expectException(AuthorizationException::class);
        $this->sections->sectionsForUser($outsider, $group->id);
    }
}
