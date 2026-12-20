<?php

declare(strict_types=1);

namespace App\Mail;

use App\Enums\NotificationType;
use App\Models\User;
use App\Services\Notifications\NotificationLocaleResolver;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\URL;

class EmailVerificationMail extends Mailable
{
    use SerializesModels;

    private string $verificationUrl;

    private string $appName;

    /**
     * Create a new message instance.
     *
     * @param  array<string, mixed>  $data
     */
    public function __construct(
        private User $user,
        NotificationType $notificationType,
        array $data
    ) {
        // Intentionally unused, kept for signature compatibility across mail classes
        unset($notificationType);
        $this->verificationUrl = $this->generateVerificationUrl($user, $data['redirect'] ?? null);
        $this->appName = config('app.name');

        // Set locale for the mailable based on user preference
        $localeResolver = app(NotificationLocaleResolver::class);
        $this->locale($localeResolver->resolve($this->user));
    }

    /**
     * Get the message envelope.
     */
    public function envelope(): Envelope
    {
        return new Envelope(
            subject: __('messages.emails.subjects.email_verification', ['app' => $this->appName]),
        );
    }

    /**
     * Get the message content definition.
     */
    public function content(): Content
    {
        return new Content(
            markdown: 'emails.email-verification',
            with: [
                'user' => $this->user,
                'verificationUrl' => $this->verificationUrl,
                'appName' => $this->appName,
            ],
        );
    }

    /**
     * Get the attachments for the message.
     *
     * @return array<int, Attachment>
     */
    public function attachments(): array
    {
        return [];
    }

    /**
     * Generate the verification URL for the user.
     */
    private function generateVerificationUrl(User $user, ?string $redirect): string
    {
        URL::forceRootUrl(frontend_url());

        try {
            return URL::temporarySignedRoute(
                'verification.verify',
                Carbon::now()->addMinutes(Config::get('auth.verification.expire', 60)),
                [
                    'id' => $user->getKey(),
                    'redirect' => $redirect,
                    'hash' => sha1($user->getEmailForVerification()),
                ]
            );
        } finally {
            URL::forceRootUrl(config('app.url'));
        }
    }
}
