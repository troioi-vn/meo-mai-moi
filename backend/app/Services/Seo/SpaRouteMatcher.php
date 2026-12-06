<?php

declare(strict_types=1);

namespace App\Services\Seo;

/**
 * Whether a path names a page the React app can render.
 *
 * The SPA catch-all used to answer 200 for any path at all, so a typo or a
 * dead link looked like a real page to a crawler. The route list is a copy of
 * the <Route> paths in frontend/src/App.tsx; a frontend test fails when the
 * two disagree, so a new page cannot silently ship as a 404.
 */
final class SpaRouteMatcher
{
    private const MANIFEST = 'spa-routes.json';

    /** @var list<string>|null */
    private ?array $patterns = null;

    public function __construct(private readonly LocaleUrlService $localeUrls) {}

    public function matches(string $path): bool
    {
        $bare = $this->localeUrls->stripLocale('/'.ltrim($path, '/'));
        $bare = $bare === '' ? '/' : $bare;

        foreach ($this->patterns() as $pattern) {
            if (preg_match($pattern, $bare) === 1) {
                return true;
            }
        }

        return false;
    }

    /**
     * React Router syntax: `:param` is one segment, `:param?` an optional one,
     * and a trailing `*` matches the rest of the path, including nothing.
     * Matching is case-insensitive, as React Router's is by default.
     *
     * @return list<string>
     */
    private function patterns(): array
    {
        if ($this->patterns !== null) {
            return $this->patterns;
        }

        /** @var list<string> $routes */
        $routes = json_decode(
            (string) file_get_contents(resource_path(self::MANIFEST)),
            true,
            flags: JSON_THROW_ON_ERROR,
        );

        return $this->patterns = array_map($this->compile(...), $routes);
    }

    private function compile(string $route): string
    {
        if ($route === '/') {
            return '#^/$#';
        }

        $regex = '';

        foreach (explode('/', trim($route, '/')) as $segment) {
            $regex .= match (true) {
                $segment === '*' => '(?:/.*)?',
                str_starts_with($segment, ':') && str_ends_with($segment, '?') => '(?:/[^/]+)?',
                str_starts_with($segment, ':') => '/[^/]+',
                default => '/'.preg_quote($segment, '#'),
            };
        }

        return '#^'.$regex.'/?$#i';
    }
}
