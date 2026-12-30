<?php

declare(strict_types=1);

namespace App\Services\Pet;

use App\Models\HelperProfile;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\User;
use App\Services\PetAccessService;
use App\Services\Placement\PlacementViewerRoleService;

/**
 * Redacts applicant and member PII from pet-detail payloads.
 *
 * Both public pet-detail endpoints are anonymous surfaces
 * (`optional.auth`), so the raw `User` / `HelperProfile` serialization
 * (which carries email, telegram identifiers, google_id, phone numbers,
 * contact details and addresses) must be shaped by viewer before it is
 * returned. Whoever handles the request for the rescue gets each applicant's
 * contact fields and message, with the account cut to `{id, name, email}`.
 * Everyone else, including editors and a creator who has left the group,
 * sees the status and IDs only, plus their own message and profile without
 * the contact fields. Pet members are `{id, name}` for every viewer, and the
 * pet's street address is for its editors only.
 *
 * Lists are never filtered, only shaped, so relationship/response counts
 * and key shapes stay stable for clients.
 */
class PetProfilePrivacyService
{
    public function __construct(
        private readonly PetAccessService $petAccess,
        private readonly PlacementViewerRoleService $viewerRoles,
    ) {}

    /**
     * Redact a `$pet->toArray()` payload in full (relationships plus every
     * placement request, and the address).
     *
     * @param  array<string, mixed>  $petData
     * @return array<string, mixed>
     */
    public function redactPetArray(array $petData, ?User $viewer, Pet $pet): array
    {
        if (array_key_exists('address', $petData)
            && ! ($viewer instanceof User && $this->petAccess->canEdit($viewer, $pet))) {
            $petData['address'] = null;
        }

        if (isset($petData['relationships']) && is_array($petData['relationships'])) {
            foreach ($petData['relationships'] as &$relationship) {
                if (! is_array($relationship) || ! isset($relationship['user']) || ! is_array($relationship['user'])) {
                    continue;
                }
                // Member names stay visible; every other user field is dropped,
                // for co-owners and editors too.
                $relationship['user'] = $this->redactUser($relationship['user'], hideName: false);
            }
            unset($relationship);
        }

        if (isset($petData['placement_requests']) && is_array($petData['placement_requests'])) {
            $requestsById = $pet->placementRequests->keyBy('id');
            foreach ($petData['placement_requests'] as &$requestData) {
                if (! is_array($requestData)) {
                    continue;
                }
                $request = $requestsById->get($requestData['id'] ?? null);
                if (! $request instanceof PlacementRequest) {
                    continue;
                }
                $requestData = $this->redactPlacementRequestArray($requestData, $request, $viewer);
            }
            unset($requestData);
        }

        return $petData;
    }

    /**
     * Redact one placement-request array (from `$placementRequest->toArray()`).
     *
     * @param  array<string, mixed>  $requestData
     * @return array<string, mixed>
     */
    public function redactPlacementRequestArray(array $requestData, PlacementRequest $request, ?User $viewer): array
    {
        $responses = $requestData['responses'] ?? null;
        if (! is_array($responses)) {
            return $requestData;
        }

        // The same role decides who may act on the request.
        $isRescue = $this->viewerRoles->determine($viewer, $request) === 'owner';

        $redacted = [];
        foreach ($responses as $response) {
            if (! is_array($response)) {
                continue;
            }
            if ($isRescue) {
                if (isset($response['helper_profile']['user']) && is_array($response['helper_profile']['user'])) {
                    $response['helper_profile']['user'] = array_intersect_key(
                        $response['helper_profile']['user'],
                        array_flip(User::APPLICANT_FIELDS),
                    );
                }
                $redacted[] = $response;

                continue;
            }
            // The message is addressed to the rescue; applicants keep seeing their own.
            $isOwnResponse = $viewer instanceof User
                && (int) ($response['helper_profile']['user_id'] ?? 0) === (int) $viewer->id;
            if (! $isOwnResponse && array_key_exists('message', $response)) {
                $response['message'] = null;
            }
            if (isset($response['helper_profile']) && is_array($response['helper_profile'])) {
                $response['helper_profile'] = $isOwnResponse
                    ? $this->redactHelperProfile($response['helper_profile'])
                    : $this->redactOtherApplicant($response['helper_profile']);
            }
            $redacted[] = $response;
        }
        $requestData['responses'] = $redacted;

        return $requestData;
    }

    /**
     * @param  array<string, mixed>  $profile
     * @return array<string, mixed>
     */
    private function redactHelperProfile(array $profile): array
    {
        foreach (HelperProfile::PRIVATE_CONTACT_FIELDS as $key) {
            if (array_key_exists($key, $profile)) {
                $profile[$key] = null;
            }
        }

        if (isset($profile['user']) && is_array($profile['user'])) {
            // Keep shape stable for clients while redacting personally identifiable data.
            $profile['user'] = $this->redactUser($profile['user'], hideName: true);
        }

        return $profile;
    }

    /**
     * Keeps the IDs clients compare. Every other field stays as a null key, so
     * a column added later is hidden too.
     *
     * @param  array<string, mixed>  $profile
     * @return array<string, mixed>
     */
    private function redactOtherApplicant(array $profile): array
    {
        $redacted = array_fill_keys(array_keys($profile), null);
        $redacted['id'] = $profile['id'] ?? null;
        $redacted['user_id'] = $profile['user_id'] ?? null;
        $redacted['photos'] = [];
        if (isset($profile['user']) && is_array($profile['user'])) {
            $redacted['user'] = $this->redactUser($profile['user'], hideName: true);
        }

        return $redacted;
    }

    /**
     * @param  array<string, mixed>  $userData
     * @return array{id: mixed, name: mixed}
     */
    private function redactUser(array $userData, bool $hideName): array
    {
        $safe = array_intersect_key($userData, array_flip(User::IDENTITY_FIELDS));

        return [
            'id' => $safe['id'] ?? null,
            'name' => $hideName ? null : ($safe['name'] ?? null),
        ];
    }
}
