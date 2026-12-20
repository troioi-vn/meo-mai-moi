# Authentication (Fortify + Jetstream)

This document describes how authentication works after migrating from the custom system to Laravel Fortify and Jetstream, and how it integrates with the React SPA via Sanctum.

## Overview

- Identity provider: Laravel Fortify (backed by Jetstream config)
- Session auth: Sanctum stateful cookies for SPA flows
- Token auth: Sanctum Personal Access Tokens for programmatic access
- Email verification: Required by default, standard Fortify flow plus an API verification route for SPA usage

## Core Endpoints

All Fortify routes are registered under the web middleware group. Your React SPA communicates via Sanctum with stateful cookies.

- POST /login — Fortify login
- POST /logout — Fortify logout
- POST /register — Fortify registration
- POST /forgot-password — Fortify request reset link
- POST /reset-password — Fortify perform reset
- GET /email/verify — Verification notice page (HTML)
- POST /email/verification-notification — Resend verification (throttled)

Additional endpoints added for SPA support:

- GET /api/email/verify/{id}/{hash} — Signed link; redirects browsers to the SPA and returns the JSON envelope to JSON clients.
  - Name: api.verification.verify
  - Middleware: signed, throttle:6,1
- GET /api/email/verification-status — envelope data: { verified: boolean, email: string }
- POST /api/demo/login-token — Issues a short-lived, single-use token for the configured demo user.
- GET /demo/login?token=... — Consumes the token, logs the demo user into the web session, regenerates the session, and redirects to `/`.

Notes:

- Standard Fortify verify endpoint (/email/verify/{id}/{hash}) returns HTML and performs redirects. The API variant exists to simplify SPA and tests.

## Sanctum Flows (React SPA)

1. CSRF bootstrap

- GET /sanctum/csrf-cookie (withCredentials: true)

2. Login

- POST /login (withCredentials: true)
- Sanctum issues an XSRF-TOKEN + laravel_session cookie for the SPA's origin
- After a successful login, the frontend immediately requests `GET /sanctum/csrf-cookie` again.
  This re-primes the browser with the fresh XSRF cookie that belongs to the
  regenerated authenticated session, so any write request fired right after
  login does not accidentally use a stale pre-login token.
  If that second CSRF refresh fails, the SPA keeps the login successful and
  only logs a warning, because the authentication itself already succeeded.

3. Authenticated requests

- Include credentials (withCredentials) and XSRF header automatically via axios (if configured)

4. Logout

- POST /logout (withCredentials: true)

5. Email verification

- After registration or login of an unverified user, the SPA should show a verification prompt
- Use GET /api/email/verification-status to poll or reflect verification
- When clicking the verification link (from email), the route can be:
  - Web: /email/verify/{id}/{hash} → redirects/HTML
  - API: /api/email/verify/{id}/{hash} (recommended for SPA) → an HTML request redirects to `<frontend>/email/verify?status=success` (or `already_verified`); a JSON request gets 200 `{ success: true, data: { message, verified: true } }`

6. Frontend Auth Bootstrap and Recovery

The React SPA treats authentication as an explicit state machine, not as
`user === null` versus `user !== null`.

Frontend auth state lives in `frontend/src/contexts/auth-context.ts`:

- `unknown` — startup session check has not resolved yet.
- `recovering` — the browser has a remembered authenticated identity and the
  app is retrying after a transient bootstrap failure.
- `authenticated` — the current user is known, either from `GET /users/me` or
  from a still-valid cached user while the server is unreachable.
- `anonymous` — the app has confirmed there is no authenticated session.

Important behavior:

- Login, register, private routes, and the home route must check `isLoading`
  before showing anonymous UI. `isLoading` is true for both `unknown` and
  `recovering`.
- During application initialization, transient bootstrap failures are handled
  without immediately showing anonymous UI. If a cached user is available, the
  app hydrates `authenticated` from that cache and revalidates silently in the
  background. If only older recovery hints exist, the app uses the 15-second
  `recovering` window to avoid a login/register flash while the browser session
  is restored.
- Recovery only starts if the browser has a remembered authenticated user
  identity, cached user, or persisted authenticated query cache hint. Real
  guests should settle to `anonymous` without an artificial delay.
- During the recovery window, `pageshow`, `visibilitychange`, `focus`, `online`,
  and a short timer trigger silent retries of `GET /users/me`.
- Transport/session error classification lives in
  `frontend/src/api/auth-errors.ts`. Auth bootstrap treats Axios no-response
  errors, `408`, `419`, `425`, `429`, and `5xx` responses as transient. A
  confirmed `401` has separate handling: the app re-primes CSRF once and retries
  before clearing auth state. Cached auth is never used to mask a confirmed
  expired server session.
- That clear runs only when the browser may hold a user's data: a session this
  run, a cached identity or user, or a persisted authenticated query cache. A
  real guest's `401` only settles the status to `anonymous`. Wiping the query
  client there would also drop the public queries the page is fetching.
  Explicit logout and account deletion always clear.
- Bootstrap and global 401 recovery logic live in
  `frontend/src/hooks/use-auth-bootstrap.ts`; recovery-window helpers live in
  `frontend/src/lib/auth-recovery.ts`.
- The frontend stores the last known user in localStorage under
  `meo-cached-auth-user` as `{ v, user, cachedAt }`. Version `1` records expire
  after 24 hours, matching the persisted React Query cache policy. The older
  `meo-active-auth-user-id` key is still written as an identity boundary and as
  a legacy fallback.
- A cache-derived session is exposed through `useAuth().isSessionFromCache`.
  It behaves like an authenticated session for offline routing, but reconnect,
  focus, pageshow, and auth-refresh events still owe a server revalidation. A
  successful `/users/me` response promotes the session back to server-confirmed;
  a confirmed `401` clears the cached user, identity key, and offline query
  cache.
- Legacy installs may have only `meo-active-auth-user-id`, not a full cached
  user. In that case the frontend can build a minimal `{ id, name: '', email: ''
}` user so pet routes remain reachable offline. That fallback cannot know
  ban or email-verification state, so those gates are only exact offline after a
  full cached user has been written by a newer build.
- `AuthProvider` is the current-user source of truth. UI such as
  `AdminPanelLink` reads admin access from `useAuth().user` instead of issuing
  its own `/users/me` request.
- The SPA treats a changed authenticated user ID as an identity boundary. If
  `GET /users/me` resolves to a different user than the last persisted session,
  it clears offline React Query data before rendering user-scoped screens.
- This matters for impersonation: persisted offline caches such as `my-pets`
  must never survive a switch from the admin identity to the impersonated user.
- The backend Sanctum session integrity middleware also treats impersonation as
  an explicit identity switch. If the session still contains the impersonator's
  `password_hash_web` marker, the middleware clears that stale value and
  refreshes it for the impersonated user instead of forcing a logout.

## Middleware

- EnsureEmailIsVerified (API):
  - For API routes that require verified users, this middleware checks the bearer token or sanctum session user and returns 403 JSON if unverified.

// ForceWebGuard previously ensured the web guard on web routes; with SPA-only UI and Fortify, it is not required for core flows.

## Email Verification Behavior

- Fortify starts a session on registration. Until verification, a user with a password can change it and delete their account from Settings → Account. The app uses the profile’s `has_password` flag and waits for verification before fetching or managing provider connections.
- SPA gets a clean JSON response with messaging and can show a "Verify your email" prompt
- Registration and resend include the local destination in the signed email link. In a signed-out browser or the same account, the verification route signs in the email owner and adds `verified=1` before any fragment. If another account is already signed in, verification confirms the address and leaves that session alone. A standalone message asks the person to refresh the original tab or Mini App. It shows no account details and never opens the destination in the other session.
- Resend endpoint is throttled and follows Fortify defaults

## Password Reset & Change

- Fortify's forgot-password and reset-password endpoints are used
- CustomPasswordReset mailable integrates with EmailConfiguration/EmailLog
- Tests avoid logging to EmailLog when no active configuration is present
- Logged-in users change their password from the React SPA via the **Settings → Account** tab
  - Choose **Ways to sign in → Email and password → Manage → Change password**
  - The modal uses the same backend `changePassword` flow as the legacy account page
  - On success, the user is logged out and redirected to `/login` for security

## Ways to sign in

After verification, **Settings → Account** shows the three ways back to the same pets. The signed-in browser reads `GET /api/sign-in/methods`. A verified contact address without a password can receive a password setup link through Fortify. Removing the password keeps the address. A generated Telegram address never qualifies for password setup or as a backup. The profile field `has_password` only reports whether a hash exists.

For a Telegram-first account, **Add email** sends one link. `POST /api/sign-in/email` stores a pending address for an hour. Sending again replaces the previous link, including when correcting an address. `DELETE /api/sign-in/email` cancels it. Neither operation changes access or the current address. The link opens the password form with a secret in its URL fragment. `POST /api/sign-in/email/complete` consumes it, checks address availability again and saves the verified address and password together. A browser signed into a different account cannot complete it. A signed-out browser shows confirmation and a link to sign in. Opening the link in the original session returns to Account. The existing passwordless Telegram session stays usable in either case.

Both the Fortify profile form and `PUT /api/users/me` allow corrections to an unverified contact email. Changing only capitalization preserves the stored address and verification status. Neither route can replace a verified address or bypass Telegram email setup.

### Connecting providers

1. Start from the account that owns the pets. `POST /api/sign-in/request` creates a five-minute request for one provider, action, account and browser session. Starting again replaces the previous request.
2. Choose Google in a separate browser tab. Telegram Mini Apps use the SDK to open the external browser. The Google callback records the verified identity without signing the browser in. For Telegram, start the private bot using the request link, or use signed Mini App data through `POST /api/telegram/link-miniapp`.
3. Return to the original tab or Mini App. Review the provider identity and Meo Mai Moi account before confirming. The screen checks on focus and every three seconds while waiting. `POST /api/sign-in/confirm` checks ownership again and consumes the confirmation. `DELETE /api/sign-in/request` cancels it. Neither conflicts nor expiry move pets or change either account. If bot confirmation times out, try again or open **Settings → Support**. After changing the webhook secret, administrators must register the webhook again as described in [Telegram notifications](./notifications.md#telegram-notifications).

Google sign-in uses the provider ID. Google and contact addresses may differ. Older connections show **Connected** until the next verified Google sign-in supplies the address. To resolve a conflict, sign in to the other account separately, add a backup there and disconnect the provider there first.

Removing a method requires a fresh password or fresh provider proof from a different usable method. Deletion accepts a connected provider with a separate deletion confirmation, or the existing password flow. Provider proofs cannot be reused for another action. These management endpoints reject personal access tokens.

## Tokens (Programmatic Access)

- Use Sanctum Personal Access Tokens when the client can't use cookies (CLI/mobile)
- API routes protected by auth:sanctum will accept either a session-authenticated user or a bearer token from a PersonalAccessToken

## Public Demo Login

The app supports a promo-site-to-demo iframe login flow without exposing reusable credentials in frontend code.

- `POST /api/demo/login-token` returns `{ token, login_url, expires_at }` in the standard API envelope.
- Tokens are opaque, cache-backed, single-use, and expire after `DEMO_LOGIN_TOKEN_TTL_SECONDS` (default: 120 seconds).
- `GET /api/demo/login?token=...` consumes the token, authenticates the configured demo user with the normal `web` guard, regenerates the session, and redirects to `DEMO_LOGIN_REDIRECT_PATH` (default: `/`). The callback deliberately stays under `/api` so historical service workers do not rewrite it to the SPA fallback; `/demo/login` remains as a compatibility alias.
- The demo user is resolved by `DEMO_USER_EMAIL`, not by a hard-coded database ID.
- If the demo user is missing, token issuance returns `503 Demo is currently unavailable.`
- Production throttles for the live demo are intentionally higher than standard auth flows: `POST /api/demo/login-token` is `50/min`, `GET /api/demo/login` is `100/min`, the shared authenticated demo session bucket is `300/min`, and public listing endpoints such as `GET /pets/placement-requests` use the `public-api` limiter at `150/min`.
- Route-specific write throttles use named limiters keyed by both the route URI and
  authenticated actor. Minute-write limits and message
  limits therefore cannot share counters or extend one another's reset windows.
  Development minute-write limits are relaxed for smoke testing; production limits
  remain endpoint-specific.

Operational notes:

- This flow is designed for same-parent-domain deployments such as `project.meo-mai-moi.com` embedding `dev.meo-mai-moi.com`.
- Start with host-only session cookies for the demo app. Only broaden `SESSION_DOMAIN` if you confirm you truly need cross-subdomain cookie sharing.
- If your iframe context needs it in real browsers, set `SESSION_SAME_SITE=none` and `SESSION_SECURE_COOKIE=true`.
- The token is still a bearer capability while it exists, so keep TTL short and avoid logging full URLs in observability tooling when possible.

## Testing Notes

- Tests run against PostgreSQL; SQLite is not supported
- Email verification tests use the API verify route (api.verification.verify) for stable JSON responses
- For SPA-style tests, ensure sanctum/csrf-cookie is requested prior to login to establish CSRF state

## Environment and SPA routing

- `FRONTEND_URL` must point to your SPA origin (e.g., `https://app.example.com` or `http://localhost:5173`).
- `SANCTUM_STATEFUL_DOMAINS` must include the SPA host (no scheme, include port for non-443), e.g., `localhost:5173,localhost` or `app.example.com,app.example.com:443`.
- `SESSION_DOMAIN` should be the parent domain (e.g., `.example.com`) when sharing cookies across subdomains; set `SESSION_SECURE_COOKIE=true` in HTTPS environments.
- Demo login variables:
  - `DEMO_USER_EMAIL`
  - `DEMO_USER_NAME`
  - `DEMO_USER_PASSWORD`
  - `DEMO_LOGIN_TOKEN_TTL_SECONDS`
  - `DEMO_LOGIN_REDIRECT_PATH`
- Google OAuth variables:
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_REDIRECT_URI` — e.g. `https://dev.meo-mai-moi.com/auth/google/callback`
- SPA entry routes:
  - When `FRONTEND_URL` is same-origin as the backend, GET `/login` and `/register` serve the SPA index so the React router renders those pages.
  - When `FRONTEND_URL` is different-origin, those paths 302 redirect to the SPA.
- Password reset web route (`/reset-password/{token}?email=...`) always redirects to `${FRONTEND_URL}/password/reset/...` with a robust fallback to `env('FRONTEND_URL')` (or `http://localhost:5173` in dev).
- Email pre-check endpoint: `POST /api/check-email` returns `{ exists: boolean }` and is throttled and audit-logged.

## Google OAuth login

- Backend
  - Routes: `GET /auth/google/redirect` (stores optional `redirect` param for SPA-safe relative redirects) and `GET /auth/google/callback`.
  - Returning users sign in by Google ID. A verified Google address can confirm the same address on that account. A different contact address stays unverified. New users need a verified Google address and start without a password.
  - Avatar handling: Google avatar URLs are validated (HTTPS, Google-hosted domains only), downloaded with a 5MB size limit, and stored via Spatie MediaLibrary. Only known image types (PNG, GIF, WebP, JPEG) are accepted; unknown types are rejected.
  - When the Google ID is new but the verified Google address already exists (ignoring case), the callback returns to `/login?error=email_exists` with the original destination. The form asks the person to use their existing sign-in method. Neither the Google ID nor the tokens on the existing account change.
  - Missing and unverified addresses produce `missing_email` and `email_not_verified` and other OAuth errors produce `oauth_failed`. The retry retains the original local destination.
- Frontend
  - Login and registration both offer **Continue with Google** and **Continue with Telegram**. Switching forms keeps the destination, including query parameters and fragments. The client and server reject external URLs, backslashes, control characters, traversal and encoded variants. Provider callbacks and API routes cannot be destinations.
  - On return, `LoginPage` surfaces query errors (`email_exists`, `oauth_failed`, `missing_email`) in the form error banner.
- Environment
  - Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` in both `.env` and `.env.docker.example` (redirect URL must match the Google console configuration).

## Telegram authentication

### Optional browser sign-in with OpenID Connect

**Leave this off in production until real-device checks pass.** The default is the private bot. With the flag on, **Continue with Telegram** and **Connect Telegram** open Telegram authorization in the current browser tab. Signed Mini App launches still use the SDK. Removal and deletion still use their existing proofs.

1. Set up the [user bot and authenticated webhook](./notifications.md#telegram-notifications) first. Check bot sign-in on the test environment. Use a separate test bot and accounts.
2. In [BotFather](https://t.me/BotFather), select that bot → **Login Widget**. Add the exact HTTPS callback URL formed by appending `/auth/telegram/callback` to the public `APP_URL`. Keep **Advanced** on RS256. Keep the browser on the same origin with a Secure, SameSite=Lax session cookie. All instances must share the session and atomic cache stores.
3. On the test deployment, put `TELEGRAM_OIDC_CLIENT_ID`, `TELEGRAM_OIDC_CLIENT_SECRET`, `TELEGRAM_OIDC_ENABLED=true` and `APP_DEBUG=false` in a private `.env.telegram-oidc` file at the Compose project root (mode 0600). Keep these credentials separate from the bot token and out of the shared backend env. Both public slots load this optional file when created. Admin and E2E do not. Recreate the target slot before switching traffic. With the file absent, the default is the bot.
4. Check that public settings report `telegram_oidc_enabled` and that the existing browser buttons open Telegram. The authorization code flow uses S256 PKCE, a single-use state bound to the browser and purpose, and a nonce. A new attempt replaces the previous one. The callback has five minutes. Connecting also requires the initiating account and its pending confirmation request. A callback alone cannot connect an account.

Before using real credentials, verify callback privacy. Both public nginx templates and the app container omit query strings and referrers from access logs. The public proxy strips a Telegram callback referrer before forwarding a follow-up request to the app. It suppresses nginx error logs for these requests and the callback itself because upstream errors include the original URL and referrer. The container also suppresses errors on the callback route. Check the HTTP status in the access logs. PHP-FPM records the script path. Run `./utils/test-telegram-proxy.sh` after a local build, then repeat with a dummy code, state and referring URL through the deployed proxy. Verify that none reach the logs or collector. Never log credentials or tokens.

The server uses only `openid profile`. It exchanges the code with HTTP Basic authentication and validates the ID token against [Telegram’s keys](https://oauth.telegram.org/.well-known/jwks.json). It checks RS256, issuer, a single audience matching the client ID, authorized party when present, subject, nonce and timestamps. There is no UserInfo call. The [Telegram guide](https://core.telegram.org/bots/telegram-login#openid-connect) shows a profile `id` distinct from `sub`. The [discovery document](https://oauth.telegram.org/.well-known/openid-configuration) omits `id` from its claims list. Only the signed positive Telegram profile ID can identify a bot or Mini App user. A missing ID, missing nonce, unsupported token format or failed check sends the person back to the bot. Keep the flag off if the provider cannot meet these checks.

#### Before enabling for users

Repeat on desktop, iOS Safari and Android Chrome with the Telegram app installed. Record pass or fail without saving credentials or tokens.

- Start with a test account that owns pets in the Mini App. From a pet or invitation link with a query and fragment, sign in from the browser. Check the original tab, destination, user ID, pets and muted preferences. Compare the signed profile ID with the bot and Mini App ID.
- With an unknown Telegram account, cancel at the first question and verify that no user exists. Try existing-account sign-in with email and Google separately. Review both identities before linking. Try explicit creation with another test identity. Verify that no private delivery address appears until the person starts the bot.
- Connect from Account, cancel, retry and confirm. Try an identity linked elsewhere. Change browser sessions, wait past expiry, replay a return and start a second attempt in another tab. Check that conflicting or stale attempts cannot switch accounts, create a user or link anything. Disconnect using a backup method and verify that old proofs fail.
- Cancel at Telegram and use the bot retry for both sign-in and connection. Confirm that a signed Mini App launch still works. Check that the consent screen requests neither a phone number nor messaging access.

**Rollback** by setting `TELEGRAM_OIDC_ENABLED=false` in the slot env file and recreating the public containers in deployment order. A restart alone keeps the old environment. Check both buttons and a callback started before rollback. They should offer the bot. No account migration, disconnection or change to notification switches is needed.

### Returning through the bot

By default, the Telegram buttons on the login and registration pages use `POST /api/auth/telegram/handshake`. The response includes a bot link with a five-minute `hs_` nonce. It carries a locale and an optional relative destination. Opening an expired handshake prompts the person to start over.

The bot handles `/start`, `/start login` and valid handshakes only when the webhook secret is configured and verified. The sender must match the private chat, including on button callbacks. The bot welcomes returning users back. Both returning users and people who create an account get two ways to open the app.

- The browser button opens `/auth/telegram/return` with a single-use token valid for five minutes. An authenticated user can also request a one-minute browser handoff with `POST /api/telegram/handoff`. Both links sign in a browser unless it already holds a different account. In that case the link is consumed, the current session stays open, and Account explains how to sign out and request a new link in Telegram.
- The Mini App button opens the destination without a login token. The app waits for the Telegram SDK and sends signed `init_data` to `POST /api/auth/telegram/miniapp`. Only the signed user identifies the person. The chat the app opened in may belong to a group. A payload is usable once per purpose within ten minutes. Signing out disables automatic sign-in for that browser session.

Bot messages use the account locale, then handshake locale, cached chat language, Telegram client language and app default, in that order. Configure the user bot and webhook as described in [Telegram notifications](./notifications.md#telegram-notifications).

### First Telegram visit

An unknown identity sees **Have you used Meo Mai Moi before?** in the private bot or in the Mini App. No account is created at this point. The two bot buttons share a single-use, five-minute request.

- **Create an account** uses a private bot callback or a session-bound browser or Mini App choice. The server checks ownership again before creating a Telegram-only account. No email is required.
- **Use my existing account** in the bot opens the Mini App directly at sign-in. The signed Telegram ID must match the bot request. If the Mini App already has a Meo session, it keeps that session and asks the person to confirm both identities before linking. The Mini App loads the Telegram SDK before routing a launch with `tgWebAppData`. A direct launch asks the same question only if the identity is unknown.

`POST /api/auth/telegram/miniapp` returns an onboarding token for an unknown visitor. `POST /api/auth/telegram/onboarding` handles the choice, status, confirmation, cancellation and return from Google. The request lasts five minutes. The user signs in with a password or chooses Google in the external browser. This Google flow requires a known Google ID, including on retries. It never registers a Google user. If the handoff expires before Google opens, during the callback or on return to the Mini App, the only retry starts a fresh Telegram request with the original local destination.

If the browser loses its session or starts another Google flow, the old callback cannot sign in or link an account. A server-authenticated marker in Google’s OAuth state lets the browser offer a fresh Telegram start. The server keeps the original local destination for 15 minutes, then offers the same restart without a destination. The 2,048-byte limit applies to the destination before it is encoded into a login or confirmation URL.

After signing in and verifying your email if necessary, review the Telegram username and ID alongside the Meo Mai Moi account and choose **Connect Telegram**. Confirmation checks the session, account and provider again. Cancellation or expiry leaves the methods unchanged. When a visit started in the bot, confirmation also sends the browser and Mini App buttons for the original destination, using the linked account’s language first. Google users confirm in the external browser. On return, the initiating Mini App can resume once within a minute if the same Telegram ID still belongs to that account. If it expires, reopen the Mini App for a fresh signed launch.

Choosing **Use another email** waits for sign-out and preserves the destination. If sign-out fails, the verification prompt stays open for another attempt. Regular registration returns to the registration form. An existing-account Telegram visit starts again through Telegram because signing out invalidates the session that held the pending request.

### Resolving existing accounts

All three entry points use `TelegramIdentityService` and `TelegramUserAuthService`. A linked Telegram user ID identifies the account. If a previous Mini App launch saved a group chat, browser sign-in leaves delivery disabled. A private bot start or signed Mini App launch with the matching ID can supply the private chat, provided no other account claims it. A unique private chat on an older account can fill in a missing ID only if there is no recorded disconnect. A lone verified `telegram_{id}@telegram.meo-mai-moi.local` placeholder can recover a legacy Telegram-only account without a password or Google ID if there is no recorded disconnect. An active provider ID takes precedence over an orphaned placeholder left by an earlier transfer.

Onboarding returns HTTP 409 with `data.reason` set to `invalid_token` for an invalid or expired handoff or `conflict` for an identity conflict. A conflict discards the linking proof. Guests can return to normal sign-in. Signed-in visitors can continue to their original destination without connecting Telegram or sign out to use another account.

Conflicting ID and chat claims, ambiguous legacy matches and attempts to replace another link stop with a localized message. The Mini App returns HTTP 409. Pets and account data stay where they are. Only an unknown identity can create a new Telegram-first account with a generated, verified address and no password.

### Connecting and disconnecting

**Settings → Account → Ways to sign in** offers [Connect Telegram](./notifications.md#user-linking-flow). Connecting requires a signed-in session and a private bot start with a valid settings link, signed Mini App data or a verified browser proof. Sign-in and linking leave alert preferences alone.

A user or administrator can disconnect Telegram only if the account has a Google ID or a verified real email with a password. The server checks again when processing the request. Both disconnect paths cancel pending Telegram confirmations and clear the Telegram profile and delivery address in one transaction. The `telegram_disconnects` table records the Telegram ID and time so old proofs and browser links cannot restore access, even after reconnection. A disconnected identity needs a fresh connection from Settings before it can sign in again. An account with only a leftover private chat shows **Connect Telegram** so its owner can sign in another way and explicitly reconnect.
