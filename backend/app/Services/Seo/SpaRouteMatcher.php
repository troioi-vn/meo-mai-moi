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

    /**
     * A numeric model key, short enough to stay inside PHP's int range. The
     * public shell routes use the same constraint.
     */
    public const ID_PATTERN = '[0-9]{1,18}';

    /** @var list<string>|null */
    private ?array $patterns = null;

    public function __construct(private readonly LocaleUrlService $localeUrls) {}

    public function matches(string $path): bool
    {
        $bare = $this->withoutLocale($this->decoded('/'.ltrim($path, '/')));

        foreach ($this->patterns() as $pattern) {
            if (preg_match($pattern, $bare) === 1) {
                return true;
            }
        }

        return false;
    }

    /**
     * React Router matches decoded segments, so `/habits/%31` is habit 1. Each
     * segment is decoded on its own, so an encoded slash stays inside its
     * segment rather than splitting it in two.
     */
    private function decoded(string $path): string
    {
        return implode('/', array_map(
            fn (string $segment): string => str_replace('/', '%2F', rawurldecode($segment)),
            explode('/', $path),
        ));
    }

    /**
     * Only the leading locale segment goes. Interior empty segments stay, so
     * `/habits//12` is not quietly read as `/habits/12`: React does not match
     * it either.
     */
    private function withoutLocale(string $path): string
    {
        foreach ($this->localeUrls->prefixes() as $locale) {
            if ($path === '/'.$locale || $path === '/'.$locale.'/') {
                return '/';
            }

            if (str_starts_with($path, '/'.$locale.'/')) {
                return substr($path, strlen($locale) + 1);
            }
        }

        return $path;
    }

    /**
     * React Router syntax: `:param` is one segment, `:param?` an optional one,
     * and a trailing `*` matches the rest of the path, including nothing.
     * Matching is case-sensitive, unlike React Router's default. Laravel's
     * routes are case-sensitive, so `/Requests/999999` misses the shell route
     * that would check the listing; a case-insensitive match here would hand
     * it a 200 without looking. The app still renders such a URL, since the
     * shell boots React either way; only crawlers see the 404.
     *
     * One convention React Router does not know about: a parameter named `id`
     * or ending in `Id` is a numeric model key everywhere in this app, so it
     * only matches digits. `/requests/not-an-id` is a 404, the same answer
     * the numeric shell route would give.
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
                str_starts_with($segment, ':') && str_ends_with($segment, '?') => '(?:/'.$this->parameter(rtrim($segment, '?')).')?',
                str_starts_with($segment, ':') => '/'.$this->parameter($segment),
                default => '/'.preg_quote($segment, '#'),
            };
        }

        return '#^'.$regex.'/?$#';
    }

    private function parameter(string $segment): string
    {
        $name = substr($segment, 1);

        return $name === 'id' || str_ends_with($name, 'Id') ? self::ID_PATTERN : '[^/]+';
    }
}
