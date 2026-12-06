<?php

declare(strict_types=1);

namespace App\Services\Seo;

use App\Models\HelperProfile;
use App\Models\PlacementRequest;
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
    public function openListings(): Collection
    {
        return PlacementRequest::query()
            ->publiclyListed()
            ->with('pet:id,name')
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
