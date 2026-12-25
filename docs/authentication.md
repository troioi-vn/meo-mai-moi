# Authentication and account recovery

## Browser session

[AuthProvider](../frontend/src/contexts/AuthContext.tsx) uses Fortify and stateful Sanctum cookies. Start with `GET /sanctum/csrf-cookie`, send credentials and the XSRF header to `POST /login` or `POST /register`, and refresh CSRF after login rotates the session. [Bootstrap](../frontend/src/hooks/use-auth-bootstrap.ts) reads `GET /api/users/me`. Use `POST /logout` to end the session. Explicit logout also suppresses immediate Telegram auto-login. See [offline identity and cleanup](offline-mode.md) and [external tokens](api-integration.md).

For a separate frontend, set `FRONTEND_URL` to its origin and include its host and port without a scheme in `SANCTUM_STATEFUL_DOMAINS`. Check credentialed CORS and cookie scope when debugging 401 or 419 responses. Prefer host-only cookies unless subdomains must share a session.

## Email verification and password reset

Registration starts a session before verification. Most pet and care routes require a verified email. Profile access, password changes and account deletion have separate checks so a person can still manage an unverified account. The SPA resends via `POST /api/email/verification-notification` and checks `GET /api/email/verification-status`.

The [notification](../backend/app/Notifications/VerifyEmail.php) signs the **web** route `/email/verify/{id}/{hash}`. The [web controller](../backend/app/Http/Controllers/EmailVerification/VerifyEmailWebController.php) checks the current address and signature. In a signed-out browser or the same account it signs in the owner and marks the sanitized local destination with `verified=1` before the fragment. If another account is open, it verifies the address but keeps that session and shows a neutral return message. Never navigate the other account to the original destination.

The [API verification route](../backend/app/Http/Controllers/EmailVerification/VerifyEmailController.php) under `/api/email/verify/…` returns JSON for JSON clients and redirects HTML requests with verification status. Its response does not establish the browser sign-in above.

The SPA posts to `/api/password/email`. The email's `/reset-password/{token}` route forwards the token and email to the frontend `/password/reset/{token}` form. The form validates with `GET /api/password/reset/{token}` and submits to `POST /api/password/reset`. Leave signed email and provider callback routes outside the service worker navigation fallback.

## Ways to sign in

After verification, **Settings → Account** shows the three ways back to the same pets. The signed-in browser reads `GET /api/sign-in/methods`. A verified contact address without a password can receive a password setup link through Fortify. Removing the password keeps the address. A generated Telegram address never qualifies for password setup or as a backup. The profile field `has_password` only reports whether a hash exists.

For a Telegram-first account, **Add email** sends one link. `POST /api/sign-in/email` stores a pending address for an hour. Sending again replaces the previous link, including when correcting an address. `DELETE /api/sign-in/email` cancels it. Neither operation changes access or the current address. The link opens the password form with a secret in its URL fragment. `POST /api/sign-in/email/complete` consumes it, checks address availability again and saves the verified address and password together. A browser signed into a different account cannot complete it. A signed-out browser shows confirmation and a link to sign in. Opening the link in the original session returns to Account. The existing passwordless Telegram session stays usable in either case.

Both the Fortify profile form and `PUT /api/users/me` allow corrections to an unverified contact email. Changing only capitalization preserves the stored address and verification status. Neither route can replace a verified address or bypass Telegram email setup.

### Connecting providers

1. Start from the account that owns the pets. `POST /api/sign-in/request` creates a five-minute request for one provider, action, account and browser session. Starting again replaces the previous request.
2. Choose Google in a separate browser tab. Telegram Mini Apps use the SDK to open the external browser. The Google callback records the verified identity without signing the browser in. For Telegram, start the private bot using the request link, or use signed Mini App data through `POST /api/telegram/link-miniapp`.
3. Return to the original tab or Mini App. Review the provider identity and Meo Mai Moi account before confirming. The screen checks on focus and every three seconds while waiting. `POST /api/sign-in/confirm` checks ownership again and consumes the confirmation. `DELETE /api/sign-in/request` cancels it. Neither conflicts nor expiry move pets or change either account. If bot confirmation times out, try again or open **Settings → Support**. After changing the webhook secret, administrators must register the webhook again as described in [Telegram notifications](./notifications.md#telegram-notifications).

Google sign-in uses the provider ID. Google and contact addresses may differ. Older connections show **Connected** until the next verified Google sign-in supplies the address. To resolve a conflict, sign in to the other account separately, add a backup there and disconnect the provider there first.

Removing a method requires a fresh password or fresh provider proof from a different usable method. Deletion with a connected provider requires a separate deletion confirmation. Provider proofs cannot be reused for another action. The `/api/sign-in/*` routes reject personal access tokens. The separate `DELETE /api/users/me` route requires the [current password](../backend/app/Http/Requests/DeleteAccountRequest.php) even when a bearer token has the required `delete` ability.

## Public demo login

The promo site requests `POST /api/demo/login-token` and opens the returned `login_url`. The opaque, single-use cache entry expires after `DEMO_LOGIN_TOKEN_TTL_SECONDS` (default 120). `GET /api/demo/login` consumes it, signs in the configured `DEMO_USER_EMAIL`, regenerates the session and redirects to `DEMO_LOGIN_REDIRECT_PATH`. The API path bypasses older service workers. `/demo/login` is the legacy alias. Keep complete sign-in URLs out of logs.

## Google OAuth login

Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and the exact `GOOGLE_REDIRECT_URI` ending in `/auth/google/callback`. Start at `/auth/google/redirect`. The app carries a local destination through the round trip. Keep external URLs, API routes and callbacks out of return paths.

[GoogleAuthController](../backend/app/Http/Controllers/GoogleAuthController.php) identifies returning users by provider ID. A verified Google address can verify a matching contact address. A new Google ID needs a verified address. If the address already belongs to another account, even with different capitalization, sign in to that account and connect Google explicitly. Matching email alone cannot link accounts. A new Google account starts without a password.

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
