<?php

declare(strict_types=1);

namespace App\Http\Controllers\Shell;

use App\Http\Controllers\Concerns\ServesSpaShell;
use App\Http\Controllers\Controller;
use App\Models\HelperProfile;
use App\Services\Seo\ShellMetaService;
use Illuminate\Contracts\View\View;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ShowHelperIndexShellController extends Controller
{
    use ServesSpaShell;

    public function __construct(private readonly ShellMetaService $meta) {}

    public function __invoke(Request $request): View|RedirectResponse
    {
        if ($handoff = $this->frontendHandoff($request)) {
            return $handoff;
        }

        $links = HelperProfile::query()
            ->publiclyVisible()
            ->latest('updated_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get(['id', 'city', 'country'])
            ->map(fn (HelperProfile $profile): array => [
                'href' => $this->shellLink($request, 'helper-profile.shell', ['helperProfile' => $profile->id]),
                'label' => $this->meta->helperProfileTitle($profile),
            ])->all();

        return $this->shell($this->meta->forHelperIndex($request->url()) + ['shellLinks' => $links]);
    }
}
