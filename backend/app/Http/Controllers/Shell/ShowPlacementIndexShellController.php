<?php

declare(strict_types=1);

namespace App\Http\Controllers\Shell;

use App\Http\Controllers\Concerns\ServesSpaShell;
use App\Http\Controllers\Controller;
use App\Models\PlacementRequest;
use App\Services\Seo\ShellMetaService;
use Illuminate\Contracts\View\View;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ShowPlacementIndexShellController extends Controller
{
    use ServesSpaShell;

    public function __construct(private readonly ShellMetaService $meta) {}

    public function __invoke(Request $request): View|RedirectResponse
    {
        if ($handoff = $this->frontendHandoff($request)) {
            return $handoff;
        }

        $listings = PlacementRequest::query()
            ->publiclyListed()
            ->with('pet:id,name')
            ->latest('updated_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get(['id', 'pet_id', 'request_type']);

        $links = [];
        foreach ($listings as $listing) {
            if ($listing->pet !== null) {
                $links[] = [
                    'href' => $this->shellLink($request, 'placement-request.shell', ['placementRequest' => $listing->id]),
                    'label' => $this->meta->placementTitle($listing->pet->name, $listing->request_type),
                ];
            }
        }

        return $this->shell($this->meta->forPlacementIndex($request->url()) + ['shellLinks' => $links]);
    }
}
