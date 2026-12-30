<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\HelperProfileApprovalStatus;
use App\Enums\HelperProfileStatus;
use App\Enums\PetRelationshipType;
use App\Enums\PetStatus;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Enums\PlacementResponseStatus;
use App\Enums\TransferRequestStatus;
use App\Models\City;
use App\Models\Group;
use App\Models\GroupMembership;
use App\Models\GroupPet;
use App\Models\HelperProfile;
use App\Models\Litter;
use App\Models\Pet;
use App\Models\PetRelationship;
use App\Models\PetType;
use App\Models\PlacementRequest;
use App\Models\PlacementRequestResponse;
use App\Models\TransferRequest;
use App\Models\User;
use App\Services\TransferRequestLifecycleService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\Test;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

/**
 * Endpoints that return another person's data must not return their account
 * record, their street address, or what they wrote privately to a rescue.
 */
class UserDataExposureTest extends TestCase
{
    use RefreshDatabase;

    private const EMAIL = 'private.person@example.com';

    private const STREET = '42 Hidden Lane';

    private const PHONE = '+84-900-555-0100';

    private const MESSAGE = 'I live by the lake, call me after six';

    private function personWithPrivateAccountData(): User
    {
        return User::factory()->create([
            'name' => 'Private Person',
            'email' => self::EMAIL,
            'google_id' => 'google-secret-1',
            'telegram_user_id' => 700700700,
            'telegram_chat_id' => '800800800',
            'telegram_username' => 'private_handle',
            'ban_reason' => 'internal moderation note',
        ]);
    }

    private function share(Pet $pet, User $user, PetRelationshipType $type): void
    {
        PetRelationship::create([
            'pet_id' => $pet->id,
            'user_id' => $user->id,
            'relationship_type' => $type,
            'start_at' => now(),
            'created_by' => $pet->created_by,
        ]);
    }

    /** @param list<string> $allowed */
    private function assertNoAccountData(TestResponse $response, array $allowed = []): void
    {
        $body = (string) $response->getContent();
        $secrets = [self::EMAIL, 'google-secret-1', '700700700', '800800800', 'private_handle', 'internal moderation note'];
        foreach (array_diff($secrets, $allowed) as $secret) {
            $this->assertStringNotContainsString($secret, $body);
        }
    }

    /** @return array<string, mixed> */
    private function newPetPayload(): array
    {
        $petType = PetType::factory()->create(['name' => 'Cat', 'slug' => 'cat', 'is_system' => true]);

        return [
            'name' => 'Probe',
            'country' => 'VN',
            'city_id' => City::factory()->create(['country' => 'VN'])->id,
            'pet_type_id' => $petType->id,
        ];
    }

    #[Test]
    public function creating_a_pet_cannot_share_it_with_a_stranger(): void
    {
        $stranger = $this->personWithPrivateAccountData();
        Sanctum::actingAs(User::factory()->create());
        $payload = $this->newPetPayload();

        foreach (['viewer_user_ids', 'editor_user_ids'] as $field) {
            $response = $this->postJson('/api/pets', [...$payload, $field => [$stranger->id]]);

            $response->assertStatus(422)->assertJsonValidationErrors([$field]);
            $this->assertNoAccountData($response);
        }

        $this->assertDatabaseMissing('pet_relationships', ['user_id' => $stranger->id]);
        $this->assertDatabaseMissing('pets', ['name' => 'Probe']);
    }

    #[Test]
    public function updating_a_pet_cannot_share_it_with_a_stranger(): void
    {
        $stranger = $this->personWithPrivateAccountData();
        $owner = User::factory()->create();
        $pet = $this->createPetWithOwner($owner, ['name' => 'Before']);
        Sanctum::actingAs($owner);

        foreach (['viewer_user_ids', 'editor_user_ids'] as $field) {
            $response = $this->putJson("/api/pets/{$pet->id}", ['name' => 'After', $field => [$stranger->id]]);

            $response->assertStatus(422)->assertJsonValidationErrors([$field]);
            $this->assertNoAccountData($response);
        }

        $this->assertDatabaseMissing('pet_relationships', ['user_id' => $stranger->id]);
        $this->assertSame('Before', $pet->refresh()->name);
    }

    #[Test]
    public function changing_a_role_cannot_add_a_stranger(): void
    {
        $stranger = $this->personWithPrivateAccountData();
        $owner = User::factory()->create();
        $pet = $this->createPetWithOwner($owner);
        Sanctum::actingAs($owner);

        $response = $this->putJson("/api/pets/{$pet->id}/users/{$stranger->id}", ['relationship_type' => 'viewer']);

        $response->assertStatus(422)->assertJsonPath('message', __('messages.sharing.user_not_suggested'));
        $this->assertNoAccountData($response);
        $this->assertDatabaseMissing('pet_relationships', ['user_id' => $stranger->id]);
    }

    #[Test]
    public function an_existing_viewer_can_become_an_editor_through_a_pet_update(): void
    {
        $owner = User::factory()->create();
        $viewer = $this->personWithPrivateAccountData();
        $pet = $this->createPetWithOwner($owner);
        $this->share($pet, $viewer, PetRelationshipType::VIEWER);
        Sanctum::actingAs($owner);

        $response = $this->putJson("/api/pets/{$pet->id}", [
            'viewer_user_ids' => [],
            'editor_user_ids' => [$viewer->id],
        ]);

        $response->assertOk()
            ->assertJsonPath('data.editors.0.id', $viewer->id)
            ->assertJsonPath('data.editors.0.name', 'Private Person')
            ->assertJsonMissingPath('data.editors.0.has_password')
            ->assertJsonCount(0, 'data.viewers');
        $this->assertNoAccountData($response);
    }

    #[Test]
    public function sharing_endpoints_return_only_the_collaborators_identity(): void
    {
        $owner = User::factory()->create();
        $collaborator = $this->personWithPrivateAccountData();
        $first = $this->createPetWithOwner($owner);
        $second = $this->createPetWithOwner($owner);
        $this->share($first, $collaborator, PetRelationshipType::VIEWER);
        Sanctum::actingAs($owner);

        $added = $this->postJson("/api/pets/{$second->id}/users", [
            'user_id' => $collaborator->id,
            'relationship_type' => 'viewer',
        ]);
        $added->assertCreated()->assertJsonPath('data.user', ['id' => $collaborator->id, 'name' => 'Private Person']);
        $this->assertNoAccountData($added);

        $changed = $this->putJson("/api/pets/{$second->id}/users/{$collaborator->id}", ['relationship_type' => 'editor']);
        $changed->assertOk()->assertJsonPath('data.user', ['id' => $collaborator->id, 'name' => 'Private Person']);
        $this->assertNoAccountData($changed);

        $shown = $this->getJson("/api/pets/{$second->id}");
        $shown->assertOk();
        $this->assertContains('Private Person', $shown->json('data.relationships.*.user.name'));
        $this->assertNoAccountData($shown);
    }

    #[Test]
    public function a_litter_does_not_expose_its_creator_or_address_to_a_stranger(): void
    {
        $creator = $this->personWithPrivateAccountData();
        $litter = Litter::factory()->create(['created_by' => $creator->id]);
        $this->createPetWithOwner($creator, [
            'litter_id' => $litter->id,
            'status' => PetStatus::LOST,
            'address' => self::STREET,
        ]);

        Sanctum::actingAs(User::factory()->create());
        $response = $this->getJson("/api/litters/{$litter->id}");
        $response->assertOk()->assertJsonCount(1, 'data.pets')
            ->assertJsonPath('data.creator', ['id' => $creator->id, 'name' => 'Private Person']);
        $this->assertNoAccountData($response);
        $this->assertStringNotContainsString(self::STREET, (string) $response->getContent());

        Sanctum::actingAs($creator);
        $this->getJson("/api/litters/{$litter->id}")->assertOk()->assertJsonPath('data.pets.0.address', self::STREET);
    }

    #[Test]
    public function featured_pets_exclude_private_pets(): void
    {
        $private = Pet::factory()->create(['status' => PetStatus::ACTIVE]);
        $lost = Pet::factory()->create(['status' => PetStatus::LOST, 'address' => self::STREET]);
        $listed = Pet::factory()->create(['status' => PetStatus::ACTIVE]);
        PlacementRequest::factory()->create(['pet_id' => $listed->id, 'status' => PlacementRequestStatus::OPEN]);
        $closed = Pet::factory()->create(['status' => PetStatus::ACTIVE]);
        PlacementRequest::factory()->create(['pet_id' => $closed->id, 'status' => PlacementRequestStatus::CANCELLED]);

        $response = $this->getJson('/api/pets/featured')->assertOk();

        $ids = $response->json('data.*.id');
        $this->assertEqualsCanonicalizing([$lost->id, $listed->id], $ids);
        $this->assertNotContains($private->id, $ids);
        $this->assertStringNotContainsString(self::STREET, (string) $response->getContent());
    }

    #[Test]
    public function the_placement_list_hides_addresses_and_closed_requests(): void
    {
        $pet = Pet::factory()->create(['address' => self::STREET]);
        $open = PlacementRequest::factory()->create(['pet_id' => $pet->id, 'status' => PlacementRequestStatus::OPEN]);
        PlacementRequest::factory()->create(['pet_id' => $pet->id, 'status' => PlacementRequestStatus::CANCELLED]);

        $response = $this->getJson('/api/pets/placement-requests')->assertOk();

        $this->assertSame([$open->id], $response->json('data.0.placement_requests.*.id'));
        $this->assertStringNotContainsString(self::STREET, (string) $response->getContent());
    }

    #[Test]
    public function only_people_who_can_edit_a_public_pet_see_its_address(): void
    {
        $owner = User::factory()->create();
        $pet = $this->createPetWithOwner($owner, ['status' => PetStatus::LOST, 'address' => self::STREET]);

        $this->getJson("/api/pets/{$pet->id}")->assertOk()->assertJsonPath('data.address', null);

        Sanctum::actingAs(User::factory()->create());
        $this->getJson("/api/pets/{$pet->id}")->assertOk()->assertJsonPath('data.address', null);

        Sanctum::actingAs($owner);
        $this->getJson("/api/pets/{$pet->id}")->assertOk()->assertJsonPath('data.address', self::STREET);
    }

    #[Test]
    public function an_applicants_message_is_visible_only_to_them_and_the_rescue(): void
    {
        $owner = User::factory()->create();
        $applicant = User::factory()->create();
        $pet = $this->createPetWithOwner($owner);
        $request = PlacementRequest::factory()->create([
            'pet_id' => $pet->id,
            'user_id' => $owner->id,
            'status' => PlacementRequestStatus::OPEN,
        ]);
        $message = 'Call me on +84 900 000 000, I live by the lake';
        PlacementRequestResponse::factory()->create([
            'placement_request_id' => $request->id,
            'helper_profile_id' => HelperProfile::factory()->create(['user_id' => $applicant->id])->id,
            'message' => $message,
        ]);

        foreach (["/api/pets/{$pet->id}", "/api/pets/{$pet->id}/view"] as $url) {
            $path = 'data.placement_requests.0.responses.0.message';
            $this->app['auth']->forgetGuards();
            $this->getJson($url)->assertOk()->assertJsonPath($path, null);

            Sanctum::actingAs(User::factory()->create());
            $this->getJson($url)->assertOk()->assertJsonPath($path, null);

            Sanctum::actingAs($applicant);
            $this->getJson($url)->assertOk()->assertJsonPath($path, $message);

            Sanctum::actingAs($owner);
            $this->getJson($url)->assertOk()->assertJsonPath($path, $message);
        }
    }

    #[Test]
    public function public_helper_profiles_hide_the_street_address(): void
    {
        $profile = HelperProfile::factory()->create([
            'approval_status' => HelperProfileApprovalStatus::APPROVED,
            'status' => HelperProfileStatus::PUBLIC,
            'address' => self::STREET,
            'zip_code' => '90210',
        ]);

        $this->getJson('/api/helpers')->assertOk()
            ->assertJsonPath('data.0.id', $profile->id)
            ->assertJsonMissingPath('data.0.address')
            ->assertJsonMissingPath('data.0.zip_code');
        $this->getJson("/api/helpers/{$profile->id}")->assertOk()
            ->assertJsonMissingPath('data.address')
            ->assertJsonMissingPath('data.zip_code');
    }

    #[Test]
    public function a_rescue_sees_an_applicants_email_but_not_their_account_or_other_applications(): void
    {
        $rescue = User::factory()->create();
        $applicant = $this->personWithPrivateAccountData();
        $profile = HelperProfile::factory()->create(['user_id' => $applicant->id]);

        $ownPet = $this->createPetWithOwner($rescue);
        $ownRequest = PlacementRequest::factory()->create(['pet_id' => $ownPet->id, 'user_id' => $rescue->id]);
        $ownResponse = PlacementRequestResponse::factory()->create([
            'placement_request_id' => $ownRequest->id,
            'helper_profile_id' => $profile->id,
        ]);
        $otherPet = Pet::factory()->create(['address' => self::STREET]);
        $otherResponse = PlacementRequestResponse::factory()->create([
            'placement_request_id' => PlacementRequest::factory()->create(['pet_id' => $otherPet->id])->id,
            'helper_profile_id' => $profile->id,
            'message' => 'Private words for another rescue',
        ]);
        $transfer = TransferRequest::factory()->create([
            'placement_request_id' => $ownRequest->id,
            'placement_request_response_id' => $ownResponse->id,
            'from_user_id' => $rescue->id,
            'to_user_id' => $applicant->id,
        ]);

        Sanctum::actingAs($rescue);
        $shown = $this->getJson("/api/helper-profiles/{$profile->id}");
        $shown->assertOk()->assertJsonPath('data.user.email', self::EMAIL);
        $this->assertSame([$ownResponse->id], $shown->json('data.placement_responses.*.id'));
        $this->assertNoAccountData($shown, allowed: [self::EMAIL]);

        $responder = $this->getJson("/api/transfer-requests/{$transfer->id}/responder-profile");
        $responder->assertOk()->assertJsonPath('data.user.email', self::EMAIL);
        $this->assertNoAccountData($responder, allowed: [self::EMAIL]);

        Sanctum::actingAs($applicant);
        $this->assertEqualsCanonicalizing(
            [$ownResponse->id, $otherResponse->id],
            $this->getJson("/api/helper-profiles/{$profile->id}")->assertOk()->json('data.placement_responses.*.id'),
        );
    }

    /**
     * An open request with one application, whose applicant has private account
     * data, contact details and a message.
     *
     * @return array{pet: Pet, request: PlacementRequest, applicant: User, profile: HelperProfile, response: PlacementRequestResponse}
     */
    private function application(User $owner, ?User $creator = null): array
    {
        $pet = $this->createPetWithOwner($owner, ['address' => self::STREET]);
        $request = PlacementRequest::factory()->create([
            'pet_id' => $pet->id,
            'user_id' => ($creator ?? $owner)->id,
            'request_type' => PlacementRequestType::PERMANENT,
            'status' => PlacementRequestStatus::OPEN,
        ]);
        $applicant = $this->personWithPrivateAccountData();
        $profile = HelperProfile::factory()->create(['user_id' => $applicant->id, 'phone_number' => self::PHONE]);
        $response = PlacementRequestResponse::factory()->create([
            'placement_request_id' => $request->id,
            'helper_profile_id' => $profile->id,
            'status' => PlacementResponseStatus::RESPONDED,
            'message' => self::MESSAGE,
        ]);

        return compact('pet', 'request', 'applicant', 'profile', 'response');
    }

    private function volunteer(Pet $pet, bool $active = true): User
    {
        $volunteer = User::factory()->create();
        $group = Group::factory()->create();
        GroupPet::factory()->active()->create(['group_id' => $group->id, 'pet_id' => $pet->id]);
        if ($active) {
            GroupMembership::factory()->member()->active()->create(['group_id' => $group->id, 'user_id' => $volunteer->id]);
        }

        return $volunteer;
    }

    private function assertNoApplicationData(TestResponse $response): void
    {
        $this->assertNoAccountData($response);
        $body = (string) $response->getContent();
        $this->assertStringNotContainsString(self::PHONE, $body);
        $this->assertStringNotContainsString(self::MESSAGE, $body);
    }

    #[Test]
    public function a_rescue_gets_an_applicants_contacts_without_their_account_record(): void
    {
        $owner = User::factory()->create();
        ['pet' => $pet, 'request' => $request] = $this->application($owner);
        Sanctum::actingAs($owner);

        foreach (["/api/pets/{$pet->id}", "/api/pets/{$pet->id}/view"] as $url) {
            $shown = $this->getJson($url)->assertOk();
            $helper = $shown->json('data.placement_requests.0.responses.0.helper_profile');
            $this->assertSame(['id', 'name', 'email'], array_keys($helper['user']));
            $this->assertSame(self::PHONE, $helper['phone_number']);
            $this->assertNoAccountData($shown, allowed: [self::EMAIL]);
        }

        $listed = $this->getJson("/api/placement-requests/{$request->id}/responses")->assertOk();
        $this->assertSame(['id', 'name', 'email'], array_keys($listed->json('data.0.helper_profile.user')));
        $this->assertSame(self::MESSAGE, $listed->json('data.0.message'));
        $this->assertNoAccountData($listed, allowed: [self::EMAIL]);
    }

    #[Test]
    public function applying_does_not_reveal_the_pets_address(): void
    {
        $owner = User::factory()->create();
        ['applicant' => $applicant, 'profile' => $profile, 'pet' => $pet] = $this->application($owner);

        Sanctum::actingAs($applicant);
        $own = $this->getJson("/api/helper-profiles/{$profile->id}")->assertOk();
        $this->assertSame($pet->id, $own->json('data.placement_responses.0.placement_request.pet.id'));
        $this->assertStringNotContainsString(self::STREET, (string) $own->getContent());

        Sanctum::actingAs($owner);
        $this->getJson("/api/helper-profiles/{$profile->id}")->assertOk()
            ->assertJsonPath('data.placement_responses.0.placement_request.pet.address', self::STREET);
    }

    #[Test]
    public function another_applicant_sees_the_accepted_response_without_its_message(): void
    {
        ['request' => $request, 'response' => $accepted, 'applicant' => $applicant] = $this->application(User::factory()->create());
        $accepted->update(['status' => PlacementResponseStatus::ACCEPTED]);
        $rival = User::factory()->create();
        $ownResponse = PlacementRequestResponse::factory()->create([
            'placement_request_id' => $request->id,
            'helper_profile_id' => HelperProfile::factory()->create(['user_id' => $rival->id])->id,
            'message' => 'My own words',
        ]);

        Sanctum::actingAs($rival);
        $shown = $this->getJson("/api/placement-requests/{$request->id}")->assertOk();
        $responses = collect($shown->json('data.responses'))->keyBy('id');
        $this->assertSame('accepted', $responses[$accepted->id]['status']);
        $this->assertNull($responses[$accepted->id]['message']);
        $this->assertSame('My own words', $responses[$ownResponse->id]['message']);

        Sanctum::actingAs($applicant);
        $this->getJson("/api/placement-requests/{$request->id}")->assertOk()
            ->assertJsonPath('data.responses.0.message', self::MESSAGE);
    }

    #[Test]
    public function editors_and_former_volunteers_cannot_read_applications(): void
    {
        $formerVolunteer = User::factory()->create();
        ['pet' => $pet, 'profile' => $profile] = $this->application(User::factory()->create(), creator: $formerVolunteer);
        $group = Group::factory()->create();
        GroupPet::factory()->active()->create(['group_id' => $group->id, 'pet_id' => $pet->id]);
        $membership = GroupMembership::factory()->member()->active()->create([
            'group_id' => $group->id,
            'user_id' => $formerVolunteer->id,
        ]);
        $editor = User::factory()->create();
        $this->share($pet, $editor, PetRelationshipType::EDITOR);

        Sanctum::actingAs($formerVolunteer);
        $this->getJson("/api/pets/{$pet->id}")->assertOk()
            ->assertJsonPath('data.placement_requests.0.responses.0.message', self::MESSAGE);
        $this->assertSame([$profile->id], $this->getJson('/api/helper-profiles')->assertOk()->json('data.*.id'));

        $membership->delete();

        foreach ([$formerVolunteer, $editor] as $viewer) {
            Sanctum::actingAs($viewer);
            foreach (["/api/pets/{$pet->id}", "/api/pets/{$pet->id}/view", '/api/helper-profiles'] as $url) {
                $this->assertNoApplicationData($this->getJson($url)->assertOk());
            }
            $this->getJson("/api/helper-profiles/{$profile->id}")->assertForbidden();
        }
    }

    #[Test]
    public function a_group_volunteer_sees_applications_for_the_groups_pets_only(): void
    {
        ['pet' => $pet, 'profile' => $profile, 'response' => $response] = $this->application(User::factory()->create());
        PlacementRequestResponse::factory()->create([
            'placement_request_id' => PlacementRequest::factory()->create()->id,
            'helper_profile_id' => $profile->id,
            'message' => 'Private words for another rescue',
        ]);

        Sanctum::actingAs($this->volunteer($pet));
        $shown = $this->getJson("/api/helper-profiles/{$profile->id}")->assertOk();
        $this->assertSame([$response->id], $shown->json('data.placement_responses.*.id'));
        $this->assertSame([$profile->id], $this->getJson('/api/helper-profiles')->assertOk()->json('data.*.id'));

        Sanctum::actingAs($this->volunteer($pet, active: false));
        $this->getJson("/api/helper-profiles/{$profile->id}")->assertForbidden();
    }

    #[Test]
    public function new_owners_do_not_inherit_applications_to_the_rescue(): void
    {
        $rescue = User::factory()->create();
        ['pet' => $pet, 'request' => $request, 'profile' => $profile] = $this->application($rescue);
        $adopter = User::factory()->create();
        $accepted = PlacementRequestResponse::factory()->create([
            'placement_request_id' => $request->id,
            'helper_profile_id' => HelperProfile::factory()->create(['user_id' => $adopter->id])->id,
            'status' => PlacementResponseStatus::ACCEPTED,
        ]);
        TransferRequest::factory()->create([
            'placement_request_id' => $request->id,
            'placement_request_response_id' => $accepted->id,
            'from_user_id' => $rescue->id,
            'to_user_id' => $adopter->id,
            'status' => TransferRequestStatus::CONFIRMED,
        ]);
        $request->update(['status' => PlacementRequestStatus::FINALIZED]);
        PetRelationship::query()->where('pet_id', $pet->id)->update(['end_at' => now()]);
        $this->share($pet, $adopter, PetRelationshipType::OWNER);
        $laterCoOwner = User::factory()->create();
        $this->share($pet, $laterCoOwner, PetRelationshipType::OWNER);

        foreach ([$adopter, $laterCoOwner] as $newOwner) {
            Sanctum::actingAs($newOwner);
            foreach (["/api/pets/{$pet->id}", "/api/pets/{$pet->id}/view", "/api/placement-requests/{$request->id}", '/api/helper-profiles'] as $url) {
                $this->assertNoApplicationData($this->getJson($url)->assertOk());
            }
            $this->getJson("/api/placement-requests/{$request->id}/responses")->assertForbidden();
            $this->getJson("/api/helper-profiles/{$profile->id}")->assertForbidden();
        }
    }

    /** Adopts the pet through its own permanent listing, using the real handover. */
    private function adopt(Pet $pet, User $rescue, ?PlacementRequest $listing = null): User
    {
        $adopter = User::factory()->create();
        $listing ??= PlacementRequest::factory()->create([
            'pet_id' => $pet->id,
            'user_id' => $rescue->id,
            'request_type' => PlacementRequestType::PERMANENT,
        ]);
        $listing->update(['status' => PlacementRequestStatus::PENDING_TRANSFER]);
        $accepted = PlacementRequestResponse::factory()->create([
            'placement_request_id' => $listing->id,
            'helper_profile_id' => HelperProfile::factory()->create(['user_id' => $adopter->id])->id,
            'status' => PlacementResponseStatus::ACCEPTED,
        ]);
        $transfer = TransferRequest::factory()->create([
            'placement_request_id' => $listing->id,
            'placement_request_response_id' => $accepted->id,
            'from_user_id' => $rescue->id,
            'to_user_id' => $adopter->id,
        ]);
        $this->assertTrue(app(TransferRequestLifecycleService::class)->confirm($transfer, $adopter));

        return $adopter;
    }

    #[Test]
    public function new_owners_do_not_inherit_applications_from_the_rescues_earlier_listings(): void
    {
        $rescue = User::factory()->create();
        ['pet' => $pet, 'request' => $earlier, 'profile' => $profile, 'response' => $response] = $this->application($rescue);
        $earlier->update(['request_type' => PlacementRequestType::FOSTER_FREE, 'status' => PlacementRequestStatus::CANCELLED]);
        $earlier->forceFill(['created_at' => now()->subMonth()])->save();
        $response->update(['status' => PlacementResponseStatus::REJECTED]);

        Sanctum::actingAs($rescue);
        $this->getJson("/api/helper-profiles/{$profile->id}")->assertOk();

        $adopter = $this->adopt($pet, $rescue);

        Sanctum::actingAs($adopter);
        foreach (["/api/pets/{$pet->id}", "/api/pets/{$pet->id}/view", '/api/helper-profiles'] as $url) {
            $this->assertNoApplicationData($this->getJson($url)->assertOk());
        }
        $this->getJson("/api/placement-requests/{$earlier->id}/responses")->assertForbidden();
        $this->getJson("/api/helper-profiles/{$profile->id}")->assertForbidden();

        // Applications the new owner receives are theirs to read, also once closed.
        $later = PlacementRequest::factory()->create([
            'pet_id' => $pet->id,
            'user_id' => $adopter->id,
            'request_type' => PlacementRequestType::PET_SITTING,
            'status' => PlacementRequestStatus::FINALIZED,
        ]);
        $later->forceFill(['created_at' => now()->addDay()])->save();
        PlacementRequestResponse::factory()->create([
            'placement_request_id' => $later->id,
            'helper_profile_id' => $profile->id,
            'message' => 'Written to the new owner',
        ]);
        $this->getJson("/api/placement-requests/{$later->id}/responses")->assertOk()
            ->assertJsonPath('data.0.message', 'Written to the new owner');
        $this->assertSame(
            [$later->id],
            $this->getJson("/api/helper-profiles/{$profile->id}")->assertOk()->json('data.placement_responses.*.placement_request_id'),
        );
    }

    #[Test]
    public function an_open_listing_closes_with_the_adoption_and_keeps_its_applications_private(): void
    {
        $rescue = User::factory()->create();
        ['pet' => $pet, 'request' => $open] = $this->application($rescue);
        $open->update(['request_type' => PlacementRequestType::FOSTER_FREE]);
        $open->forceFill(['created_at' => now()->subMonth()])->save();

        Sanctum::actingAs($this->adopt($pet, $rescue));
        $this->assertSame(PlacementRequestStatus::CANCELLED, $open->refresh()->status);
        $this->assertNoApplicationData($this->getJson("/api/pets/{$pet->id}")->assertOk());

        // Adoptions from before listings closed automatically left some open.
        $open->update(['status' => PlacementRequestStatus::OPEN]);
        $this->postJson("/api/placement-requests/{$open->id}/reject")->assertOk();

        $this->assertNoApplicationData($this->getJson("/api/pets/{$pet->id}")->assertOk());
    }

    #[Test]
    public function an_adopter_cannot_open_an_earlier_applicants_responder_profile(): void
    {
        $rescue = User::factory()->create();
        ['pet' => $pet, 'request' => $request, 'applicant' => $applicant, 'response' => $response] = $this->application($rescue);
        $response->update(['status' => PlacementResponseStatus::REJECTED]);
        $earlier = TransferRequest::factory()->create([
            'placement_request_id' => $request->id,
            'placement_request_response_id' => $response->id,
            'from_user_id' => $rescue->id,
            'to_user_id' => $applicant->id,
            'status' => TransferRequestStatus::REJECTED,
        ]);

        Sanctum::actingAs($rescue);
        $this->getJson("/api/transfer-requests/{$earlier->id}/responder-profile")->assertOk()
            ->assertJsonPath('data.phone_number', self::PHONE);

        $adopter = $this->adopt($pet, $rescue, $request);
        $ownProfile = $adopter->helperProfiles()->sole();

        Sanctum::actingAs($adopter);
        $this->getJson("/api/transfer-requests/{$earlier->id}/responder-profile")->assertForbidden();
        $this->assertNotContains(
            $earlier->id,
            $this->getJson("/api/helper-profiles/{$ownProfile->id}")->assertOk()
                ->json('data.placement_responses.*.placement_request.transfer_requests.*.id'),
        );
    }

    #[Test]
    public function helper_profiles_return_only_the_promised_account_fields(): void
    {
        $owner = User::factory()->create();
        ['request' => $request, 'applicant' => $applicant, 'profile' => $profile, 'response' => $response] = $this->application($owner);
        $transfer = TransferRequest::factory()->create([
            'placement_request_id' => $request->id,
            'placement_request_response_id' => $response->id,
            'from_user_id' => $owner->id,
            'to_user_id' => $applicant->id,
        ]);
        $profile->update(['status' => HelperProfileStatus::PUBLIC, 'approval_status' => HelperProfileApprovalStatus::APPROVED]);
        $identity = ['id' => $applicant->id, 'name' => 'Private Person'];
        $withEmail = [...$identity, 'email' => self::EMAIL];

        Sanctum::actingAs($owner);
        $this->getJson("/api/helper-profiles/{$profile->id}")->assertOk()
            ->assertJsonPath('data.user', $withEmail)
            ->assertJsonPath('data.placement_responses.0.placement_request.user', ['id' => $owner->id, 'name' => $owner->name]);
        $this->getJson("/api/transfer-requests/{$transfer->id}/responder-profile")->assertOk()->assertJsonPath('data.user', $withEmail);
        $this->getJson('/api/helper-profiles')->assertOk()->assertJsonPath('data.0.user', $identity);
        $this->getJson('/api/helpers')->assertOk()->assertJsonPath('data.0.user', $identity);
        $this->getJson("/api/helpers/{$profile->id}")->assertOk()->assertJsonPath('data.user', $identity);
    }

    #[Test]
    public function an_admin_role_does_not_open_a_responder_profile_in_the_main_app(): void
    {
        $owner = User::factory()->create();
        ['request' => $request, 'applicant' => $applicant, 'response' => $response] = $this->application($owner);
        $transfer = TransferRequest::factory()->create([
            'placement_request_id' => $request->id,
            'placement_request_response_id' => $response->id,
            'from_user_id' => $owner->id,
            'to_user_id' => $applicant->id,
        ]);
        $url = "/api/transfer-requests/{$transfer->id}/responder-profile";

        foreach (['admin', 'super_admin'] as $role) {
            Role::findOrCreate($role);
            $staff = User::factory()->create();
            $staff->assignRole($role);
            Sanctum::actingAs($staff);
            $this->getJson($url)->assertForbidden();
        }

        // The role takes nothing away from someone who handles the listing.
        $owner->assignRole('super_admin');
        Sanctum::actingAs($owner);
        $this->getJson($url)->assertOk();
    }
}
