<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Enums\PlacementResponseStatus;
use App\Models\HelperProfile;
use App\Models\Notification;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\PlacementRequestResponse;
use App\Models\TransferRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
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

        $this->rescue = User::factory()->create();
        $this->adopter = User::factory()->create();
        $this->pet = $this->createPetWithOwner($this->rescue);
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
}
