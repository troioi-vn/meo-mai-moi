<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Enums\TransferConfirmationResult;
use App\Models\PlacementRequest;
use App\Models\User;
use App\Services\TransferRequestLifecycleService;
use Database\Seeders\PetTypeSeeder;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AdoptionEventTest extends TestCase
{
    public static function placementTypes(): array
    {
        return [
            'adoption' => [PlacementRequestType::PERMANENT, true],
            'foster' => [PlacementRequestType::FOSTER_FREE, false],
        ];
    }

    #[DataProvider('placementTypes')]
    public function test_only_new_adoption_actions_signal_events(PlacementRequestType $type, bool $adoption): void
    {
        $this->seed(PetTypeSeeder::class);
        $owner = User::factory()->create();
        $helper = User::factory()->create();
        $pet = $this->createPetWithOwner($owner);
        $listing = PlacementRequest::factory()->create([
            'user_id' => $owner->id,
            'pet_id' => $pet->id,
            'request_type' => $type,
        ]);

        $path = "/api/placement-requests/{$listing->id}";
        $this->actingAs($helper);
        $this->postJson("$path/questions", [])->assertUnprocessable()->assertHeaderMissing('X-Adoption-Event');
        $question = $this->postJson("$path/questions", [
            'asker_name' => 'Visitor',
            'question' => 'Is this pet friendly?',
        ])->assertCreated();

        $key = ['Idempotency-Key' => 'offer'];
        $response = $this->postJson("$path/responses", [], $key)->assertCreated();
        $this->postJson("$path/responses", [], $key)->assertCreated()->assertHeaderMissing('X-Adoption-Event');
        $this->postJson("$path/responses")->assertConflict()->assertHeaderMissing('X-Adoption-Event');

        $this->actingAs($owner)->postJson("/api/placement-responses/{$response->json('data.id')}/accept")
            ->assertOk()->assertHeaderMissing('X-Adoption-Event');
        $transfer = $listing->transferRequests()->sole();
        $confirm = "/api/transfer-requests/{$transfer->id}/confirm";
        $this->postJson($confirm)->assertForbidden()->assertHeaderMissing('X-Adoption-Event');

        $key = ['Idempotency-Key' => 'handover'];
        $confirmation = $this->actingAs($helper)->postJson($confirm, [], $key)->assertOk();
        $this->postJson($confirm, [], $key)->assertOk()->assertHeaderMissing('X-Adoption-Event');
        $this->postJson($confirm)->assertOk()->assertHeaderMissing('X-Adoption-Event');

        // A concurrent caller may hold a pending model when it reaches the row lock.
        $this->assertSame(
            TransferConfirmationResult::ALREADY_CONFIRMED,
            app(TransferRequestLifecycleService::class)->confirmWithResult($transfer, $helper),
        );

        if ($adoption) {
            $question->assertHeader('X-Adoption-Event', 'adoption_question_sent');
            $response->assertHeader('X-Adoption-Event', 'adoption_response_sent');
            $confirmation->assertHeader('X-Adoption-Event', 'adoption_confirmed');
            $this->assertSame(PlacementRequestStatus::FINALIZED, $listing->refresh()->status);
            $this->assertPetOwnedBy($pet->refresh(), $helper);
        } else {
            $question->assertHeaderMissing('X-Adoption-Event');
            $response->assertHeaderMissing('X-Adoption-Event');
            $confirmation->assertHeaderMissing('X-Adoption-Event');
            $this->assertSame(PlacementRequestStatus::ACTIVE, $listing->refresh()->status);
        }
    }
}
