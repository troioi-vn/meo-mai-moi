<?php

declare(strict_types=1);

namespace App\Services;

class FrontendPathService
{
    public function sanitize(mixed $path): ?string
    {
        if (! is_string($path) || strlen($path) > 2048 || ! str_starts_with($path, '/')) {
            return null;
        }

        // Check the path separately. Encoded URLs in a query or fragment are data.
        $route = explode('?', explode('#', $path)[0])[0];
        do {
            if (preg_match('~^/(?:auth|api|demo|sanctum)(?:/|$)~i', $route) || str_starts_with($route, '//') || str_contains($route, '\\')
                || preg_match('~[\x00-\x1f\x7f]|(?:^|/)\.{1,2}(?:/|$)~', $route)) {
                return null;
            }
            $previous = $route;
            $route = rawurldecode($route);
        } while ($previous !== $route);

        return preg_match('~[\x00-\x1f\x7f]~', $path) ? null : $path;
    }

    public function mark(?string $path, string $marker): string
    {
        [$route, $hash] = array_pad(explode('#', $path ?? '/', 2), 2, null);

        return $route.(str_contains($route, '?') ? '&' : '?').$marker.($hash === null ? '' : '#'.$hash);
    }
}
