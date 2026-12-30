<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Enums\PlacementResponseStatus;
use App\Enums\TransferRequestStatus;
use App\Models\HelperProfile;
use App\Models\Notification;
use App\Models\Pet;
use App\Models\PetType;
use App\Models\PlacementRequest;
use App\Models\PlacementRequestResponse;
use App\Models\TransferRequest;
use App\Models\User;
use App\Services\PetRelationshipService;
use Database\Seeders\PetTypeSeeder;
use Illuminate\Database\Events\TransactionBeginning;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class AdoptionClosesOpenListingsTest extends TestCase
{
    use RefreshDatabase;

    private User $rescue;

    private User $adopter;

    private Pet $pet;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PetTypeSeeder::class);

        $this->rescue = User::factory()->create();
        $this->adopter = User::factory()->create();
        $this->pet = $this->createPetWithOwner($this->rescue, [
            'pet_type_id' => PetType::query()->where('slug', 'cat')->value('id'),
        ]);
    }

    private function listing(PlacementRequestType $type, PlacementRequestStatus $status, ?Pet $pet = null): PlacementRequest
    {
        return PlacementRequest::factory()->create([
            'pet_id' => ($pet ?? $this->pet)->id,
            'user_id' => $this->rescue->id,
            'request_type' => $type,
            'status' => $status,
        ]);
    }

    private function offer(PlacementRequest $listing, User $helper, PlacementResponseStatus $status = PlacementResponseStatus::RESPONDED): PlacementRequestResponse
    {
        return PlacementRequestResponse::factory()->create([
            'placement_request_id' => $listing->id,
            'helper_profile_id' => HelperProfile::factory()->create(['user_id' => $helper->id])->id,
            'status' => $status,
        ]);
    }

    private function confirmHandover(PlacementRequestType $type): void
    {
        $listing = $this->listing($type, PlacementRequestStatus::PENDING_TRANSFER);
        $transfer = TransferRequest::factory()->create([
            'placement_request_id' => $listing->id,
            'placement_request_response_id' => $this->offer($listing, $this->adopter, PlacementResponseStatus::ACCEPTED)->id,
            'from_user_id' => $this->rescue->id,
            'to_user_id' => $this->adopter->id,
        ]);

        Sanctum::actingAs($this->adopter);
        $this->postJson("/api/transfer-requests/{$transfer->id}/confirm")->assertOk();
    }

    private function declineNoticesFor(User $user): int
    {
        return Notification::query()
            ->where('user_id', $user->id)
            ->where('type', NotificationType::HELPER_RESPONSE_REJECTED->value)
            ->where('data->channel', 'in_app')
            ->count();
    }

    #[Test]
    public function an_adoption_closes_the_pets_open_listings_and_tells_the_applicants(): void
    {
        $open = $this->listing(PlacementRequestType::FOSTER_FREE, PlacementRequestStatus::OPEN);
        $applicant = User::factory()->create();
        $offer = $this->offer($open, $applicant);
        $adoptersOffer = $this->offer($open, $this->adopter);

        $this->confirmHandover(PlacementRequestType::PERMANENT);

        $this->assertSame(PlacementRequestStatus::CANCELLED, $open->refresh()->status);
        $this->assertSame(PlacementResponseStatus::REJECTED, $offer->refresh()->status);
        $this->assertNotNull($offer->rejected_at);
        $this->assertSame(PlacementResponseStatus::REJECTED, $adoptersOffer->refresh()->status);
        $this->assertSame(1, $this->declineNoticesFor($applicant));
        $this->assertSame(0, $this->declineNoticesFor($this->adopter));
    }

    #[Test]
    public function an_adoption_leaves_placements_under_way_and_other_pets_alone(): void
    {
        $active = $this->listing(PlacementRequestType::FOSTER_FREE, PlacementRequestStatus::ACTIVE);
        $pending = $this->listing(PlacementRequestType::FOSTER_PAID, PlacementRequestStatus::PENDING_TRANSFER);
        $otherPet = $this->listing(
            PlacementRequestType::FOSTER_FREE,
            PlacementRequestStatus::OPEN,
            $this->createPetWithOwner($this->rescue),
        );

        $this->confirmHandover(PlacementRequestType::PERMANENT);

        $this->assertSame(PlacementRequestStatus::ACTIVE, $active->refresh()->status);
        $this->assertSame(PlacementRequestStatus::PENDING_TRANSFER, $pending->refresh()->status);
        $this->assertSame(PlacementRequestStatus::OPEN, $otherPet->refresh()->status);
    }

    #[Test]
    public function a_foster_handover_keeps_the_adoption_listing_open(): void
    {
        $adoption = $this->listing(PlacementRequestType::PERMANENT, PlacementRequestStatus::OPEN);
        $offer = $this->offer($adoption, User::factory()->create());

        $this->confirmHandover(PlacementRequestType::FOSTER_FREE);

        $this->assertSame(PlacementRequestStatus::OPEN, $adoption->refresh()->status);
        $this->assertSame(PlacementResponseStatus::RESPONDED, $offer->refresh()->status);
    }

    /** Runs after the request's first checks, as a competing request would. */
    private function betweenCheckAndWrite(callable $change): void
    {
        $done = false;
        Event::listen(TransactionBeginning::class, function () use (&$done, $change): void {
            if (! $done) {
                $done = true;
                $change();
            }
        });
    }

    #[Test]
    public function a_former_rescue_cannot_publish_or_reopen_a_listing_behind_an_adoption(): void
    {
        $closed = $this->listing(PlacementRequestType::PET_SITTING, PlacementRequestStatus::CANCELLED);
        $handOver = fn () => app(PetRelationshipService::class)->transferAllOwnership($this->pet, $this->adopter, $this->adopter);
        $takeBack = fn () => app(PetRelationshipService::class)->transferAllOwnership($this->pet, $this->rescue, $this->rescue);
        Sanctum::actingAs($this->rescue);

        $this->betweenCheckAndWrite($handOver);
        $this->postJson('/api/placement-requests', [
            'pet_id' => $this->pet->id,
            'request_type' => PlacementRequestType::FOSTER_FREE->value,
            'start_date' => now()->addDay()->toDateString(),
        ])->assertForbidden();

        $takeBack();
        $this->betweenCheckAndWrite($handOver);
        $this->postJson("/api/placement-requests/{$closed->id}/confirm")->assertForbidden();

        $this->assertSame(0, PlacementRequest::query()->where('status', PlacementRequestStatus::OPEN)->count());
    }

    #[Test]
    public function an_offer_cannot_land_on_a_listing_that_just_closed(): void
    {
        $listing = $this->listing(PlacementRequestType::FOSTER_FREE, PlacementRequestStatus::OPEN);
        $applicant = User::factory()->create();
        Sanctum::actingAs($applicant);

        $this->betweenCheckAndWrite(fn () => $listing->markAsCancelled());
        $this->postJson("/api/placement-requests/{$listing->id}/responses", ['message' => 'Me please'])->assertForbidden();

        $this->assertSame(0, $listing->responses()->count());
        $this->assertSame(0, $applicant->helperProfiles()->count());
    }

    /** @return array{PlacementRequest, PlacementRequestResponse, TransferRequest, User} */
    private function pendingFoster(): array
    {
        $fosterer = User::factory()->create();
        $listing = $this->listing(PlacementRequestType::FOSTER_FREE, PlacementRequestStatus::PENDING_TRANSFER);
        $accepted = $this->offer($listing, $fosterer, PlacementResponseStatus::ACCEPTED);
        $transfer = TransferRequest::factory()->create([
            'placement_request_id' => $listing->id,
            'placement_request_response_id' => $accepted->id,
            'from_user_id' => $this->rescue->id,
            'to_user_id' => $fosterer->id,
        ]);

        return [$listing, $accepted, $transfer, $fosterer];
    }

    private function fallThrough(string $path, PlacementRequestResponse $accepted, TransferRequest $transfer, User $fosterer, User $owner): TestResponse
    {
        Sanctum::actingAs($path === 'helper withdraws' || $path === 'helper cancels transfer' ? $fosterer : $owner);

        return match ($path) {
            'helper withdraws' => $this->postJson("/api/placement-responses/{$accepted->id}/cancel"),
            'owner rejects' => $this->postJson("/api/placement-responses/{$accepted->id}/reject"),
            'helper cancels transfer' => $this->deleteJson("/api/transfer-requests/{$transfer->id}"),
            'owner rejects transfer' => $this->postJson("/api/transfer-requests/{$transfer->id}/reject"),
        };
    }

    /** @return list<array{string}> */
    public static function fallThroughPaths(): array
    {
        return [['helper withdraws'], ['owner rejects'], ['helper cancels transfer'], ['owner rejects transfer']];
    }

    #[Test]
    #[DataProvider('fallThroughPaths')]
    public function a_foster_that_falls_through_after_the_adoption_does_not_reopen_its_listing(string $path): void
    {
        [$listing, $accepted, $transfer, $fosterer] = $this->pendingFoster();
        $waiting = User::factory()->create();
        $offer = $this->offer($listing, $waiting);
        $this->offer($listing, $this->adopter);
        $this->confirmHandover(PlacementRequestType::PERMANENT);

        $this->fallThrough($path, $accepted, $transfer, $fosterer, $this->adopter)->assertOk();

        $this->assertSame(PlacementRequestStatus::CANCELLED, $listing->refresh()->status);
        $this->assertSame(PlacementResponseStatus::REJECTED, $offer->refresh()->status);
        $this->assertSame(1, $this->declineNoticesFor($waiting));
        $this->assertSame(0, $this->declineNoticesFor($this->adopter));
    }

    #[Test]
    #[DataProvider('fallThroughPaths')]
    public function a_foster_that_falls_through_without_an_adoption_reopens_its_listing(string $path): void
    {
        [$listing, $accepted, $transfer, $fosterer] = $this->pendingFoster();
        $offer = $this->offer($listing, User::factory()->create());

        $this->fallThrough($path, $accepted, $transfer, $fosterer, $this->rescue)->assertOk();

        $this->assertSame(PlacementRequestStatus::OPEN, $listing->refresh()->status);
        $this->assertSame(PlacementResponseStatus::RESPONDED, $offer->refresh()->status);
    }

    #[Test]
    public function a_late_reopen_cannot_overwrite_a_placement_under_way(): void
    {
        $listing = $this->listing(PlacementRequestType::FOSTER_FREE, PlacementRequestStatus::CANCELLED);
        Sanctum::actingAs($this->rescue);

        $this->betweenCheckAndWrite(fn () => PlacementRequest::query()->whereKey($listing->id)
            ->update(['status' => PlacementRequestStatus::PENDING_TRANSFER]));
        $this->postJson("/api/placement-requests/{$listing->id}/confirm")->assertStatus(409);

        $this->assertSame(PlacementRequestStatus::PENDING_TRANSFER, $listing->refresh()->status);
    }

    #[Test]
    #[DataProvider('ownerPaths')]
    public function a_former_rescue_cannot_end_a_pending_foster_behind_an_adoption(string $path): void
    {
        [$listing, $accepted, $transfer, $fosterer] = $this->pendingFoster();
        $this->betweenCheckAndWrite(fn () => app(PetRelationshipService::class)
            ->transferAllOwnership($this->pet, $this->adopter, $this->adopter));

        $this->fallThrough($path, $accepted, $transfer, $fosterer, $this->rescue)->assertForbidden();

        $this->assertSame(PlacementRequestStatus::PENDING_TRANSFER, $listing->refresh()->status);
        $this->assertSame(TransferRequestStatus::PENDING, $transfer->refresh()->status);
    }

    /** @return list<array{string}> */
    public static function ownerPaths(): array
    {
        return [['owner rejects'], ['owner rejects transfer']];
    }

    #[Test]
    #[DataProvider('responsePaths')]
    public function foster_care_under_way_ends_only_with_a_return(string $path): void
    {
        [$listing, $accepted, $transfer, $fosterer] = $this->pendingFoster();
        Sanctum::actingAs($fosterer);
        $this->postJson("/api/transfer-requests/{$transfer->id}/confirm")->assertOk();

        $this->fallThrough($path, $accepted, $transfer, $fosterer, $this->rescue)->assertForbidden();

        $this->assertSame(PlacementRequestStatus::ACTIVE, $listing->refresh()->status);
        $this->assertSame(PlacementResponseStatus::ACCEPTED, $accepted->refresh()->status);
    }

    /** @return list<array{string}> */
    public static function responsePaths(): array
    {
        return [['helper withdraws'], ['owner rejects']];
    }

    #[Test]
    public function one_withdrawal_does_not_close_a_listing_left_open_by_an_earlier_adoption(): void
    {
        $listing = $this->listing(PlacementRequestType::FOSTER_FREE, PlacementRequestStatus::OPEN);
        $this->confirmHandover(PlacementRequestType::PERMANENT);
        $listing->refresh()->update(['status' => PlacementRequestStatus::OPEN]);
        $leaving = User::factory()->create();
        $offer = $this->offer($listing, $leaving);
        $other = $this->offer($listing, User::factory()->create());

        Sanctum::actingAs($leaving);
        $this->postJson("/api/placement-responses/{$offer->id}/cancel")->assertOk();

        $this->assertSame(PlacementRequestStatus::OPEN, $listing->refresh()->status);
        $this->assertSame(PlacementResponseStatus::RESPONDED, $other->refresh()->status);
    }
}
