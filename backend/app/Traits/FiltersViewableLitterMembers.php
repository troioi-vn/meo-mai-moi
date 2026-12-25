<?php

declare(strict_types=1);

namespace App\Traits;

use App\Models\Litter;
use App\Models\Pet;
use App\Models\User;
use App\Services\PetAccessService;

/**
 * Litter access is an intersection: a caller may see a litter when they can view
 * at least one member, and they only ever see the members they can view. Keeping
 * that reduction in one place stops the two endpoints that serialize a litter
 * from drifting apart.
 */
trait FiltersViewableLitterMembers
{
    protected function filterViewableMembers(Litter $litter, User $user, PetAccessService $petAccess): void
    {
        $litter->creator?->setVisible(User::IDENTITY_FIELDS);

        $viewable = $litter->pets
            ->filter(fn (Pet $pet): bool => $petAccess->canView($user, $pet))
            ->values();

        // A member can be viewable only because it is lost or listed. Its street
        // address stays with the people who can edit it.
        $viewable
            ->reject(fn (Pet $pet): bool => $petAccess->canEdit($user, $pet))
            ->each(fn (Pet $pet): Pet => $pet->makeHidden('address'));

        $litter->setRelation('pets', $viewable);
    }
}
