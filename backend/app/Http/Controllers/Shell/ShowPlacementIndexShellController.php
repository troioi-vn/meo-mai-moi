<?php

declare(strict_types=1);

namespace App\Http\Controllers\Shell;

use App\Http\Controllers\Concerns\ServesSpaShell;
use App\Http\Controllers\Controller;
use App\Models\PlacementRequest;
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
    ) {}

    public function __invoke(Request $request): View|RedirectResponse
    {
        if ($handoff = $this->frontendHandoff($request)) {
            return $handoff;
        }

        $links = $this->directory->openListings()
            ->map(fn (PlacementRequest $listing): array => [
                'href' => $this->shellLink($request, 'placement-request.shell', ['placementRequest' => $listing->id]),
                // openListings() drops listings whose pet is gone.
                'label' => $this->meta->placementTitle((string) $listing->pet?->name, $listing->request_type),
            ])->all();

        return $this->shell($this->meta->forPlacementIndex($request->url()) + ['shellLinks' => $links]);
    }
}
