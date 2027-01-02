# Browser testing and CI

## Plain Playwright runs

For a focused run against existing local data, deploy the current image with `./utils/deploy.sh` from the root. Then run from `frontend/`:

```bash
bun x playwright install chromium
PLAYWRIGHT_BASE_URL=http://localhost:8000 vp exec playwright test e2e/navigation.spec.ts
```

Direct Playwright runs preserve the starting database. Individual tests still make real changes. Use the seeded accounts and one worker by default. Point mail assertions at [MailHog](http://localhost:8025), match the intended recipient and wait for delivery. When testing offline behavior, wait for a controlling service worker and persisted data before cutting connectivity. Use the built app for service workers and nginx responses.

> [!WARNING]
> Both targets of [e2e-run.sh](../utils/e2e-run.sh) **reseed by default**. Locally, `vp run e2e`, `bun run test:e2e` and the separate `e2e:reset` entry point can erase the development database shared by all worktrees. Changing the browser URL does not redirect the database reset.

For the local HTTPS runner, generate certificates with `./utils/generate-dev-certs.sh`, trust the local certificate and deploy first. Run `./utils/e2e-run.sh --target=local --no-reseed` to keep existing data. It starts services without rebuilding the app. Pass a spec path or `--grep` to focus the run. Use direct Playwright for the deployment spec because the local wrapper excludes `@deployment`.

## Before the deploy

[The PR gate](../.woodpecker/test.yml) uses `@smoke` tests against a built SPA served by Artisan with a disposable PostgreSQL database. Tag individual tests that need only the app and a session. The smoke server has no nginx, TLS, MailHog or queue worker. Its startup wipes the configured database. Leave proxy, upload and delivery cases in the full suite.

## Release gate

Only a push to `main` moves the [test workflow](../.woodpecker/test.yml) to the release runner. Every PR, including one targeting `main`, stays on the test runner without step secrets. Dev pushes and manual runs also stay there and always run the full gate. [Production](../.woodpecker/deploy-prod.yml) requires a successful `test` workflow in the same pipeline. Dev deployment runs independently.

The [verifier](../.woodpecker/verify-release.mjs) compares the checked-out merge tree with its second parent's tree. GitHub must identify a single merged PR with that head. Its latest `ci/woodpecker/pr/test` status must be successful. Its linked Woodpecker run must have completed the full gate for that PR into `main`. A PR into `dev` can have the same head and check name with only affected frontend tests.

Both APIs are read without credentials. A timeout, rate limit, missing or conflicting result leaves the reuse marker absent. Woodpecker assigns a runner to the entire workflow, so the full fallback runs on the release runner too. Backend and frontend tests run sequentially there to limit peak memory. Even a successful reuse starts PostgreSQL and needs the gate images.

Run the evidence tests and compile the routing cases with the server's workflow builder from the app root. The second test uses Go and jq and runs no deployment commands.

```sh
node --test .woodpecker/verify-release.test.mjs
woodpecker=$(go mod download -json go.woodpecker-ci.org/woodpecker/v3@v3.21.0 | jq -er .Dir)
go test -C "$woodpecker" "$PWD/.woodpecker/routing_test.go"
```

## Order of operations

1. [Dev deployment](../utils/deploy-ci-dev-ab.sh) verifies the inactive slot and switches the proxy. The public demo is already live when the browser work begins.
2. Start `backend_e2e` from the deployed image. The browser reaches the same HTTPS hostname through a separate loopback vhost. That preserves origin, cookie and TLS behavior. The suite needs its own Postgres database and role, queue, upload volumes and MailHog. Demo refresh can run independently without deleting an in-flight test's media.
3. If enabled, [demo refresh](../utils/demo-refresh.sh) temporarily serves a maintenance notice and reseeds the public demo. The detached browser runner operates only on the separate fixture. The two flags are independent.
4. The runner verifies the image tag **before** wiping the fixture. A release version from `/api/version` can span several commits. Reseed before the browser check because a fresh database has no tables. Run `@deployment` for TLS, routing, manifests and the app shell, then the remaining suite only if that passes.

## Browser network on the deploy host

The frozen Bun install uses Docker's ordinary bridge. Playwright runs on a separate internal bridge with no default route. The bridge gives Chromium an online interface without exposing it to unrelated host interface changes. With only loopback, Chromium reports itself offline.

[The relay](../deploy/e2e/relay.mjs) forwards two connections through a private directory of Unix sockets. Only its host process shares the host network. It opens no TCP listeners. The browser container pins the dev hostname to its own loopback and reaches the host's fixture nginx and MailHog through the sockets. TLS terminates at nginx as usual. The host relay uses the running Compose MailHog service’s published port on `127.0.0.1`. A manual `MAILHOG_API_URL` must match that binding and the `/api/v2` path. The browser container always uses port 8025.

Before **each** phase the runner requests the marker from the [fixture vhost](../deploy/nginx/dev-e2e.conf.template) over verified HTTPS. A redirect, a missing marker or a normal demo page aborts the phase. If this fails, check that the fixture vhost was installed and the relay started. Keep the browser off the host network and retain certificate checks.

Run `deploy/e2e/test-relay.sh` with Docker and OpenSSL to check forwarding and rejection cases in disposable network namespaces. It needs no running app or deployment credentials.

## Safety

`demo:reseed` drops the tables. [The command](../backend/app/Console/DevCommands/DemoReseedCommand.php) checks environment, allowed URL, explicit opt-in, expected database against the live connection and a `demo_environment` sentinel. The sentinel distinguishes initialized fixtures from other databases. Both demo and test databases can have it and the same app URL, so neither replaces database isolation. It also deletes the local media files of the rows it drops; files in an S3 bucket stay. The test role must have no rights to the demo database. Production also prohibits destructive framework commands.

Cached configuration wins over an edited environment file. Recreate services and rebuild configuration before checking guards. Use `--initialize` only for a confirmed disposable database without a sentinel. It bypasses that specific guard. Never use it as a routine retry.

## Enabling it

1. Provision the isolated database and role. Configure the `E2E_DB_*` variables and host port settings from [the Compose example](../.env.example). Check actual grants. Set `DEMO_RESEED_ALLOWED` and `DEMO_RESEED_EXPECTED_DATABASE` deliberately for each target. Verify the test service overrides the demo settings and uses local media and MailHog.
2. Configure DNS and TLS for internal reports. Install the report vhost and maintenance cleanup timer with `utils/e2e-report-nginx.sh install`. Deploy once to create the fixture service and loopback vhost. The runner image uses the Playwright version resolved in the frontend lockfile.
3. Verify the image, role and database in the test container before a one-time `utils/e2e-run.sh --target=e2e --initialize --yes`. Enable `E2E_AFTER_DEPLOY=true` only after bootstrap. Configure `DEMO_REFRESH_ON_DEPLOY` separately if the public demo should be reset on deployment.

## Maintenance window

The public notice covers API requests too. An HTML 503 from the version endpoint during refresh is different from a JSON version response. Check the maintenance marker and seeder completion before diagnosing a bad slot. The refresh script has exit cleanup and the host timer removes stale markers. Do not remove a live marker in the middle of seeding.

## Reports and notification

A green deploy does not prove the detached suite ran. Match the report's commit SHA to the deployment. Check both deployment and suite reports. A nonblocking lock can skip a second run, and a failure inside a serial block can leave later tests unexecuted. Inspect failed, flaky, skipped and did-not-run counts separately. [Known issues](../frontend/e2e/known-issues.json) annotate the report and affect change alerts. They do not make a failing test pass.

For a missing result inspect the detached systemd unit, report index and skipped or aborted markers. Keep the `e2e` notification event separate from deployment success or failure. A fresh report for another commit cannot verify this release.
