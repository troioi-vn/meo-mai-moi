<?php

namespace Tests\Feature;

use App\Enums\EmailLogStatus;
use App\Models\EmailConfiguration;
use App\Models\EmailLog;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Log;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class MailgunWebhookTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Set up email configuration
        EmailConfiguration::create([
            'provider' => 'mailgun',
            'is_active' => true,
            'config' => [
                'domain' => 'mg.test.com',
                'api_key' => 'key-test123',
                'endpoint' => 'api.mailgun.net',
                'webhook_signing_key' => 'test-webhook-key',
                'from_address' => 'noreply@test.com',
                'from_name' => 'Test App',
            ],
        ]);

        Config::set('services.mailgun.webhook_signing_key', 'test-webhook-key');
    }

    public function test_webhook_marks_email_as_accepted(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'pending',
        ]);

        $payload = $this->buildWebhookPayload('accepted', $emailLog);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        $this->assertEquals(EmailLogStatus::ACCEPTED, $emailLog->status);
        $this->assertNotNull($emailLog->sent_at);
    }

    public function test_webhook_marks_email_as_delivered(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $notification = Notification::factory()->create([
            'user_id' => $user->id,
            'type' => 'email_notification',
        ]);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'notification_id' => $notification->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'accepted',
        ]);

        $payload = $this->buildWebhookPayload('delivered', $emailLog);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        $this->assertEquals(EmailLogStatus::DELIVERED, $emailLog->status);
        $this->assertNotNull($emailLog->delivered_at);

        $notification->refresh();
        $this->assertNotNull($notification->delivered_at);
    }

    public function test_webhook_tracks_email_opened(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'delivered',
        ]);

        $payload = $this->buildWebhookPayload('opened', $emailLog);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        $this->assertNotNull($emailLog->opened_at);
    }

    public function test_webhook_tracks_email_clicked(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'delivered',
        ]);

        $payload = $this->buildWebhookPayload('clicked', $emailLog);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        $this->assertNotNull($emailLog->clicked_at);
    }

    public function test_webhook_tracks_email_unsubscribed(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'delivered',
        ]);

        $payload = $this->buildWebhookPayload('unsubscribed', $emailLog);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        $this->assertNotNull($emailLog->unsubscribed_at);
    }

    public function test_webhook_tracks_email_complained(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'delivered',
        ]);

        $payload = $this->buildWebhookPayload('complained', $emailLog);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        $this->assertNotNull($emailLog->complained_at);
    }

    public function test_webhook_marks_email_as_permanent_fail(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $notification = Notification::factory()->create([
            'user_id' => $user->id,
            'type' => 'email_notification',
        ]);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'notification_id' => $notification->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'accepted',
        ]);

        $payload = $this->buildWebhookPayload('failed', $emailLog, 'permanent');

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        $this->assertEquals(EmailLogStatus::FAILED, $emailLog->status);
        $this->assertNotNull($emailLog->failed_at);
        $this->assertNotNull($emailLog->permanent_fail_at);

        $notification->refresh();
        $this->assertNotNull($notification->failed_at);
    }

    public function test_webhook_keeps_temporary_fail_as_pending(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $notification = Notification::factory()->create([
            'user_id' => $user->id,
            'type' => 'email_notification',
            'failed_at' => null,
        ]);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'notification_id' => $notification->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'pending',
        ]);

        $payload = $this->buildWebhookPayload('failed', $emailLog, 'temporary');

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(200);
        $emailLog->refresh();
        // Status should remain pending for retry
        $this->assertEquals(EmailLogStatus::PENDING, $emailLog->status);
        $this->assertNull($emailLog->permanent_fail_at);
        $this->assertNull($notification->refresh()->failed_at);
    }

    public function test_webhook_ignores_event_that_only_shares_a_recipient(): void
    {
        $emailLog = $this->createAcceptedLog(['message-id' => 'original@mg.test.com']);

        $payload = $this->buildWebhookPayload('delivered', $emailLog);
        unset($payload['event-data']['user-variables']);
        $payload['event-data']['message']['headers']['message-id'] = 'forwarded@elsewhere.test';

        $this->postJson('/api/webhooks/mailgun', $payload)->assertStatus(202);

        $emailLog->refresh();
        $this->assertEquals(EmailLogStatus::ACCEPTED, $emailLog->status);
        $this->assertNull($emailLog->delivered_at);
        $this->assertSame(['message-id' => 'original@mg.test.com'], $emailLog->headers);
    }

    #[DataProvider('storedMessageIds')]
    public function test_webhook_matches_by_message_id_without_user_variables(string $storedId): void
    {
        $emailLog = $this->createAcceptedLog(['message-id' => $storedId]);
        $newerLog = $this->createAcceptedLog(['message-id' => 'newer@mg.test.com']);

        $payload = $this->buildWebhookPayload('delivered', $emailLog);
        unset($payload['event-data']['user-variables']);
        $payload['event-data']['recipient'] = 'Test@Example.com';
        $payload['event-data']['message']['headers']['message-id'] = 'original@mg.test.com';

        $this->postJson('/api/webhooks/mailgun', $payload)->assertStatus(200);

        $this->assertEquals(EmailLogStatus::DELIVERED, $emailLog->refresh()->status);
        $this->assertSame($storedId, $emailLog->headers['message-id']);
        $this->assertEquals(EmailLogStatus::ACCEPTED, $newerLog->refresh()->status);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function storedMessageIds(): array
    {
        return [
            'bare' => ['original@mg.test.com'],
            'angle brackets' => ['<original@mg.test.com>'],
        ];
    }

    #[DataProvider('forwardedVariables')]
    public function test_webhook_ignores_forwarded_copy_of_a_logged_email(bool $keepsVariables): void
    {
        $emailLog = $this->createAcceptedLog(['message-id' => 'original@mg.test.com']);

        $payload = $this->buildWebhookPayload('delivered', $emailLog);
        if (! $keepsVariables) {
            unset($payload['event-data']['user-variables']);
        }
        $payload['event-data']['recipient'] = 'owner@elsewhere.test';
        $payload['event-data']['message']['headers']['message-id'] = 'original@mg.test.com';

        $this->postJson('/api/webhooks/mailgun', $payload)->assertStatus(202);

        $this->assertEquals(EmailLogStatus::ACCEPTED, $emailLog->refresh()->status);
    }

    /**
     * @return array<string, array{bool}>
     */
    public static function forwardedVariables(): array
    {
        return ['with our variables' => [true], 'without variables' => [false]];
    }

    public function test_webhook_does_not_replace_a_stored_message_id(): void
    {
        $emailLog = $this->createAcceptedLog(['message-id' => 'original@mg.test.com']);

        $this->postJson('/api/webhooks/mailgun', $this->buildWebhookPayload('delivered', $emailLog))
            ->assertStatus(200);

        $this->assertSame('original@mg.test.com', $emailLog->refresh()->headers['message-id']);
    }

    #[DataProvider('malformedEmailLogIds')]
    public function test_webhook_ignores_malformed_email_log_id(mixed $emailLogId): void
    {
        // Log 1 has to exist: a JSON true would otherwise be read as its id.
        $emailLog = $this->createAcceptedLog();
        EmailLog::whereKey($emailLog->id)->update(['id' => 1]);
        $emailLog = EmailLog::findOrFail(1);

        $payload = $this->buildWebhookPayload('delivered', $emailLog);
        $payload['event-data']['user-variables']['email_log_id'] = $emailLogId;

        $this->postJson('/api/webhooks/mailgun', $payload)->assertStatus(202);

        $this->assertEquals(EmailLogStatus::ACCEPTED, $emailLog->refresh()->status);
    }

    public function test_webhook_rejects_invalid_signature(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'pending',
        ]);

        Log::spy();

        $payload = $this->buildWebhookPayload('delivered', $emailLog);
        $payload['signature']['signature'] = 'invalid-signature';

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(400);

        Log::shouldHaveReceived('warning')
            ->once()
            ->with('Rejected Mailgun webhook with invalid signature', [
                'reason' => 'signature_mismatch',
                'event' => 'delivered',
                'recipient' => 'test@example.com',
            ]);
    }

    public function test_webhook_rejects_missing_signature_fields(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'pending',
        ]);

        Log::spy();

        $payload = $this->buildWebhookPayload('delivered', $emailLog);
        unset($payload['signature']['token']);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(400);

        Log::shouldHaveReceived('warning')
            ->once()
            ->with('Rejected Mailgun webhook with invalid signature', [
                'reason' => 'missing_signature_fields',
                'event' => 'delivered',
                'recipient' => 'test@example.com',
            ]);
    }

    public function test_webhook_rejects_expired_signature_timestamp(): void
    {
        $user = User::factory()->create(['email' => 'test@example.com']);
        $emailLog = EmailLog::create([
            'user_id' => $user->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'status' => 'pending',
        ]);

        Log::spy();

        $payload = $this->buildWebhookPayload('delivered', $emailLog, timestamp: time() - 301);

        $response = $this->postJson('/api/webhooks/mailgun', $payload);

        $response->assertStatus(400);

        Log::shouldHaveReceived('warning')
            ->once()
            ->with('Rejected Mailgun webhook with invalid signature', [
                'reason' => 'expired_signature_timestamp',
                'event' => 'delivered',
                'recipient' => 'test@example.com',
            ]);
    }

    /**
     * @return array<string, array{mixed}>
     */
    public static function malformedEmailLogIds(): array
    {
        return ['text' => ['not-a-number'], 'boolean' => [true], 'array' => [[1]]];
    }

    /**
     * @param  array<string, string>|null  $headers
     */
    private function createAcceptedLog(?array $headers = null): EmailLog
    {
        return EmailLog::create([
            'recipient_email' => 'test@example.com',
            'subject' => 'Test Subject',
            'body' => 'Test body',
            'headers' => $headers,
            'status' => 'accepted',
        ]);
    }

    /**
     * Build a valid Mailgun webhook payload with proper signature.
     */
    private function buildWebhookPayload(string $event, EmailLog $emailLog, ?string $severity = null, ?int $timestamp = null): array
    {
        $timestamp ??= time();
        $token = bin2hex(random_bytes(25));
        $signingKey = 'test-webhook-key';
        $signature = hash_hmac('sha256', $timestamp.$token, $signingKey);

        $payload = [
            'signature' => [
                'timestamp' => (string) $timestamp,
                'token' => $token,
                'signature' => $signature,
            ],
            'event-data' => [
                'event' => $event,
                'recipient' => $emailLog->recipient_email,
                'message' => [
                    'headers' => [
                        'message-id' => '<test-message-id@mailgun.net>',
                    ],
                ],
                'user-variables' => [
                    'email_log_id' => (string) $emailLog->id,
                ],
            ],
        ];

        if ($severity) {
            $payload['event-data']['severity'] = $severity;
        }

        if ($event === 'failed') {
            $payload['event-data']['delivery-status'] = [
                'message' => 'Test failure reason',
            ];
        }

        return $payload;
    }
}
