<?php

declare(strict_types=1);

namespace App\Services\Seo;

use App\Models\HelperProfile;
use App\Models\PlacementRequest;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Which records the /requests and /helpers shells link to before React loads.
 *
 * Same eligibility as the sitemap, newest first with the id breaking ties, so
 * the order is stable between crawls. The cap keeps the page light; the
 * sitemap is what lists everything.
 */
final class ShellDirectoryService
{
    public const LIMIT = 50;

    /**
     * @return Collection<int, PlacementRequest>
     */
    public function openListings(?int $cityId = null): Collection
    {
        return PlacementRequest::query()
            ->publiclyListed()
            ->when($cityId !== null, fn (Builder $query) => $query->whereHas(
                'pet',
                fn (Builder $pet) => $pet->where('city_id', $cityId),
            ))
            // Titles name the species and the city.
            ->with(['pet:id,name,city_id,pet_type_id', 'pet.city', 'pet.petType:id,name,slug'])
            ->latest('updated_at')
            ->orderByDesc('id')
            ->limit(self::LIMIT)
            ->get(['id', 'pet_id', 'request_type'])
            ->filter(fn (PlacementRequest $listing): bool => $listing->pet !== null)
            ->values();
    }

    /**
     * @return Collection<int, HelperProfile>
     */
    public function publicHelpers(): Collection
    {
        return HelperProfile::query()
            ->publiclyVisible()
            ->latest('updated_at')
            ->orderByDesc('id')
            ->limit(self::LIMIT)
            ->get(['id', 'city', 'country']);
    }
}
