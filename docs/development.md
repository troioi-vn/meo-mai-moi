# Development

## Quick start

On a new checkout, install Docker with Compose and run from the repository root:

```bash
./utils/deploy.sh --seed
```

Follow the environment prompts. Use PostgreSQL throughout. Leave `PHP_RUNTIME_IMAGE` unset locally so the script builds the runtime base without private registry access. See [deployment](deploy.md) for environment settings and data safety.

| Local surface | Where to start |
| --- | --- |
| [App](http://localhost:8000) | Seeded user `user1@catarchy.space` with password `password` |
| [Admin](http://localhost:8001) | Seeded admin `admin@catarchy.space` with password `password` |
| [API reference](http://localhost:8000/api/documentation) | [Integration guide](api-integration.md) |
| [MailHog](http://localhost:8025) | Local test inbox |

The app image includes both PHP and the compiled frontend. For subsequent changes run `./utils/deploy.sh` to rebuild and migrate while keeping data. A host-side frontend build alone cannot change port 8000. To see which version is running, check `docker compose exec backend cat /var/www/config/version.php`.

## Contributing

Use PHP 8.5, Composer, Node, Bun and Vite+ for host checks. If `vp` is unavailable, use the corresponding `bun run` scripts. For an existing checkout with local environment files, `./utils/worktree.sh feat/pet-notes` creates a sibling worktree from `origin/dev`, links the local settings, installs dependencies and generates the client. Otherwise, after the initial deploy:

```bash
(cd backend && composer install)
bun install
(cd frontend && bun install --frozen-lockfile)
vp run api:generate
(cd frontend && vp dev)
```

Worktrees share one Compose project. Coordinate deploys and E2E runs. Before removing a worktree, check container mount sources including the PostgreSQL init script, restore any mounts pointing into it from a retained checkout, and stop processes using the directory. Then use `./utils/worktree.sh --remove pet-notes` from the primary checkout. This also removes its test databases.

Open PRs against **dev** explicitly. GitHub defaults to **main**. Both branches deploy on push. Release changes go from dev to main through a separate PR. Keep operational hosts, ports and credentials outside this repository.

## Looking at the app

Install Chromium once with `(cd frontend && bun x playwright install chromium)`. After deploying the current image, run:

```bash
./utils/look.sh /finance "Add expense"
LOOK_DEVICE="iPhone 15" ./utils/look.sh /
LOOK_AUTH=guest ./utils/look.sh /login
LOOK_WIDTH=1280 LOOK_HEIGHT=800 LOOK_FULL_PAGE=1 ./utils/look.sh /
```

Open the printed images. This uses a fresh English session with the demo account by default. Extra arguments click buttons by exact accessible name and save another screenshot. These are real actions against the running app. Use `LOOK_AUTH=user` with `LOOK_EMAIL` and `LOOK_PASSWORD` for another account. The tool blocks service workers. Test PWA behavior with [Playwright](e2e-ci.md).

## Testing

Start with focused checks. From the repository root:

```bash
./utils/test-backend.sh --filter=WeightHistoryFeatureTest
(cd frontend && vp test run src/pwa.test.ts)
```

Run backend tools on the host. The image excludes dev dependencies. Use `DB_HOST=127.0.0.1` for host Artisan commands that need the local database. The test wrapper sets this itself and allocates a database per checkout. An exported `DB_DATABASE` overrides that protection. Unset it before running locally. Seed pet types for pet tests. Freeze time or use relative dates for calendar assertions.

The [CI gate](../.woodpecker/test.yml) includes these checks and the [browser smoke subset](e2e-ci.md#before-the-deploy):

```bash
(cd backend && ./vendor/bin/pint --test && composer phpstan && composer deptrac)
./utils/test-backend.sh
vp run api:check
(cd frontend && vp run i18n:ci && vp run icons:test && vp check && vp test run && vp build)
```

Scope formatting fixes to changed paths. After changing API schemas, regenerate before trusting TypeScript and check fixtures and offline projections. Only eligible frontend TypeScript PRs into dev can use affected Vitest tests. Naming pure tests `*.node.test.ts` avoids the DOM setup. Browser results after deployment are separate from PR checks.

## Internationalization

Ship keys in `en`, `es`, `ru`, `uk` and `vi` together under `frontend/src/i18n/locales` and `backend/lang`. Run `vp run i18n:check` in the frontend. Use camelCase segments except where keys mirror API enums. Keep placement types aligned with `placement.requestTypes` and `messages.enums.placement_request_type`. Preserve interpolation variables and check plurals in the target language.

Use sentence case, **Sign in**, **Sign out**, **Create account** and **Select** in English. Reserve “Sign up with” for provider registration. Call a ledger a finance space in the UI. For Spanish use neutral Latin American Spanish and *tú*. Use *hogar temporal*, *adopción*, *entrega* for handover and *devolución* for return. Avoid guessing an animal's sex. Translate pet as *mascota*, *питомец*, *тваринка* or *thú cưng* as appropriate.

## Dependency upgrades

Review `composer outdated --direct` in the backend and `vp outdated` in the frontend. Check upstream migration notes and peer constraints separately for majors. Package ranges hide some major upgrades. Keep majors on dedicated branches. Patch and minor updates also need full verification.

- Run `composer update` or `vp update` in the relevant directory. Review both manifests and lockfiles. Audit transitive changes with `composer audit` or `bun audit`. Check that the dependency you intended to update actually moved.
- Keep root and frontend `vite-plus` pins together. Align the `vite` alias to the matching `@voidzero-dev/vite-plus-core` in both devDependencies and overrides in both manifests. Pin frontend Vitest to the version bundled with Vite+ and align coverage tooling. Refresh both Bun lockfiles. A frontend install cannot update the root lock. Run `bun install` after `vp update`, which can leave old version ranges in `bun.lock` that a frozen install accepts.
- `bun update` can exit successfully while an in-range transitive package stays on a vulnerable version. Audit both lockfiles again after updating. If a fixed version fits the range shown by `bun why PACKAGE`, delete that package's entry from `bun.lock`, run `bun install` and review the diff. This moved `ws` to 8.23.4 in the root lock in January 2027.
- Keep jsdom pinned to 31.2.0 with Vitest 5.1.2. With jsdom 31.3.0, `URL.createObjectURL(file)` failed because Vitest could not read the blob. Before lifting the pin, run `vp test run src/components/ui/ImageCropperDialog.test.tsx` from `frontend/`.
- Recheck the frontend overrides when upgrading Orval (js-yaml), Workbox or i18n-check (glob), and i18next-scanner (i18next). Remove each override once its callers resolve safe versions on their own. Use a clean frozen install for these checks. An incremental Bun install can leave old nested copies on disk even after the lockfile drops them. Run the scanner CLI directly on a disposable TSX fixture with a counted key and check for English `_one` and `_other` forms. The `i18n:scan` script writes locale files and ignores errors.
- Filament Actions 5.12.7 requires OpenSpout `^4.23`, so the app stays on the 4.x line. Version 4.33.3 fixes the spreadsheet reader advisories known in January 2027. The app uses only the XLSX writer for [placement exports](../backend/app/Filament/Exports/PlacementRequestExporter.php). Keep Composer audit blocking enabled and recheck reader advisories before any spreadsheet import work.
- Match the CI browser image to Playwright's resolved version. Test PDF tooling changes with the full placement poster spec. On Filament upgrades run `TranslatableListSearchTest` because the translation plugin calls internal search helpers and a compatible Composer resolution has previously broken translated searches.
- Rebuild the generated API client after PHP or Orval upgrades and inspect schema changes. Exercise the affected real flows as well as the gate above.
