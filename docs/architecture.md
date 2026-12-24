# Architecture and public data

Laravel serves the initial document and JSON API. React takes over navigation. Filament runs on a separate admin surface. [The image build](../backend/Dockerfile) generates OpenAPI from the PHP controllers and builds the frontend against that specification. The final image contains the PHP source, compiled SPA and generated API reference. [Development](development.md) explains what needs a redeploy.

## Boundaries

- Keep HTTP parsing, OpenAPI metadata and response mapping in single-action controllers. Pass values to services, raise domain exceptions and map them at the edge. Deptrac enforces HTTP → Services → Domain. A service importing an HTTP request or response exception reverses this dependency.
- Route middleware controls session and token access. Policies enforce action-specific permissions. Spatie roles apply to admin operations. For the main app, combine [pet relationships and groups](pet-relationship-system.md), [request roles](placement-request-lifecycle.md#group-placement) and resource-specific checks. A ledger is an independent boundary.
- In React, keep server data in React Query and session state in AuthProvider. [Offline projections](offline-mode.md) overlay pending operations on server reads. A local projection cannot authorize a write. Keep generated types and the [API envelope](api-integration.md#api-conventions) aligned.
- A supervisor runs background jobs. A/B slots can overlap, so make scheduled effects idempotent. A successful HTTP response alone cannot confirm mail, translation or image conversion. Check the job and its delivery record.

## Public pages and search

A crawler and a link preview need the right status, metadata and safe content before React runs. Verify initial HTML with a direct guest request, then check client navigation separately. A service worker can supply a cached shell on the second visit.

- An open placement with a surviving pet can be public. A helper profile must be public and approved. A pet needs an open placement or lost status. Never derive public metadata from private contact details or authenticated access.
- Guest-unavailable details return a plain shell with 404 and `noindex`. An authorized private pet or placement visit can receive a 200 shell with `noindex`. An invisible helper's public URL stays unavailable even to its owner.
- The fallback checks [SPA routes](../backend/resources/spa-routes.json) after stripping the locale prefix. Keep that list aligned with React routes. Numeric IDs and case-sensitive paths prevent malformed URLs from bypassing the public detail checks.
- The [sitemap](../backend/app/Services/Seo/SitemapService.php) lists public content with language alternates. Deliberately omit individual pets. Access via a rescue's listing does not justify publishing a machine-readable catalogue of people's animals. Check `DISALLOW_ROBOTS` and the response's `X-Robots-Tag` if production indexing stops.

## Locale URLs and hreflang

English uses the unprefixed URL. `/en/…` redirects to it. Other public variants use `/es/`, `/ru/`, `/uk/` and `/vi/`. Use the same language-specific address in metadata, internal links and sitemap alternates. A canonical URL must not change based on a visitor's saved language.

Use `config('locales.default')` for the site's default. `App::setLocale()` changes `app.locale` during the request. Reading it back as the default can accidentally strip the active language prefix. Literal prefix groups avoid injecting a locale controller argument ahead of existing model bindings. See [translation conventions](development.md#internationalization).
