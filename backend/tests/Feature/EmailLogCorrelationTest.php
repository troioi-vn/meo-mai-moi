<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\EmailLogStatus;
use App\Enums\NotificationType;
use App\Jobs\SendNotificationEmail;
use App\Models\EmailConfiguration;
use App\Models\EmailLog;
use App\Models\Notification;
use App\Models\User;
use App\Notifications\CustomPasswordReset;
use App\Services\EmailConfiguration\ConfigurationTester;
use App\Services\EmailConfiguration\MailConfigBuilder;
use App\Services\EmailLogCorrelationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Mail\Events\MessageSent;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

/**
 * Mailgun webhooks find their email log through what these senders attach and store.
 */
class EmailLogCorrelationTest extends TestCase
{
    use RefreshDatabase;

    /** @var list<MessageSent> */
    private array $sent = [];

    protected function setUp(): void
    {
        parent::setUp();

        EmailConfiguration::factory()->create(['is_active' => true]);
        config(['mail.default' => 'array']);
        Event::listen(MessageSent::class, function (MessageSent $event): void {
            $this->sent[] = $event;
        });
    }

    public function test_password_reset_email_can_be_matched_to_its_log(): void
    {
        $user = User::factory()->create();

        $user->notifyNow(new CustomPasswordReset('token'));

        $this->assertSentEmailMatches(EmailLog::where('user_id', $user->id)->sole());
    }

    public function test_configuration_test_email_can_be_matched_to_its_log(): void
    {
        $this->sendConfigurationTest();

        $this->assertSentEmailMatches(EmailLog::where('recipient_email', 'admin@example.com')->sole());
    }

    public function test_failure_reported_during_a_configuration_test_is_kept(): void
    {
        $this->reportPermanentFailureWhileSending();

        $this->sendConfigurationTest();

        $emailLog = EmailLog::where('recipient_email', 'admin@example.com')->sole();
        $this->assertCount(1, $this->sent);
        $this->assertSame(EmailLogStatus::FAILED, $emailLog->status);
        $this->assertSame('Mailbox does not exist', $emailLog->error_message);
    }

    public function test_failure_reported_during_a_notification_email_is_kept(): void
    {
        $notification = $this->createPendingNotification();
        $this->reportPermanentFailureWhileSending();

        $this->sendNotificationEmail($notification);

        $this->assertCount(1, $this->sent);
        $this->assertSame(
            EmailLogStatus::FAILED,
            EmailLog::where('notification_id', $notification->id)->sole()->status
        );
        $notification->refresh();
        $this->assertNotNull($notification->failed_at);
        $this->assertSame('Mailbox does not exist', $notification->failure_reason);
        $this->assertNull($notification->delivered_at);
    }

    public function test_failure_wins_when_the_sender_finishes_during_the_webhook(): void
    {
        $notification = $this->createPendingNotification();
        $emailLog = EmailLog::create([
            'notification_id' => $notification->id,
            'recipient_email' => 'test@example.com',
            'subject' => 'Test',
            'body' => 'Test',
            'status' => 'accepted',
        ]);
        // The sender records its delivery right after the webhook has read the notification.
        Notification::retrieved(function (Notification $loaded): void {
            Notification::whereKey($loaded->id)->update(['delivered_at' => now()]);
        });

        $this->postMailgunEvent('failed', 'test@example.com', ['email_log_id' => $emailLog->id]);

        $stored = Notification::query()->toBase()->find($notification->id);
        $this->assertNotNull($stored->failed_at);
        $this->assertNull($stored->delivered_at);
    }

    public function test_delivery_time_reported_during_sending_is_kept(): void
    {
        $this->freezeSecond();
        $deliveredAt = now();
        $notification = $this->createPendingNotification();
        $this->reportWhileSending('delivered', function (): void {
            $this->travel(5)->minutes();
        });

        $this->sendNotificationEmail($notification);

        $this->assertTrue($deliveredAt->equalTo($notification->refresh()->delivered_at));
    }

    public function test_first_message_id_wins_when_the_caller_holds_a_stale_log(): void
    {
        $service = app(EmailLogCorrelationService::class);
        $emailLog = EmailLog::create([
            'recipient_email' => 'test@example.com',
            'subject' => 'Test',
            'body' => 'Test',
            'status' => 'pending',
        ]);
        $stale = EmailLog::findOrFail($emailLog->id);

        $service->remember($emailLog, '<first@example.com>', []);
        $this->assertNull($stale->headers);
        $service->remember($stale, 'second@example.com', ['email_log_id' => $emailLog->id]);

        $expected = ['message-id' => 'first@example.com', 'mailgun_user_variables' => ['email_log_id' => $emailLog->id]];
        $this->assertEquals($expected, $stale->headers);
        $this->assertEquals($expected, $emailLog->refresh()->headers);
    }

    private function sendConfigurationTest(): void
    {
        // Keep the test off the network while the tester installs its own mailer.
        $builder = $this->createStub(MailConfigBuilder::class);
        $builder->method('build')->willReturn(['mailers' => ['smtp' => ['transport' => 'array']]]);
        $builder->method('fromAddress')->willReturn(['address' => 'noreply@example.com', 'name' => 'Test']);

        $result = (new ConfigurationTester($builder))->testConfiguration('smtp', [
            'host' => 'smtp.example.com',
            'port' => 587,
            'username' => 'user@example.com',
            'password' => 'validpassword123',
            'encryption' => 'tls',
            'from_address' => 'noreply@example.com',
            'from_name' => 'Test',
        ], 'admin@example.com');

        $this->assertTrue($result['success'], $result['error'] ?? '');
    }

    private function createPendingNotification(): Notification
    {
        return Notification::factory()->create([
            'type' => NotificationType::PLACEMENT_REQUEST_RESPONSE->value,
            'delivered_at' => null,
            'failed_at' => null,
            'failure_reason' => null,
        ]);
    }

    private function sendNotificationEmail(Notification $notification): void
    {
        (new SendNotificationEmail(
            $notification->user,
            $notification->type,
            ['pet_id' => 1],
            $notification->id
        ))->handle();
    }

    /**
     * Deliver Mailgun's webhook while the sender is still waiting for its transport.
     */
    private function reportWhileSending(string $mailgunEvent, ?callable $afterwards = null): void
    {
        Event::listen(MessageSending::class, function (MessageSending $event) use ($mailgunEvent, $afterwards): void {
            $variables = $event->message->getHeaders()->get('X-Mailgun-Variables')?->getBodyAsString();

            $this->postMailgunEvent(
                $mailgunEvent,
                $event->message->getTo()[0]->getAddress(),
                json_decode((string) $variables, true)
            );

            if ($afterwards) {
                $afterwards();
            }
        });
    }

    private function reportPermanentFailureWhileSending(): void
    {
        $this->reportWhileSending('failed');
    }

    /**
     * @param  array<string, mixed>  $variables
     */
    private function postMailgunEvent(string $mailgunEvent, string $recipient, array $variables): void
    {
        config(['services.mailgun.webhook_signing_key' => 'test-webhook-key']);
        $timestamp = (string) time();

        $this->postJson('/api/webhooks/mailgun', [
            'signature' => [
                'timestamp' => $timestamp,
                'token' => 'token',
                'signature' => hash_hmac('sha256', $timestamp.'token', 'test-webhook-key'),
            ],
            'event-data' => [
                'event' => $mailgunEvent,
                'severity' => $mailgunEvent === 'failed' ? 'permanent' : null,
                'recipient' => $recipient,
                'user-variables' => $variables,
                'delivery-status' => ['message' => 'Mailbox does not exist'],
            ],
        ])->assertOk();
    }

    private function assertSentEmailMatches(EmailLog $emailLog): void
    {
        $this->assertCount(1, $this->sent);
        $sent = $this->sent[0];

        $variables = $sent->message->getHeaders()->get('X-Mailgun-Variables')?->getBodyAsString();
        $this->assertSame(['email_log_id' => $emailLog->id], json_decode((string) $variables, true));
        $this->assertSame(trim($sent->sent->getMessageId(), '<>'), $emailLog->headers['message-id'] ?? null);
        $this->assertSame(EmailLogStatus::ACCEPTED, $emailLog->status);
    }
}
