<?php

declare(strict_types=1);

namespace App\Services\Seo;

use App\Models\HelperProfile;
use App\Models\PlacementRequest;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Cache;

/**
 * The URL list behind /sitemap.xml.
 *
 * robots.txt used to advertise only the VitePress docs sitemap, so the app's own
 * public pages were discoverable only if something already linked to them.
 *
 * Each public page is listed once per language, every entry declaring the whole
 * set as xhtml:link alternates. That is the form Google documents for hreflang
 * in a sitemap, and it is why the URL cap below bites four times sooner than the
 * page count suggests.
 *
 * Deliberately absent: pet profiles. /pets/{id}/view is reachable without a
 * session, but these are people's own animals, and a machine-readable index of
 * every one of them is a privacy problem rather than a traffic win. Pets reach
 * search engines through the listing their owner chose to open.
 *
 * @phpstan-type SitemapEntry array{loc: string, lastmod: string|null, changefreq: string, priority: string, alternates: array<string, string>}
 * @phpstan-type SitemapPage array{loc: string, lastmod: string|null, changefreq: string, priority: string}
 */
final class SitemapService
{
    /**
     * A sitemap may hold 50,000 URLs. Nothing is near that yet; the cap keeps a
     * future growth spurt from silently producing an invalid file. Truncate whole
     * pages before expansion so the final page keeps every language.
     */
    private const MAX_URLS = 50000;

    private const CACHE_KEY = 'seo.sitemap.entries';

    private const CACHE_TTL_SECONDS = 3600;

    public function __construct(
        private readonly LocaleUrlService $localeUrls,
        private readonly CityListingService $cities,
    ) {}

    /**
     * @return list<SitemapEntry>
     */
    public function entries(string $baseUrl): array
    {
        /** @var list<SitemapEntry> $entries */
        $entries = Cache::remember(
            self::CACHE_KEY.':'.md5($baseUrl),
            self::CACHE_TTL_SECONDS,
            fn (): array => $this->build($baseUrl),
        );

        return $entries;
    }

    /**
     * Test support. Entries are cached for an hour, which otherwise leaks
     * between cases in a suite that builds its own listings.
     */
    public function forget(string $baseUrl): void
    {
        Cache::forget(self::CACHE_KEY.':'.md5($baseUrl));
    }

    /**
     * @return list<SitemapEntry>
     */
    private function build(string $baseUrl): array
    {
        $base = rtrim($baseUrl, '/');

        $entries = [
            // No trailing slash, so this matches the canonical the landing
            // shell emits rather than competing with it.
            $this->entry($base, null, 'daily', '1.0'),
            $this->entry($base.'/requests', null, 'hourly', '0.9'),
            $this->entry($base.'/helpers', null, 'daily', '0.7'),
        ];

        // City pages, once a city has enough listings to be worth a page of
        // its own. These are what answer "cat Nha Trang" in a search box.
        $this->cities->indexable()->each(function (CityListings $listings) use (&$entries, $base): void {
            $entries[] = $this->entry(
                $base.'/requests/in/'.$listings->countrySegment().'/'.$listings->city->slug,
                null,
                'daily',
                '0.8',
            );
        });

        // Only open requests. A fulfilled or cancelled one is a dead end for
        // anyone arriving from search, and the detail shell already declines to
        // render a preview for it.
        PlacementRequest::query()
            ->publiclyListed()
            ->orderByDesc('updated_at')
            ->limit(self::MAX_URLS)
            ->get(['id', 'updated_at'])
            ->each(function (PlacementRequest $placementRequest) use (&$entries, $base): void {
                $entries[] = $this->entry(
                    $base.'/requests/'.$placementRequest->id,
                    $placementRequest->updated_at,
                    'daily',
                    '0.8',
                );
            });

        HelperProfile::query()
            ->publiclyVisible()
            ->orderByDesc('updated_at')
            ->limit(self::MAX_URLS)
            ->get(['id', 'updated_at'])
            ->each(function (HelperProfile $profile) use (&$entries, $base): void {
                $entries[] = $this->entry(
                    $base.'/helpers/'.$profile->id,
                    $profile->updated_at,
                    'weekly',
                    '0.5',
                );
            });

        return $this->perLocale($entries);
    }

    /**
     * One entry per language for each page, each declaring the full alternate
     * set. A crawler that finds any one of them learns about all of them.
     *
     * @param  list<SitemapPage>  $entries
     * @return list<SitemapEntry>
     */
    private function perLocale(array $entries): array
    {
        /** @var list<string> $supported */
        $supported = config('locales.supported', ['en']);

        $expanded = [];

        $pages = array_slice($entries, 0, intdiv(self::MAX_URLS, max(1, count($supported))));

        foreach ($pages as $entry) {
            $alternates = $this->localeUrls->alternates($entry['loc']);

            foreach ($supported as $locale) {
                $expanded[] = [
                    ...$entry,
                    'loc' => $alternates[$locale],
                    'alternates' => $alternates,
                ];
            }
        }

        return $expanded;
    }

    /**
     * @return SitemapPage
     */
    private function entry(string $loc, ?CarbonInterface $lastmod, string $changefreq, string $priority): array
    {
        return [
            'loc' => $loc,
            'lastmod' => $lastmod?->toAtomString(),
            'changefreq' => $changefreq,
            'priority' => $priority,
        ];
    }
}
