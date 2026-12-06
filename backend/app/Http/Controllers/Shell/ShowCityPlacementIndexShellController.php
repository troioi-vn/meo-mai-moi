<?php

declare(strict_types=1);

namespace App\Http\Controllers\Shell;

use App\Http\Controllers\Concerns\ServesSpaShell;
use App\Http\Controllers\Controller;
use App\Models\PlacementRequest;
use App\Services\Seo\CityListingService;
use App\Services\Seo\ShellDirectoryService;
use App\Services\Seo\ShellMetaService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Serves the SPA shell for /requests/in/{country}/{city}: the open listings in
 * one city, which is the page a search for a pet near you should land on.
 */
class ShowCityPlacementIndexShellController extends Controller
{
    use ServesSpaShell;

    public function __construct(
        private readonly ShellMetaService $meta,
        private readonly ShellDirectoryService $directory,
        private readonly CityListingService $cities,
    ) {}

    public function __invoke(Request $request, string $country, string $city): RedirectResponse|Response
    {
        if ($handoff = $this->frontendHandoff($request)) {
            return $handoff;
        }

        $listings = $this->cities->find($country, $city);

        if ($listings === null) {
            return $this->unavailableShell();
        }

        $links = $this->directory->openListings($listings->city->id)
            ->filter(fn (PlacementRequest $listing): bool => $listing->pet !== null)
            ->map(fn (PlacementRequest $listing): array => [
                'href' => $this->shellLink($request, 'placement-request.shell', ['placementRequest' => $listing->id]),
                'label' => $this->meta->placementTitle($listing->pet, $listing->request_type),
            ])
            ->push([
                'href' => $this->shellLink($request, 'placements.shell'),
                'label' => __('messages.seo.placements.title'),
            ])
            ->values()
            ->all();

        $response = response($this->shell($this->meta->forCityListings($listings, $request->url()) + [
            'shellLinks' => $links,
        ]));

        // Too few listings to be more than a thinner copy of them. The page
        // still works for anyone holding the link.
        return $listings->indexable()
            ? $response
            : $response->header('X-Robots-Tag', 'noindex');
    }
}
