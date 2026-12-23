<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Mail\PasswordResetMail;
use App\Models\EmailLog;
use App\Services\EmailConfigurationService;
use App\Services\Notifications\NotificationLocaleResolver;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Mime\Email;

class CustomPasswordReset extends Notification
{
    // Removed Queueable trait and ShouldQueue interface to process synchronously

    private const REDACTED_TOKEN = '…';

    private string $token;

    /**
     * Create a new notification instance.
     */
    public function __construct(string $token)
    {
        $this->token = $token;
    }

    /**
     * Get the token.
     */
    public function getToken(): string
    {
        return $this->token;
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): PasswordResetMail
    {
        // Create EmailLog entry for admin tracking (following your system's pattern)
        $emailLog = $this->createEmailLogEntry($notifiable);

        $mail = new PasswordResetMail($notifiable, $this->getToken());

        if ($emailLog) {
            $variables = $emailLog->mailgunVariables();
            $mail->withSymfonyMessage(function (Email $message) use ($variables): void {
                $message->getHeaders()->addTextHeader('X-Mailgun-Variables', $variables);
            });
        }

        return $mail;
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'token' => $this->getToken(),
            'email' => $notifiable->email,
        ];
    }

    /**
     * Create EmailLog entry following the existing system pattern.
     */
    protected function createEmailLogEntry(object $notifiable): ?EmailLog
    {
        try {
            // Get active email configuration; if none, skip logging in tests to avoid FK errors
            $emailService = app(EmailConfigurationService::class);
            $activeConfig = $emailService->getActiveConfiguration();
            if (! $activeConfig) {
                return null;
            }
            $configId = $activeConfig->id;

            // The log is readable by admins and lives as long as retention does, so it
            // gets the reset URL with the token redacted. A stored token would be a
            // silent, unaudited way to take over the account.
            $backendUrl = config('app.url', 'http://localhost:8000');
            $resetUrl = $backendUrl.'/reset-password/'.self::REDACTED_TOKEN.'?email='.urlencode($notifiable->email);

            $locale = app(NotificationLocaleResolver::class)->resolve($notifiable);

            // Create email body using the template
            $emailBody = view('emails.password-reset', [
                'user' => $notifiable,
                'resetUrl' => $resetUrl,
                'token' => self::REDACTED_TOKEN,
            ])->render();

            // Create EmailLog entry for admin panel viewing
            return EmailLog::create([
                'user_id' => $notifiable->id,
                'email_configuration_id' => $configId,
                'recipient_email' => $notifiable->email,
                'subject' => __('messages.emails.subjects.password_reset', ['app' => config('app.name')], $locale),
                'body' => $emailBody,
                'status' => 'pending', // Will be updated when email is actually sent
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to create password reset EmailLog entry', [
                'user_id' => $notifiable->id,
                'error' => $e->getMessage(),
            ]);

            return null;
        }
    }
}
