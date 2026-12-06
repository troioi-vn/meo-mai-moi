<?php

declare(strict_types=1);

namespace App\Http\Controllers\Shell;

use App\Http\Controllers\Concerns\ServesSpaShell;
use App\Http\Controllers\Controller;
use App\Models\PlacementRequest;
use App\Services\Seo\CityListings;
use App\Services\Seo\CityListingService;
use App\Services\Seo\ShellDirectoryService;
use App\Services\Seo\ShellMetaService;
use Illuminate\Contracts\View\View;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ShowPlacementIndexShellController extends Controller
{
    use ServesSpaShell;

    public function __construct(
        private readonly ShellMetaService $meta,
        private readonly ShellDirectoryService $directory,
        private readonly CityListingService $cities,
    ) {}

    public function __invoke(Request $request): View|RedirectResponse
    {
        if ($handoff = $this->frontendHandoff($request)) {
            return $handoff;
        }

        // City pages first: they are the entry points search engines should
        // weigh, and they keep their value as single listings close.
        $cityLinks = $this->cities->indexable()
            ->map(fn (CityListings $listings): array => [
                'href' => $this->cityLink($request, $listings),
                'label' => $this->meta->cityListingsTitle($listings),
            ]);

        $listingLinks = $this->directory->openListings()
            // openListings() drops listings whose pet is gone.
            ->filter(fn (PlacementRequest $listing): bool => $listing->pet !== null)
            ->map(fn (PlacementRequest $listing): array => [
                'href' => $this->shellLink($request, 'placement-request.shell', ['placementRequest' => $listing->id]),
                'label' => $this->meta->placementTitle($listing->pet, $listing->request_type),
            ]);

        return $this->shell($this->meta->forPlacementIndex($request->url()) + [
            'shellLinks' => $cityLinks->concat($listingLinks)->take(ShellDirectoryService::LIMIT)->values()->all(),
        ]);
    }
}
