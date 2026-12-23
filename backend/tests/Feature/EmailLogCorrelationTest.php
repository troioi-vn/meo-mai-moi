<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\EmailLogStatus;
use App\Models\EmailConfiguration;
use App\Models\EmailLog;
use App\Models\User;
use App\Notifications\CustomPasswordReset;
use App\Services\EmailConfiguration\ConfigurationTester;
use App\Services\EmailConfiguration\MailConfigBuilder;
use App\Services\EmailLogCorrelationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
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
        $this->assertSentEmailMatches(EmailLog::where('recipient_email', 'admin@example.com')->sole());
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
