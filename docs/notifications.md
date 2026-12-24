# Notifications and delivery

## Preferences and recipients

[NotificationService](../backend/app/Services/NotificationService.php) resolves one user's preferences by notification type. Keep type keys stable when changing delivery so saved choices carry over. There is no separate mute for one rescue. [Group placement](placement-request-lifecycle.md#chat-and-notifications) splits the bell audience from the smaller group that receives external alerts. Public questions use a daily digest. Acceptance and rejection go to the helper.

Bell events update counts across sessions through private channels. Unread messages count messages rather than conversations. Direct moderation alerts can bypass templates. When a badge looks wrong, compare the stored notifications and read state first, then the private channel and realtime connection.

## Templates and mail

Check the active email configuration in Filament before changing environment variables. [EmailConfigurationService](../backend/app/Services/EmailConfigurationService.php) can replace Laravel's runtime mailer and sender from the database. Check the actual destination with a test message and inspect queue failures and delivery logs separately. Keep local/test mail in MailHog. A queue accepting a job does not prove delivery.

For Mailgun delivery tracking, set `MAILGUN_WEBHOOK_SIGNING_KEY` in the backend and check for a signing key override in the active Filament configuration. In Mailgun, point `delivered`, `permanent_fail` and `temporary_fail` at `POST /api/webhooks/mailgun` on the public HTTPS origin. Enable `opened`, `clicked`, `unsubscribed` and `complained` there if tracked. Verify a test delivery in the email log.

The [webhook](../backend/app/Http/Controllers/MailgunWebhookController.php) returns 400 for missing or invalid signatures and 202 for an unmatched log. Temporary failures leave delivery pending while Mailgun retries. Permanent failures mark the message failed. **On v2026.12.7 and earlier, leave `temporary_fail` off** because those versions can record retries as permanent failures.

[Locale selection](../backend/app/Services/Notifications/NotificationLocaleResolver.php) starts with the user's preference, then request language when available and the app default. For each candidate locale, [template resolution](../backend/app/Services/Notifications/NotificationTemplateResolver.php) checks an active database override before its file default. Only then does it try the next locale, ending with English. Compare an override with the file default before resetting it. Check variables against [the registry](../backend/config/notification_templates.php).

A vaccination email override covers a single vaccination. Grouped reminders use the built-in list so no other due dates disappear. Check renewed records and grouped reminders together when changing their delivery.

## Email unsubscribe

Opening the signed `/unsubscribe` link routes the user to a confirmation dialog. Link preview crawlers must never change preferences. Keep this route outside the SPA navigation fallback and preserve the query through sign-in. Confirmation sends the signed fields to `POST /api/unsubscribe`. The server checks the token. The default `scope=all` disables the selected channel across types. `scope=type` affects only the originating type.

## Web push

Use a secure origin and a controlling worker. Supply the same VAPID public key to the root Compose build and the Laravel runtime. Keep the private key and subject on the backend. The frontend key is baked in at build time. **Keep the VAPID key pair across deployments.** The [client](../frontend/src/hooks/use-push-notifications.ts) reuses existing subscriptions bound to the original public key. Rotating keys can silently stop alerts.

If rotation is unavoidable, update both configurations and rebuild. On each affected device, load the updated app, sign in and choose **Settings → Notifications → Disable on this device**. With permission granted the app can resubscribe automatically. If it stays disabled, choose **Enable device notifications**. Verify an alert arrives.

## Telegram Notifications

Users can link their Telegram account to receive notification messages from a bot configured by an admin.

### Admin setup

1. Create a Telegram bot via [@BotFather](https://t.me/BotFather) and obtain the bot token.
2. Configure the runtime bot values in `backend/.env`: `TELEGRAM_USER_BOT_TOKEN`, `TELEGRAM_USER_BOT_USERNAME`, and `TELEGRAM_USER_BOT_WEBHOOK_SECRET_TOKEN`. Bot confirmations under Account require that secret. Signed Mini App connections use Telegram init data independently.
3. Register or refresh the webhook so Telegram forwards messages to your app:

```bash
cd backend
php artisan telegram:set-webhook
```

The webhook endpoint (`POST /api/webhooks/telegram`) is public and handles incoming `/start` commands from users. Configure `TELEGRAM_USER_BOT_WEBHOOK_SECRET_TOKEN` for bot sign-in. Without it the app ignores updates. With it the app requires a matching `X-Telegram-Bot-Api-Secret-Token` header for both messages and button callbacks. Re-run `php artisan telegram:set-webhook` after changing the secret so Telegram stores the new value.

### User linking flow

Choose **Connect Telegram** in **Settings → Account → Ways to sign in** while signed in to the account that owns your pets. Start the bot in a private chat, use signed Mini App data or complete [browser authorization](./authentication.md#optional-browser-sign-in-with-openid-connect), then return to Account to review and confirm the identity. [Connecting providers](./authentication.md#connecting-providers) explains the five-minute request. A bare `/start` follows the [sign-in flow](./authentication.md#telegram-authentication).

**Settings → Notifications** reports whether the account has a usable private delivery address and links back to Account. Browser authorization only connects sign-in. If there is no private chat yet or only an old group chat, choose **Open Telegram** here and tap **Start** with the same Telegram account to enable delivery. Mute individual alerts here to keep using Telegram for sign-in. Disconnecting Telegram in Account stops both sign-in and delivery and requires fresh confirmation with another usable method. Reconnecting preserves the switches.
