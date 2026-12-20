<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Enums\NotificationType;
use App\Services\FrontendPathService;
use App\Services\Notifications\NotificationLocaleResolver;
use Illuminate\Auth\Notifications\VerifyEmail as BaseVerifyEmail;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\URL;

class VerifyEmail extends BaseVerifyEmail implements ShouldQueue
{
    use Queueable;

    private ?string $redirect = null;

    public function __construct()
    {
        // Fortify's Registered listener can queue this before the registration
        // response. The worker that signs the link has no browser request.
        $this->redirect = app(FrontendPathService::class)->sanitize(request()->input('redirect'));
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return list<string>
     */
    public function via(mixed $notifiable): array
    {
        // Use our custom notification channel that integrates with our email system
        return ['notification_email'];
    }

    /**
     * Route notification for our custom notification email channel.
     *
     * @return array{type: string, data: array<string, mixed>}
     */
    public function toNotificationEmail(mixed $notifiable): array
    {
        $verificationUrl = $this->verificationUrl($notifiable);
        $locale = app(NotificationLocaleResolver::class)->resolve($notifiable);

        return [
            'type' => NotificationType::EMAIL_VERIFICATION->value,
            'data' => [
                'user' => $notifiable, // This will be used by the email job
                'verificationUrl' => $verificationUrl,
                'redirect' => $this->redirect,
                'appName' => config('app.name'),
                'message' => __('messages.emails.verification.thanks_registering', ['app' => config('app.name')], $locale),
            ],
        ];
    }

    /**
     * Get the mail representation of the notification (fallback).
     */
    public function toMail($notifiable): MailMessage
    {
        $verificationUrl = $this->verificationUrl($notifiable);
        $this->locale = app(NotificationLocaleResolver::class)->resolve($notifiable);

        return (new MailMessage)
            ->subject(__('messages.emails.subjects.email_verification', ['app' => config('app.name')], $this->locale))
            ->markdown('emails.email-verification', [
                'user' => $notifiable,
                'verificationUrl' => $verificationUrl,
                'appName' => config('app.name'),
            ]);
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array{type: string, message: string, verification_url: string}
     */
    public function toArray(mixed $notifiable): array
    {
        $locale = app(NotificationLocaleResolver::class)->resolve($notifiable);

        return [
            'type' => NotificationType::EMAIL_VERIFICATION->value,
            'message' => __('messages.emails.verification.thanks_registering', ['app' => config('app.name')], $locale),
            'verification_url' => $this->verificationUrl($notifiable),
        ];
    }

    /**
     * Get the verification URL for the given notifiable.
     */
    protected function verificationUrl($notifiable): string
    {
        // Use Laravel's URL::temporarySignedRoute to create a proper signed URL
        // Use the web route for email links (redirects to frontend after verification)
        URL::forceRootUrl(frontend_url());

        try {
            return URL::temporarySignedRoute(
                'verification.verify',
                Carbon::now()->addMinutes(Config::get('auth.verification.expire', 60)),
                [
                    'id' => $notifiable->getKey(),
                    'redirect' => $this->redirect,
                    'hash' => sha1($notifiable->getEmailForVerification()),
                ]
            );
        } finally {
            URL::forceRootUrl(config('app.url'));
        }
    }
}
