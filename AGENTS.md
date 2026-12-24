## Project

Meo Mai Moi is a pet care platform focused on rescue, rehoming, adoption, and ongoing care. It is a monorepo with a Laravel backend and a React frontend.

- Runtime: PHP 8.5, Laravel 13, Filament 5, React 19, Vite+, Tailwind CSS v4
- Database: PostgreSQL only; do not add SQLite paths
- Product philosophy: keep the app free for everyone, do not add paywalls or artificial limits, and do not add breeding or sales features
- If a feature decision is unclear, check `docs/philosophy.md`

The app is larger than the pet-and-placement core it started as. Before assuming a subsystem does not exist, check the Subsystem Map below.

## Documentation

Keep decisions, domain rules, operating procedures and evidence that code cannot explain. Update the closest existing guide and link to tests, source or OpenAPI for details. Leave endpoint inventories, completed plans and experiment logs out of the guides.

## Canonical Commands

- Start local stack with sample data: `./utils/deploy.sh --seed`
- Redeploy the local stack after code changes: `./utils/deploy.sh`
- Backend tests: `./utils/test-backend.sh` (`php artisan test --parallel --processes=4` against a test database owned by this checkout)
- Backend static analysis: `composer phpstan`
- Backend architecture checks: `composer deptrac`
- Backend formatting: `./vendor/bin/pint`
- Inspect the running UI: `./utils/look.sh /path ["Button name" ...]` (signed in as demo; `LOOK_AUTH=guest` for public pages, `LOOK_DEVICE="iPhone 15"` for mobile). Open the printed PNGs to check UI changes; see `docs/development.md#looking-at-the-app`.
- Frontend dev: `vp dev`
- Frontend validation: `vp check` (format + lint + typecheck)
- Frontend tests: `vp test`
- Frontend build: `vp build`
- Regenerate OpenAPI spec and frontend client: `vp run api:generate`
- Verify the OpenAPI spec builds: `vp run api:check` (see the caveat under "Adding An API Endpoint")
- If `vp` is unavailable, use the equivalent `bun run ...` scripts from `frontend/`

`./utils/deploy.sh` is the only local deploy path that works without registry credentials. In `development` it builds the PHP runtime base itself from `backend/Dockerfile.runtime-base` and tags it `meomaimoi/runtime-base:php-8.5-fpm-local`. A bare `docker compose up -d --build` instead pulls that base from the private registry and fails with `401 Unauthorized` unless you have logged into it.

What you see at `http://localhost:8000` is the image, not your working tree: the compiled frontend bundle **and** the PHP source are baked in at build time. Compose mounts `backend/.env` separately and keeps uploads and logs in volumes. So redeploy before trusting anything observed there, E2E results included; a host-side `vp build` does not help. If behaviour looks impossible, check what the container is actually running: `docker compose exec backend cat /var/www/config/version.php`. This is working knowledge rather than a caveat to recite — it belongs in an answer only when the task actually turns on it.

The backend image is built with `composer install --no-dev`, so `php artisan test`, `composer phpstan` and `composer deptrac` all exit `127` inside the container. Run them on the host from `backend/`. Application artisan commands (migrations, `errors:report`, tinker) do work in the container. A host-side artisan call that needs the database wants `DB_HOST=127.0.0.1`, because `backend/.env` sets `DB_HOST=db`, a name that only resolves inside the Compose network; `phpunit.xml` already hardcodes `127.0.0.1`, so the test suite needs no override.

Run `./vendor/bin/pint` scoped to the paths you changed (`./vendor/bin/pint app/Services/Foo`). A bare run reformats pre-existing drift elsewhere and buries your diff.

## Architecture

Backend layer order is enforced by Deptrac:

```text
Http -> Services -> Domain
```

- Keep controllers thin; business logic belongs in Services
- Controllers are single-action (`__invoke`) and named for the action: `StorePetController`, `ListCitiesController`. 226 of 238 follow this; the handful of multi-method ones left at the top level of `Http/Controllers` are older and are not the pattern to copy
- Authorization uses Policies and `$user->can(...)`
- RBAC uses Spatie Permission as the source of truth
- Backend endpoints use the `ApiResponseTrait` envelope: `{ success, data, message }`
- OpenAPI annotations on controllers generate the API spec
- Services must never depend on `App\Http\*`. Pass plain values or arrays into them. That includes `Request` and `HttpResponseException`, so a service that needs to reject something throws a domain exception and lets the controller map it to a response
- A new Policy registered in `AuthServiceProvider` must also be added to `skip_violations` in `backend/deptrac.yaml`. The ruleset allows `Providers -> Services, Domain` but not `Providers -> Policies`, which is why every existing policy is already listed there. Miss it and `composer deptrac` fails only after the whole feature is written

Frontend structure:

```text
src/
  api/generated/   auto-generated by Orval; do not edit directly
  components/ui/   shadcn/ui primitives
  components/      feature components
  pages/           route pages; do not import other pages
  hooks/           custom hooks
  offline/         durable operation queue, projections, sync, conflicts
  i18n/            locale resources and setup
  lib/             shared utilities
```

- Server state uses React Query
- Forms use React Hook Form
- Auth state lives in `AuthProvider`
- SPA auth uses Fortify plus Sanctum stateful cookies
- After backend API changes, regenerate the frontend client with `vp run api:generate`

## Adding An API Endpoint

Every route in `routes/api.php` carries explicit middleware. Copy a neighbouring route rather than writing a bare `Route::post(...)`. An endpoint missing these gates is a security hole that no test will fail on.

```php
Route::post('/pets/{pet}/photos', StorePetPhotoController::class)
    ->middleware(['idempotent', 'require.pat.ability:update,pet:write', $minuteThrottle(10)]);
```

- `require.pat.ability:<policy-ability>,<scope>` is the coarse capability gate for bearer-token (personal access token) clients. Abilities are OR-ed: a token passes if it holds *any* listed ability. Session-authenticated requests skip this gate entirely and rely on policies as usual, so this is an addition to authorization, never a replacement for it.
- `reject.pat` is for surfaces a token must never reach: password changes, API token management, impersonation, push subscriptions, OAuth consent confirmation.
- `idempotent` is for offline-capable writes. Reads the `Idempotency-Key` header; requests without it pass through unchanged. In-progress duplicates return `425` so clients can distinguish them from `409` payload conflicts.
- Throttling has three layers: `throttle:authenticated` on authenticated groups, route-specific write throttles, and `throttle:public-api` on public listings. Dev and test limits are relaxed.

For optimistic concurrency on offline-capable writes, use `App\Services\Offline\OfflineVersionService`. `base_version` is the model's `updated_at` serialized as JSON. The shared comparison skips missing or blank versions. Endpoint validation can still require a version, as when deleting a weight with a `health:write` token.

Then add OpenAPI annotations and run `vp run api:generate`.

`frontend/src/api/generated/` is **gitignored**. It is produced from the OpenAPI spec at image build time by `backend/Dockerfile`, so there is nothing to commit and no client diff will ever appear in your PR. Regenerate it locally anyway, or your new endpoint's types will not resolve while you work.

`api:check` regenerates the client and then runs `vp check`, so it fails when a backend change breaks a frontend call site. Rename a property in an OpenAPI schema and it will name the exact files. It used to run `git diff --exit-code` against that ignored path, which could never fail; if you see that form anywhere, it is stale.

## Subsystem Map

Pets, placements, and i18n are only part of the app. Each of these is a real, tested subsystem:

| Subsystem | Where | Notes |
| --- | --- | --- |
| Pets and health | `Http/Controllers/Pet`, `MedicalRecord`, `VaccinationRecord`, `WeightHistory`, `PetMicrochip` | `PetAccessService` and `Services/PetCapability` decide who can do what |
| Placements and rehoming | `Http/Controllers/PlacementRequest`, `PlacementRequestResponse`, `TransferRequest` | Lifecycle in `docs/placement-request-lifecycle.md`. Who may act is `PetAccessService::canManagePlacements()` (owner or active group member), never `placement_requests.user_id` — see `docs/placement-request-lifecycle.md#group-placement` |
| Public Q&A | `Http/Controllers/PlacementQuestion`, `Services/Placement/PlacementQuestion*` | Anonymous questions on a listing, published only after the rescue side answers or approves. Design in `docs/placement-qa.md`. Altcha guards the write; `altcha.single_use` burns each solution on first use |
| Groups | `Http/Controllers/Group`, `Services/Groups` | Shared pet management for rescues |
| Finance / ledgers | `Http/Controllers/Finance`, `Services/Finance`, 9 `Ledger*` models | A Ledger is the sole authorization boundary; amounts are integer minor units |
| Habits | `Http/Controllers/Habit`, `Services/Habit*` | Recurring care tasks with day check-ins |
| Telegram | `Http/Controllers/Telegram`, `Services/Telegram` | Bot, mini-app auth, login handshake |
| MCP gateway | `Http/Controllers/McpAuth`, `Services/McpConnectorService` | OAuth consent bridge for agent clients |
| Offline sync | `Services/Offline` (backend), `frontend/src/offline` (client) | Contract in `docs/offline-mode.md` |
| Notifications | `Services/Notifications`, `Notifications/`, `Jobs/SendNotificationEmail` | Email, push, Telegram channels |
| Invitations | `Services/ResourceInvitations` | One generic flow with per-target handlers for pet, group, ledger |
| Error sink | `Services/ErrorEventService`, `Http/Controllers/ErrorEvent`, `frontend/src/lib/error-reporter.ts` | Backend throws and browser crashes both land in `error_events`; read with `errors:report --json` |

## Domain And Platform Rules

- Public APIs and MSW mocks must preserve the `{ data: ... }` response shape inside the standard envelope
- `204 No Content` endpoints intentionally return an empty body instead of the JSON envelope
- `PetRelationship` supports concurrent relationship types: owner, foster, sitter, editor, viewer, each with `start_at` / `end_at`
- Main app authorization uses relationship and ownership rules; admin-role shortcuts belong only to admin surfaces
- Email verification is required by default
- Demo login flow uses `POST /api/demo/login-token` and `GET /api/demo/login?token=...`; tokens are opaque, single-use, cache-backed, and short-lived
- App versioning uses both the `X-App-Version` response header and the frontend PWA update flow
- App versions are calendar-based `vYYYY.M.N`: month without a leading zero, `N` counts releases within the month from 1 (`v2026.10.1`). Tags up to `v1.19.12` predate the scheme
- When bumping the app version, update `backend/config/version.php` and keep `X-App-Version` exposed in CORS
- Fortify auth routes and `/sanctum/csrf-cookie` are intentional exceptions to the OpenAPI-generated client flow
- Frontend builds into `backend/public/build/`
- Email configuration is database-driven through Filament admin and can override `.env`
- Demo seeding creates a stable `demo@catarchy.org` account and curated demo data
- Do not add backward-compatibility shims by default; first confirm they are actually required

## Internationalization

Supported locales: `en`, `es`, `ru`, `uk`, `vi`

- Frontend translations live in `frontend/src/i18n/locales/{en,es,ru,uk,vi}/*.json`
- Backend translations live in `backend/lang/{en,es,ru,uk,vi}/*.php`
- The frontend sends locale via `Accept-Language`
- When adding translation keys, update all supported locales together
- `vp run i18n:check` reports missing and unused keys

## Testing And Validation

- Pet-related backend tests require `PetTypeSeeder`
- E2E email tests use MailHog at `http://localhost:8025`
- Prefer focused validation for the changed slice before broader checks
- Do not edit an existing test to make it pass. A failing existing assertion means the implementation is wrong, or the behavior deliberately changed. If it changed, say so in the commit message
- Repairing a test's synchronization (a missing `await`/`findBy`, an unbounded wait) or an ambiguous locator is not that, as long as what it asserts stays the same
- **Never assert against a hardcoded absolute date.** A test that pins `occurred_on` to a literal date and then asserts on "this month" passes until the month turns over, then fails for everyone. Use relative dates or freeze time with `Carbon::setTestNow()`
- When a required field is added to a model or API resource, grep for every construction site including test fixtures and offline projections. Typecheck catches the frontend ones; nothing catches the ones you skip
- Check exit codes, not just output. `vp check` and `php artisan test` both print cheerfully on the way to a non-zero exit

## Branches And Finishing Work

`dev` deploys the public demo; `main` is production, released from `dev`. Every push to either one deploys.

Pull requests target `dev`: GitHub's default branch is `main`, which is production, so pass the base explicitly. `main` only takes pull requests. A one-liner, a docs edit, or a copy fix may go straight to `dev`, knowingly rather than by habit.

A feature or a substantial fix gets a branch in its own worktree:

```bash
./utils/worktree.sh feat/pet-notes            # off origin/dev; links .env files and agent config, installs, generates the API client
./utils/worktree.sh --remove pet-notes        # after the merge; refuses while anything still runs there
```

- **Done means the gate passes.** `.woodpecker/test.yml` runs Pint, phpstan, deptrac, the backend suite, `i18n:ci`, `vp check`, `vp test`, and the `@smoke` Playwright tests. PRs into `dev` that only add or modify frontend TypeScript files can run affected Vitest tests. Changes to shared setup or inputs, such as translations and the Laravel source for the generated API client, trigger the full suite. Release PRs and checks on `dev` and `main` require the full suite, with matching, previously tested release trees eligible for reuse. A feature branch with no PR runs nothing. Run the parts your change touches locally first. The full browser suite runs after the dev deploy (`docs/e2e-ci.md`).
- **Worktrees share one local Docker stack.** `./utils/deploy.sh` in any of them replaces what `localhost:8000` serves, so deploy and run e2e from one worktree at a time. Backend suites can run side by side because `./utils/test-backend.sh` gives each checkout its own database; bare `php artisan test` in a worktree does not.

## Deployment And Ops

- The repo supports Docker Compose and CI-driven A/B slot deploys
- `./utils/deploy.sh` is the local entrypoint; it builds the PHP runtime base locally so it needs no registry access (see "Canonical Commands")
- Environment-specific hosts, SSH targets, registry names, deploy paths, and live port assignments must stay outside the public repo. Two things stay by necessity, because Woodpecker cannot read either from a secret: the runner labels in `.woodpecker/` and the runtime-base image name, which `backend/Dockerfile` already publishes
- `./utils/dev-slot.sh` manages slot status and reverse-proxy switching
- `./utils/deploy-ci-dev-ab.sh` is the CI-safe dev deployment entrypoint
- `./utils/deploy-ci-prod-ab.sh` is the CI-safe prod deployment entrypoint
- CI should inject deployment secrets and build-time frontend environment values
- Pushing to `dev` or `main` triggers a Woodpecker pipeline that deploys. Do not push to either branch casually; see "Branches And Finishing Work"

## Dependency Upgrades

Full protocol in `docs/development.md#dependency-upgrades`. In short: patch and minor are routine but still need the full verification suite; majors get their own branch. The Vite+ toolchain moves as one: `vite-plus` (root and `frontend` `package.json`), the `vite` alias to `@voidzero-dev/vite-plus-core` (`devDependencies` and `overrides` in both), and `vitest` in `frontend`, pinned to the version `vite-plus` bundles.

## Key Files

- `docs/README.md` for the project documentation
- `backend/app/Traits/ApiResponseTrait.php` for response standardization
- `backend/bootstrap/app.php` for middleware aliases and the API exception envelope
- `backend/routes/api.php` for the full API surface and its middleware conventions
- `docs/api-integration.md#api-conventions` for envelope, OpenAPI, and generated-client rules
- `docs/authentication.md` for Fortify, Sanctum, and verification flows
- `docs/offline-mode.md` for what offline mode does and does not promise
- `docs/placement-request-lifecycle.md` for the rehoming state machine
- `docs/placement-request-lifecycle.md#group-placement` for who may act on a placement and why, plus the ownership-handover and concurrency rules
- `docs/development.md` for local setup, seeded accounts, and test workflow
- `docs/development.md#dependency-upgrades` for the dependency upgrade protocol
- `backend/deptrac.yaml` for architecture rules
- `backend/config/version.php` for the app version exposed by `X-App-Version`
- `backend/config/demo.php` for demo login identity, TTL, and redirect target
- `backend/app/Http/Middleware/RequireApiTokenAbility.php` for PAT capability gating
- `backend/app/Http/Middleware/HandleIdempotencyKey.php` for offline write idempotency
- `backend/app/Services/Offline/OfflineVersionService.php` for optimistic concurrency
- `backend/app/Services/Demo/DemoLoginTokenService.php` for demo token issuing and consumption
- `frontend/src/api/orval-mutator.ts` for API envelope handling
- `frontend/src/types/axios.d.ts` for the axios module augmentation the mutator depends on
- `frontend/src/i18n/index.ts` for frontend i18n setup
- `frontend/src/hooks/use-version-check.tsx` for version mismatch handling

## Local Access

- App: `http://localhost:8000`
- Admin: `http://localhost:8001`
- API docs: `http://localhost:8000/api/documentation`
- MailHog: `http://localhost:8025`

## Troubleshooting

- If `db` is healthy but backend repeatedly reports `pg_isready ... no response`, suspect host Docker networking first
- Preferred recovery is a machine reboot or Docker daemon restart
- Do not recreate or wipe the Postgres volume for that symptom alone
