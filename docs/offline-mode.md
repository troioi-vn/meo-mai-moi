# Offline care and sync

Open the app online first. A recent session can reopen cached pet data, record care and show pending changes before the server responds. Offline identity cannot establish current permissions, verification or ban status. The server rechecks them on reconnect. Clearing site data can lose unsynced work.

## What works offline

| Area | Durable work | Limits |
| --- | --- | --- |
| Pets | Create, edit, change status, delete and queue photos | Load species and categories first. City lookup and creation need a connection. |
| Weight and vaccination records | Create, edit and delete | Vaccination renewal and attachments need a connection. |
| Medical records | Create, edit, delete and queue photo uploads | Photo deletion needs a connection. |
| Habits | Change existing habits and check in by day | Simultaneous edits can conflict. |

Keep placement decisions, messages, invitations, account changes, group management, admin actions and notification registration online. They depend on current authority or another participant. Show the connectivity requirement at the action. Keep cached pet routes accessible even if an online-only child action is unavailable.

## Reads and session

Workbox precaches the shell, its static dependencies and locale chunks. A never-visited lazy route may still lack its code. [Query persistence](../frontend/src/lib/query-cache.ts) stores selected successful reads in IndexedDB for up to 24 hours, including My Pets, pet details and lookup data. Keep the allowlist explicit. The worker must never cache authenticated API JSON as a general fallback.

[Cached identity](../frontend/src/lib/auth-identity-cache.ts) is versioned and expires after 24 hours. Restore the right user's data before deciding to redirect to login. A startup connectivity blip can otherwise trap a returning user outside the cached app. Use the shared network status and TanStack online manager. Distinguish an unavailable server from a confirmed 401.

## Writes and sync

1. Store the intent durably in [operations](../frontend/src/offline/operations/) or the [media queue](../frontend/src/lib/media-upload-queue.ts) before claiming it was queued. TanStack mutations are not persisted.
2. Project pending operations onto cached reads. Inserts get temporary IDs, edits overlay server rows and deletes hide them. Keep list, detail, history and summaries consistent, including after refresh. Show that a local change still needs sync.
3. [Replay](../frontend/src/offline/sync/replay-pending-offline-operations.ts) runs on startup and reconnect. Pets precede weights, vaccinations, medical records, habit edits and habit days. Remap temporary pet IDs in dependent operations. Promote pending pet and medical photos only when their parent has a server ID. Persist that transition before discarding the local create.
4. Preserve the [idempotency key](api-integration.md#retrying-writes) across retries. Send the version the draft was based on. Replacing it with the freshest timestamp on reconnect would overwrite someone else's work. [OfflineVersionService](../backend/app/Services/Offline/OfflineVersionService.php) skips comparison for a missing or blank version. [Endpoint validation](api-integration.md#retrying-writes) can still require a version for a particular token or action. Timestamps with second precision can miss two edits within one second.
5. On success reconcile and invalidate affected reads. A missing target can satisfy a delete where the handler allows it. A missing edit target needs attention. Preserve failed drafts for action instead of showing success.

## Conflict recovery

Use **Settings → Sync** (`/settings/sync`) to inspect pending work, errored uploads and failed or conflicted operations. Temporary network errors and 425 can wait for retry. A validation failure needs correction. A 409 needs inspection of the server value and conflict code. Offer discard or supported keep-mine/use-server choices. Retry a corrected operation only in the intended account. Never silently overwrite a conflicting edit.

For a new operation test offline creation, cold restart, reconnect, replay after a lost response, stale edits and account switching. Test projected values before reconnect and the server's result afterwards. [Browser coverage](../frontend/e2e/offline-mode.spec.ts) needs the built worker. Offline exceptions can be hidden behind the connection-lost screen because the error reporter skips offline events. Capture Playwright `console` and `pageerror` events before reproducing.

## Privacy cleanup

On logout, account deletion, confirmed session loss or user switch, clear in-memory queries and [private offline state](../frontend/src/lib/authenticated-offline-cleanup.ts). This includes cached identity, persisted queries, operations, queued blobs, private media, ledger selection and scroll positions. Public assets can persist. Private media has a separate cache because signed URLs rotate. Never treat a cached image as proof of continuing access.

## PWA updates

The [worker configuration](../frontend/vite.config.ts) leaves activation to the app. An API version change or waiting worker marks an update pending. Apply on a pathname change or when the page hides. A query change alone is insufficient. Background activation also waits if the person typed on this page. Dirty forms, dialogs, in-flight writes, queued work and offline use can all block a reload. Recheck when the worker actually takes control because the user may have resumed editing.

A slow or failed silent update must preserve the working precache and retry later. A proven missing chunk is different. Online recovery can clear the obsolete precache before unregistering the worker, or the old controller may supply the same broken shell again. Bound retries per tab. Offline, preserve both the worker and its precache.

The installed start page `/build/index.html` must revalidate. Its hashed chunks can be immutable. [Asset archiving](../backend/scripts/archive-build-assets.sh) keeps older chunks available to open tabs across deploys. Public containers share the archive and refresh their own assets. The retention window runs from the last refresh. A build that never populated the archive cannot be recovered from it.

To reproduce, keep a persistent Chromium profile across two builds with different asset hashes. Open an unvisited lazy route on the old client. Inspect worker control and network responses. Browser routing mocks can miss worker-served requests. For launcher artwork see [installed app updates](android-twa.md#changing-artwork).
