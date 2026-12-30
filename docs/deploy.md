# Deployment and operations

For a local installation start with [development](development.md). Use `./utils/deploy.sh` for manual deploys. By default it preserves volumes and runs migrations. `--skip-build` reuses the image and cannot pick up source changes. `--fresh` destroys data and volumes. Do not use it for troubleshooting.

## Environment configuration

- [Root settings](../.env.example) feed Compose, build arguments, host bindings and proxy scripts. [Laravel settings](../backend/.env.example) control the runtime. Match the local database name and credentials to Compose. For shared PostgreSQL use `DB_SERVICE_MODE=external`, the configured shared network and the correct database host. Keep deployment-specific values private.
- Set public origins, the dedicated admin URL and stateful cookie domains consistently. On shared hosts bind slot, Reverb and admin ports to loopback. Terminate TLS at the edge. Restrict the admin vhost to private access and verify that the public app cannot serve admin or Livewire routes.
- The public app vhost proxies to the active container. A host document root or `try_files` rule can expose PHP source. Keep HTTPS forwarding, WebSocket upgrades and the [Telegram callback privacy checks](authentication.md#optional-browser-sign-in-with-openid-connect) intact.
- Rebuild after changing frontend settings such as Reverb, Umami, admin URL or web push keys. Browser build inputs are public. Recreate containers when changing injected environment variables and refresh cached Laravel config. Confirm the active database mail configuration separately in [notification settings](notifications.md).

## A/B deployments

The [dev](../utils/deploy-ci-dev-ab.sh) and [production](../utils/deploy-ci-prod-ab.sh) scripts run on the deployment host. CI checks out the pushed revision and authenticates to the registry for the pinned PHP runtime base. With a commit-specific `BACKEND_IMAGE` and `DEPLOY_USE_PREBUILT_IMAGE=false`, the host builds the application image locally. A prebuilt image must already contain the correct frontend configuration.

1. Inspect `./utils/dev-slot.sh status` or `./utils/prod-slot.sh status`. Build or pull the inactive slot. Keep the current service available. The deployment script runs migrations after startup. Both slots see the same database, so expand the schema before removing anything the old image reads.
2. Verify the inactive service on its own port before switching. Check the image tag as well as the version endpoint. Render, validate and reload nginx, then record the active slot. Verify the public shell, API and WebSocket traffic. The admin service has its own routing.
3. During overlap both supervisors can run scheduled tasks. Make effects idempotent. The previous slot stays available for `AB_OLD_SLOT_TTL_MINUTES` (normally 30). Zero stops it immediately and -1 keeps it running. Check slot status and storage compatibility before using the appropriate helper's `activate <slot>` to switch back. Changing the proxy cannot undo a migration.
4. On dev, check [the independent full browser report](e2e-ci.md) for the actual commit. A maintenance HTML 503 during demo refresh can temporarily mask the version endpoint.

## Releases

Use [release.sh](../utils/release.sh) with Git, authenticated GitHub CLI and Python 3.10+. Set `RELEASE_DEV_URL`, `RELEASE_PROD_URL` and `RELEASE_E2E_URL` to the site and report origins in private configuration. The Android wrapper has a [separate release](android-twa.md).

### Prepare and approve

1. Pause other merges into dev. Run `./utils/release.sh preflight` on clean, synced dev. `next` proposes `vYYYY.M.N` with an unpadded month and a counter starting at one. Confirm the version and edit the output of `notes` into the release notes file.
2. Run `./utils/release.sh bump "$NEW"`. It changes [version.php](../backend/config/version.php) on `release/bump-$NEW`, returns to dev and pushes only the bump branch. Open its PR into dev with T3, review and merge normally. Keep `X-App-Version` exposed in CORS.
3. Verify `push/test`, `push/deploy-dev`, the live dev version and `./utils/release.sh e2e "$DEV_SHA"` for the merged commit. Without a SHA, `e2e` pins origin/dev at startup. It waits up to `RELEASE_WAIT_TIMEOUT` seconds (default 1800) for the [full browser report](e2e-ci.md). Report all counts. A failed, flaky, missing or unexecuted test requires investigation. Any exception needs explicit acceptance of the specific shortfall and manual handling outside automated recovery.
4. Open the dev → main PR titled `Release $NEW` with the exact notes as its body. Run `./utils/release.sh status "$NEW" "$PR_NUMBER"`. Check the head again if dev advances. **Merging deploys production.** Obtain explicit approval for this release, confirm the required `ci/woodpecker/pr/test` passed on that head and use T3 to create a merge commit.

### Recover and publish

After an interruption, start with `./utils/release.sh status`. It reads remote refs, pending bump branches, open release PRs from this repository’s dev branch and the PR associated with main when there is no open release. Use `status NEW PR` to disambiguate. Both forms are read-only. The release PR head identifies the dev pipeline and its archived report even when another dev commit has the same version. Once dev advances, its live version is informational. An outage there does not block publication of the earlier release.

Use the following **only for an explicitly approved, merged release**. The first command needs the original notes file and a one-line `RELEASE_TITLE` beginning with the version. Once an annotated tag exists, use the second form to recover its title and notes.

```bash
./utils/release.sh resume "$NEW" "$PR_NUMBER" "$NOTES" --approved
./utils/release.sh resume "$NEW" "$PR_NUMBER" --approved
```

`resume` checks once. If CI or deployment is pending, check status again later. It requires the tested tree on the exact main merge, successful test and deploy workflows, and both the production `/api/version` body and `X-App-Version`. It can create the missing annotated tag, push a matching local tag and publish a missing GitHub Release. It verifies existing publication and never merges, retries CI, moves tags or edits releases. Stop on conflicting evidence, a draft, a newer main or a failure to read required release evidence. Run `python3 -B utils/test_release.py` for the offline recovery tests.

## Volume safety and debugging

A deploy rollback point records source state. Database and upload backups live outside the repository. Verify restore coverage before changing schema or storage. Check both a fresh database from [the PostgreSQL schema](../backend/database/schema/pgsql-schema.sql) and migration from the previous version. A schema dump made in a container stays inside it until copied back. Never prune historical migrations before verifying the replacement against a disposable database.

If data appears missing, stop writes and confirm the Compose project, live database and actual volume mount. Compare `.db_volume_fingerprint`, deployment snapshots and `.deploy/volume-deletions.log` before considering recovery. An empty database prompt can mean the wrong project or database. Do not suppress it or seed over unexplained missing data. A healthy Postgres service with a backend stuck on `pg_isready` can indicate broken Docker networking. Check DNS, network membership and daemon health before touching the volume.

## Admin operations

Use the active backend service for Artisan commands. Start with `php artisan errors:report --json`, request logs by user, route, status and time, and immutable token revocation audits. Check worker, scheduler and Reverb health separately. Fix the cause before retrying a failed job and confirm it is safe to replay. Queue actions require `super_admin`. Translation failures can be retried in Filament without editing stored content.

Use the dedicated moderation actions for placement transitions, membership changes and invitation revocation. Direct status edits skip relationship updates, sibling responses, notifications or last-member protections. Expired or consumed invitations are audit history. Keep raw tokens out of support records.

## Private health media

The API issues short-lived signed links for medical, vaccination and deleted pet photos and for chat images. Rotating `APP_KEY` invalidates outstanding links. Re-read the authorized API resource to renew them. A chat link also requires a live message referencing the key. A client can retain bytes already cached. Ledger receipts stream through an authorized endpoint. A random public UUID alone provides no access control.

For legacy storage, disable web fallback first. In the active image inspect `media:make-private`, `chat-images:make-private` and `media:move-to-uuid-paths` with `--dry-run` before any writes. Finish privacy moves successfully before changing paths or an interrupted public copy can be missed. Verify old public URLs return 404, including through the external media host. Older images that understand only numeric paths or public chat URLs cannot serve the migrated data. Plan to roll forward.

## Image metadata

Uploaded JPEG, PNG, GIF and WebP files are stored without EXIF, XMP, IPTC, comments or data appended after the image. The picture is not re-encoded; orientation and colour profile stay. `App\Support\Media\MetadataStrippingFileAdder` does this for every media library upload, and chat images are redrawn as new JPEGs. Receipt PDFs are stored as sent. The optimizers in `config/media-library.php` run on conversions only and are not installed in the runtime image, so do not count on their `--strip-all`.

`media:strip-metadata` does the same to files already on the `public` and `private` disks, including files no media row points at. Back up both buckets or volumes to private storage, run it with `--dry-run`, then for real, then with `--dry-run` again: "With metadata" should be 0. It replaces a file only after checking that the picture is unchanged (for an animation, its first frame), and it can be interrupted and re-run. A file it cannot parse or decode, such as an animated WebP, is listed, left as it was and counted under "Failed"; the run goes on and exits with an error. Look at those by hand. On local disks run it as `www-data`, or the rewritten files end up owned by root. Public URLs of changed originals get a new `?v=`; browsers may keep the copy at the old URL for up to 30 days. The backup still has the metadata, so delete it once the result is verified.

## Media storage on S3

Uploads live on two Laravel disks: `public` (pet, helper and avatar photos)
and `private` (finance receipts, chat images, and medical, vaccination and
deleted pet photos, served through signed `/media/...` links; see
`backend/app/Support/Media/PrivateMedia.php`). By default both are local
directories, on the `uploads_data` and `private_uploads_data` volumes. With
`MEDIA_STORAGE_DRIVER=s3` in `backend/.env` the same two disk names point at two
buckets instead. Nothing else changes:

- the `media.disk` column keeps saying `public`, so existing rows need no data
  migration, only a copy of the files
- public URLs keep the shape `APP_URL/storage/<path>`; set `MEDIA_PUBLIC_URL`
  to override
- the `private` bucket is never exposed; receipts stream through the API
- the e2e stack (`backend_e2e`) is pinned to the local disk, so the suite's wipe
  cannot touch the demo's bucket

Serving `/storage` then becomes the edge proxy's job. Set `MEDIA_WEB_UPSTREAM`
(the S3 web endpoint, e.g. Garage's port 3902) and `MEDIA_WEB_BUCKET` in the
root `.env`, and the next slot switch renders a `/storage/` location into the
host vhost (`deploy/nginx/media-storage.location.template`). A key the bucket
does not have is a `404`.

### Own media host

Give uploads their own host, e.g. `storage.example.com`. Uploads are
untrusted content; on a separate origin they cannot reach the app's host-only
cookies or browser storage, and the vhost never changes on slot switches.

1. DNS for the host, pointing at the edge server
2. a certificate:
   `sudo certbot certonly --webroot -w /var/www/certbot -d storage.example.com`
   (needs a port-80 server block for the host that serves
   `/.well-known/acme-challenge/` from `/var/www/certbot` until the vhost exists)
3. `MEDIA_WEB_HOST=storage.example.com` in the root `.env`, next to
   `MEDIA_WEB_UPSTREAM` and `MEDIA_WEB_BUCKET`, then render the vhost:
   `utils/nginx-media-vhost.sh .env | sudo tee /etc/nginx/conf.d/storage.example.com.conf`,
   `sudo nginx -t && sudo systemctl reload nginx`. Re-run only when
   `deploy/nginx/media-storage.vhost.template` changes.
4. `MEDIA_PUBLIC_URL=https://storage.example.com` in `backend/.env` and deploy.
   From that slot switch on, `/storage/<path>` on the app host is a `301` to
   `https://storage.example.com/<path>`, so links already handed out keep working

The frontend's service worker caches media from `/storage/` and from any host
whose name starts with `storage.`.

### Fallback

`MEDIA_WEB_FALLBACK=1` in the root `.env` sends those `404`s to the app
container instead, which still serves the old volume. It is a migration aid
only, and off by default for a reason: deleting a file after the switch removes
it from the bucket, not from the volume, so with the fallback on a deleted
photo stays public at its old URL. Turn it off again once the files are moved;
the change takes effect at the next slot switch. It cannot be combined with
`MEDIA_WEB_HOST`.

### Moving files

Moving an existing deployment:

1. create the two buckets and a key with read/write on both; enable website
   access (public read) on the media bucket only
2. note the time, then copy each volume into its bucket, preserving paths:
   `uploads_data` into the media bucket and `private_uploads_data` into the
   private one, e.g. `rclone copy /var/lib/docker/volumes/<project>_uploads_data/_data :s3:<bucket>`
3. set the `backend/.env` and root `.env` values above and deploy
4. right away, copy both volumes again, but only files newer than step 2
   (`rclone copy -v --max-age 2h ...`, sized to cover since step 2): uploads
   made before the switch. Until it finishes, those last uploads are `404`.
5. verify a few `/storage/...` URLs return `200` from the bucket, and a health
   photo and a receipt still open in the app

The age filter in step 4 narrows the gap but does not close it. An
unrestricted second copy would bring back every file deleted from the bucket
since the switch. The filtered one can still bring back a photo uploaded after
step 2 and deleted before step 4, because its volume copy is recent. Only
stopping uploads and deletions from step 2 through step 4 closes the gap. Without
that, check what step 4 copied (`-v` lists it): a media library path starts
with the media id (`{id}/`) or, for rows whose `path_scheme` is `uuid`, with
the media uuid. Look each directory up by `media.id` or `media.uuid`
accordingly, and delete from the bucket only files whose row is gone.

To go back, pause writes and reconcile newer uploads and deletions from the bucket with the volumes. Unset `MEDIA_STORAGE_DRIVER`, `MEDIA_PUBLIC_URL` and the `MEDIA_WEB_*` values. Redeploy and verify both disks before resuming traffic.
