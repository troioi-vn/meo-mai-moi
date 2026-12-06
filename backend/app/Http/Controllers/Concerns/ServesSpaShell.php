<?php

declare(strict_types=1);

namespace App\Http\Controllers\Concerns;

use App\Services\Seo\CityListings;
use App\Services\Seo\LocaleUrlService;
use Illuminate\Contracts\View\View;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * Shared plumbing for the routes that serve the SPA shell with real head
 * metadata instead of the catch-all's hardcoded title.
 *
 * The handoff is the same one the catch-all in routes/web.php performs: a
 * container that does not serve the web app, or one answering on a host other
 * than the frontend's, sends the visitor on rather than rendering a shell that
 * would load assets it does not have.
 */
trait ServesSpaShell
{
    protected function frontendHandoff(Request $request): ?RedirectResponse
    {
        $frontend = frontend_url();
        $frontendHost = parse_url($frontend, PHP_URL_HOST);

        if (! serves_web_app() || $frontendHost !== $request->getHost()) {
            return redirect()->away(rtrim($frontend, '/').$request->getRequestUri());
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $meta
     */
    protected function shell(array $meta = []): View
    {
        /** @var view-string $view */
        $view = 'welcome';

        return view($view, $meta);
    }

    protected function unavailableShell(bool $canView = false): Response
    {
        return response($this->shell(), $canView ? 200 : 404)
            ->header('X-Robots-Tag', 'noindex')
            ->header('Cache-Control', 'private, no-store');
    }

    /** @param array<string, int|string> $parameters */
    protected function shellLink(Request $request, string $name, array $parameters = []): string
    {
        $locale = app(LocaleUrlService::class)->fromPath($request->path());

        return route($locale === null ? $name : $locale.'.'.$name, $parameters, absolute: false);
    }

    protected function cityLink(Request $request, CityListings $listings): string
    {
        return $this->shellLink($request, 'city-placements.shell', [
            'country' => $listings->countrySegment(),
            'city' => $listings->city->slug,
        ]);
    }
}
