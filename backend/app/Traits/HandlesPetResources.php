<?php

declare(strict_types=1);

namespace App\Traits;

use App\Enums\PetStatus;
use App\Models\Pet;
use App\Services\PetCapabilityService;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Validation\ValidationException;

trait HandlesPetResources
{
    /**
     * Ensure a resource belongs to the specified pet.
     */
    protected function ensureResourceBelongsToPet(Model $resource, Pet $pet, string $foreignKey = 'pet_id'): void
    {
        if ($resource->{$foreignKey} !== $pet->id) {
            abort(404, 'Resource not found for this pet.');
        }
    }

    /**
     * Ensure pet has the required capability.
     */
    protected function ensurePetCapability(Pet $pet, string $capability): void
    {
        PetCapabilityService::ensure($pet, $capability);
    }

    /**
     * Validate pet resource ownership and capability in one call.
     * Main-app pet resources require owner/editor access; admin operational
     * access stays on Filament surfaces.
     */
    protected function validatePetResource(
        Request $request,
        Pet $pet,
        string $capability,
        ?Model $resource = null,
        string $foreignKey = 'pet_id',
        bool $allowAdmin = false
    ): ?Authenticatable {
        // $allowAdmin is retained for call-site compatibility but ignored.
        unset($allowAdmin);

        $user = $this->requirePetEditorOrOwner($request, $pet);

        // Check capability
        $this->ensurePetCapability($pet, $capability);

        // Validate resource belongs to pet if provided
        if ($resource) {
            $this->ensureResourceBelongsToPet($resource, $pet, $foreignKey);
        }

        return $user;
    }

    /**
     * Validate read access to a pet's health records. Wider than
     * validatePetResource(): foster carers may read what they may not change.
     */
    protected function validatePetHealthRead(
        Request $request,
        Pet $pet,
        string $capability,
        ?Model $resource = null,
    ): void {
        $user = $this->requireAuth($request);

        if (! $this->petAccess()->canViewHealth($user, $pet)) {
            abort(403, 'Forbidden.');
        }

        $this->ensurePetCapability($pet, $capability);

        if ($resource) {
            $this->ensureResourceBelongsToPet($resource, $pet);
        }
    }

    /**
     * Create paginated response with consistent format.
     *
     * @param  LengthAwarePaginator<int, mixed>  $items
     * @param  array<string, mixed>  $additionalData
     * @return array<string, mixed>
     */
    protected function paginatedResponse(LengthAwarePaginator $items, array $additionalData = []): array
    {
        $response = [
            'data' => $items->items(),
            'links' => [
                'first' => $items->url(1),
                'last' => $items->url($items->lastPage()),
                'prev' => $items->previousPageUrl(),
                'next' => $items->nextPageUrl(),
            ],
            'meta' => [
                'current_page' => $items->currentPage(),
                'from' => $items->firstItem(),
                'last_page' => $items->lastPage(),
                'per_page' => $items->perPage(),
                'to' => $items->lastItem(),
                'total' => $items->total(),
            ],
        ];

        return array_merge($response, $additionalData);
    }

    /**
     * Validate request with consistent error handling.
     *
     * @param  array<string, mixed>  $rules
     * @param  array<string, string>  $messages
     * @return array<string, mixed>
     */
    protected function validateRequest(Request $request, array $rules, array $messages = []): array
    {
        try {
            return $request->validate($rules, $messages);
        } catch (ValidationException $e) {
            // Re-throw with consistent format
            throw $e;
        }
    }

    /**
     * Check if pet is in valid status for operations.
     */
    protected function ensurePetIsActive(Pet $pet): void
    {
        if ($pet->status !== PetStatus::ACTIVE) {
            abort(403, 'Pet is not available for this operation.');
        }
    }

    /**
     * Load common pet relationships.
     *
     * @param  array<int, string>  $relationships
     */
    protected function loadPetRelationships(Pet $pet, array $relationships = ['petType']): Pet
    {
        return $pet->load($relationships);
    }
}
