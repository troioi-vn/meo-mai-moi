# Development Guide

This guide covers local setup, testing, and coding standards.

## Contributing

Contributions welcome — features, fixes, tests, and docs.

1. **Setup**: Follow [Quick Start](#quick-start) below
2. **Branch**: Create a feature branch from `dev`
3. **Code**: Make small, focused commits
4. **Test**: Run backend and frontend tests (see [Testing](#testing))
5. **PR**: Open a pull request to `dev`

For detailed git workflow, branching strategy, and conflict resolution, see [Git Workflow](./git-workflow.md).

## Fast Evaluator Path

If you are opening this repo to assess it quickly rather than contribute to it, use this shorter path:

1. **Run the seeded app**

   ```bash
   ./utils/deploy.sh --seed
   ```

2. **Open the main surfaces**
   - **App**: http://localhost:8000
   - **Admin**: http://localhost:8001
   - **API Docs**: http://localhost:8000/api/documentation
   - **Architecture**: [Architecture](./architecture.md)

3. **Use the seeded accounts**
   - **Admin**: `admin@catarchy.space / password`
   - **User**: `user1@catarchy.space / password`

4. **Run the quick review command**

   ```bash
   bun run review:quick
   ```

## Looking at the app

Use `./utils/look.sh` to inspect pages with Playwright Chromium. It signs in as
`demo@catarchy.space / password`, opens the requested path, and prints absolute
PNG paths. Open those images when checking a UI change.

```bash
./utils/look.sh /finance
./utils/look.sh /finance "Add expense"
LOOK_DEVICE="iPhone 15" ./utils/look.sh /
LOOK_AUTH=guest ./utils/look.sh /login
LOOK_WIDTH=1280 LOOK_HEIGHT=800 LOOK_FULL_PAGE=1 ./utils/look.sh /
```

The first screenshot shows the page. Each following argument clicks a button by
its exact accessible name and takes another screenshot. These are real clicks
against the running app, so saving or deleting changes its data. Duplicate button
names cause an error instead of choosing a match.

Install dependencies with `cd frontend && bun install --frozen-lockfile`, then
install the browser with `bun x playwright install chromium`. Start the local
stack with `./utils/deploy.sh --seed` if it has not been set up. After UI changes,
run `./utils/deploy.sh` before taking screenshots: port 8000 serves the frontend
and PHP baked into the Docker image, not the working tree. Worktrees share this
stack, so coordinate deployments.

Each invocation starts a fresh browser session in English and creates a unique
`meomaimoi-look-*` directory in the system temporary directory. `LOOK_OUT` chooses
its parent directory. Previous screenshots are never deleted. The tool blocks
service workers to avoid stale cached pages and runs independently of E2E setup;
it does not seed, reset data, or start a server. Mobile devices use Chromium with
the selected viewport, touch settings, and user agent, not native Safari.

For another seeded account, set `LOOK_AUTH=user`, `LOOK_EMAIL`, and `LOOK_PASSWORD`
in your environment. Use `PLAYWRIGHT_BASE_URL` to choose another running app
origin. `LOOK_SETTLE_MS` adjusts the extra wait after network activity settles,
with a default of 1000 milliseconds. `./utils/look.sh --help` lists all options.
A failed login, navigation, or click exits nonzero; each saved image also prints
the final page URL so redirects are visible.

## Quick Start

If your shell does not recognize `vp`, the repo is still usable with `bun run ...` from `frontend/` because those scripts already delegate into Vite+. You can either use that fallback or add your local Vite+ install directory to `PATH`.

**New to the repo?** Follow these steps to get running:

1.  **Run the app**

    ```bash
    ./utils/deploy.sh
    ```

    > **Note**: The backend automatically creates `.env` from `.env.example` when you run any `php artisan` command if it doesn't exist. You'll see a helpful message to run `php artisan key:generate`.

    > **Tip**: Use `./utils/deploy.sh --skip-build` for faster deployments when you've already built the Docker images and just need to restart containers or run database migrations.

2.  **Access the app**
    - **Main App**: http://localhost:8000
    - **Admin Panel**: http://localhost:8001 (admin@catarchy.space / password)
    - **API Docs**: http://localhost:8000/api/documentation
    - **Project Docs**: http://localhost:8000/docs (VitePress)

    Admin port settings (`ADMIN_HOST_BIND`, `ADMIN_HOST_PORT`, `VITE_ADMIN_URL`) belong in the repo-root `.env`. `ADMIN_URL` belongs in `backend/.env`.

    If port 8001 still shows the main app after an upgrade, unregister the stale service worker for `localhost:8001` in browser DevTools → Application → Service Workers.

3.  **Optional: Enable HTTPS for local dev (single compose)**

    ```bash
    # Set in backend/.env
    APP_ENV=development
    ENABLE_HTTPS=true

    # Generate self-signed certificates (one-time setup)
    # Note: script will NOT overwrite existing certs; use --force to regenerate
    ./utils/generate-dev-certs.sh

    # Deploy using the single entry point
    ./utils/deploy.sh

    # Access via HTTPS
    # https://localhost (browser will show security warning - click "Advanced" → "Proceed")
    # https://localhost:8001
    # https://localhost/docs
    ```

    **Why HTTPS in dev?**
    - Test features requiring secure context (Service Workers, Web Crypto API, etc.)
    - Match production behavior more closely
    - Test HTTPS-specific security headers

    **Production note**: Production deployments use `docker-compose.yml` only (no dev override). HTTPS is handled by reverse proxy (nginx/caddy/traefik) with proper certificates.

4.  **Generate API Client**

    If you change the backend API (@OA annotations), you must regenerate the frontend types and hooks:

    ```bash
    # Run from root to sync both backend and frontend
    vp run api:generate
    ```

    If `vp` is not available in your shell yet, use:

    ```bash
    bun run api:generate
    ```

    Alternatively, run separately:

    ```bash
    cd backend && php artisan l5-swagger:generate
    cd ../frontend && vp run api:generate
    ```

    **CI/Commit Guardrail**
    To ensure your generated code matches the current backend attributes, run:

    ```bash
    vp run api:check
    ```

    Shell fallback:

    ```bash
    bun run api:check
    ```

    It regenerates the spec and the client, then runs `vp check`, so it exits non-zero when a backend change breaks a frontend call site. The generated client is gitignored, so there is never a diff to commit.

    **Deployment**: The `./utils/deploy.sh` script automatically regenerates both the OpenAPI spec and the frontend client during the pre-build stage to ensure the production image is always consistent.

    **Usage**: Refer to `frontend/src/api/generated/` for the output. Prefer using the generated hooks (`useGetPetsId`, `usePostPets`, etc.) over manual Axios calls for full type safety.

    See [API Conventions](./api-conventions.md) for more details on full-stack typesafety.

**Test Users (Seeded Data)**

- **Super Admin**: admin@catarchy.space / password
- **Admin**: user1@catarchy.space / password
- **Regular Users**: 3 users with factory-generated names/emails / password

**Admin Features**

- **User Impersonation**: Click 👤 icon in Users table to impersonate any user
- **Stop Impersonating**: Use navbar indicator or admin panel to return
- **User Ban/Unban**: Ban users to put them in read-only mode (view-only, no writes); unban to restore full access
- **User Storage Visibility**: Open `http://localhost:8001/users/:id` to view storage used and storage limit for that user
- **Storage Limits Config**: Open `http://localhost:8001/system-settings` to configure default vs premium storage ceilings

## Testing

### Backend (Pest/PHPUnit)

Run backend tests **on the host**, from a checkout with `composer install` done. The app container is built with `composer install --no-dev`, so PHPUnit is not in it. The suite needs a Postgres on `127.0.0.1:5432`; the local stack's `db` service is one.

```bash
# Run all tests in parallel against this checkout's own test database
./utils/test-backend.sh

# The same, spelled out. Fine in the primary checkout; in a worktree it shares
# meo_mai_moi_testing with every other checkout, so use the wrapper there.
cd backend && php artisan test --parallel --processes=4

# Run tests without parallel execution
cd backend && php artisan test --no-parallel

# Run specific test suites
cd backend && php artisan test --parallel --processes=4 --testsuite=Feature
cd backend && php artisan test --parallel --processes=4 --testsuite=Unit
```

**Running tests locally (outside Docker):**

If you need to run tests on your local machine:

```bash
cd backend

# First time only - .env will be auto-created from .env.example
composer install
php artisan key:generate

# Filament admin assets under public/{js,css,fonts}/filament are gitignored
# and are published automatically by composer's post-autoload-dump hook.

# Configure your local database settings in .env, then run tests
php artisan test --parallel --processes=4
```

### Frontend (Vitest)

```bash
cd frontend

# Run all tests
vp test

# Run one test file
vp test run src/pages/messages/MessagesPage.test.tsx

# Coverage report
vp run test:coverage
```

In Woodpecker, look for `Frontend CI metrics` in the frontend step log. The
JSON line records the full or affected mode, elapsed time, and exit status of
the test command. When Vitest reaches its reporting hook, the line also gives
the number of files selected and summed environment and setup times. Use Woodpecker's
workflow duration for the full check and add queue time to measure PR feedback.
The queue time is for the pipeline as a whole and is reported only when
Woodpecker supplies both timestamps. Environment and setup times are summed
across workers, so they can exceed elapsed time.

To profile the full suite locally with the CI worker limit and the same log
summary, run `CI=true sh ../utils/ci-frontend-tests.sh` from `frontend/`.
Pure tests named `*.node.test.ts` run without jsdom or the shared browser setup.

### End-to-End (Playwright)

Playwright E2E tests live under `frontend/e2e/`.

For this project, the default E2E runner (`utils/e2e-run.sh --target=local`, behind `vp run e2e`) starts the Docker services (`db`, `backend`, `mailhog`, `https-proxy`) and reseeds the database before running Playwright. It does not rebuild the app image.

Offline-mode E2E coverage lives in `frontend/e2e/offline-mode.spec.ts` (pet create/edit/delete, medical record create, and habit day check-in queue/replay). Integration coverage for the same journeys without a full browser is in `frontend/src/offline/offline-mode.integration.test.tsx`. See [Offline Mode](./offline-mode.md) for the feature matrix and test-layer guidance.

The checked-in Playwright config now defaults to a single worker for stability with the seeded shared accounts. Override it with `PLAYWRIGHT_WORKERS` only when you intentionally want to trade some determinism for speed.

Quick start:

```bash
# From frontend/
cd frontend
vp run e2e             # prepare Docker services/data, then run headless
vp run e2e:direct      # run headless against an already prepared stack
vp run e2e:ui          # interactive UI against an already prepared stack
vp run e2e:report      # open the last HTML report
```

The setup-backed `e2e` command is the most complete run, but it reseeds by
default, and reseeding runs `migrate:fresh` on your local dev database. Pass
`--no-reseed` to keep your data. The first run needs certificates, an explicit
reseed opt-in in `backend/.env`, and `--initialize`; see the
[E2E testing guide](./e2e-testing-guide.md#quick-start). Both `e2e:direct` and
`e2e:ui` use the running app as it is: a plain `playwright test` never starts
containers or resets a database. Use them only after the Docker app stack and
MailHog are ready. To wipe the database first, see
[resetting without the runner](./e2e-testing-guide.md#plain-playwright-runs).

Important when debugging against `http://localhost:8000`: Playwright is exercising the Docker-served app, not a live Vite dev server. The image bakes in both the compiled frontend and the PHP source, so after any code change, frontend or backend, redeploy before rerunning Playwright:

```bash
./utils/deploy.sh
```

A host-side `vp build` or a `docker compose restart backend` does not reach the running app. A bare `docker compose up -d --build` fails with `401 Unauthorized` without registry credentials, because only `./utils/deploy.sh` builds the PHP runtime base locally.

If Playwright browsers are missing on your machine, install them once:

```bash
cd frontend
vp exec playwright install chromium
```

## Static Analysis & Quality Gates

### Code Quality (Formatting)

Run Laravel Pint to automatically format code according to PSR-12 and Laravel conventions.

```bash
# From the backend directory
cd backend
./vendor/bin/pint
```

### PHPStan (Backend Type Analysis)

PHPStan enforces type safety and catches bugs at write-time using static analysis. Currently configured at **Level 5**.

**Run analysis:**

```bash
cd backend
composer phpstan
```

### Deptrac (Architecture Layer Enforcement)

Deptrac prevents architectural violations by enforcing allowed dependencies between layers.

**Run analysis:**

```bash
cd backend
composer deptrac
```

## Asset Management

### PWA Assets

PWA icons, screenshots, and manifests are maintained as explicit source assets in
`frontend/public` and mirrored to `backend/public` when they need to be served
from Laravel's public root. Do not regenerate the web manifests from an icon-only
script: the manifests include install metadata such as `id`, screenshots,
shortcuts, categories, theme colors, and the offline start URL.

Every app entry point links the stable `/site.webmanifest` URL. Theme changes
update page metadata without switching the manifest. The canonical manifest's
colors are fixed, so the installed splash does not follow the user's theme.
Keep the light, dark, and `/build/` manifest paths available for old installations.
All manifest responses use `no-cache, must-revalidate`.

`bun run manifest:version` stamps launcher and shortcut icon URLs with a SHA-256
content hash of each PNG and mirrors all three manifests into `backend/public`.
It runs during builds and `icons:generate`; app version bumps alone do not change
icon URLs. Run it after replacing PNGs manually, then run `vp test` to check the
stamps. Root icon files retain their one-day HTTP cache policy.

See `docs/logo-update.md` for the SVG source family, icon generation commands,
platform fallbacks, and visual verification checklist.

The SPA shell always links `site.webmanifest`. It applies the initial resolved
theme before hydration, and `frontend/src/components/shared/theme-provider.tsx`
keeps `theme-color` and `color-scheme` in sync after that. The build still emits
`site-light.webmanifest` and `site-dark.webmanifest` for installations made back
when the app switched between them (see `docs/pwa.md`). The manifests intentionally do not
lock `orientation`, so the installed PWA can rotate with the device.
