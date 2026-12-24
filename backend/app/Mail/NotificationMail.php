<?php

declare(strict_types=1);

namespace App\Mail;

use App\Enums\NotificationType;
use App\Models\HelperProfile;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\User;
use App\Services\Notifications\NotificationLocaleResolver;
use App\Services\Notifications\NotificationTemplateRenderer;
use App\Services\Notifications\NotificationTemplateResolver;
use App\Services\UnsubscribeService;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

abstract class NotificationMail extends Mailable
{
    use Queueable;
    use SerializesModels;

    protected User $user;

    protected NotificationType $notificationType;

    /** @var array<string, mixed> */
    protected array $data;

    protected ?string $templateLocaleOverride = null;

    /**
     * Create a new message instance.
     *
     * @param  array<string, mixed>  $data
     */
    public function __construct(User $user, NotificationType $notificationType, array $data = [])
    {
        $this->user = $user;
        $this->notificationType = $notificationType;
        $this->data = $data;

        $localeResolver = app(NotificationLocaleResolver::class);
        $supportedLocales = config('locales.supported', ['en']);
        if (! is_array($supportedLocales) || $supportedLocales === []) {
            $supportedLocales = ['en'];
        }

        $override = $data['locale'] ?? null;
        if (is_string($override) && $override !== '' && in_array($override, $supportedLocales, true)) {
            $this->templateLocaleOverride = $override;
        }

        // Set locale for the mailable (used by translations) based on override → user → defaults
        $this->locale($this->templateLocaleOverride ?? $localeResolver->resolve($this->user));
    }

    /**
     * Get the notification data.
     *
     * @return array<string, mixed>
     */
    public function getNotificationData(): array
    {
        return $this->data;
    }

    /**
     * Get the user.
     */
    public function getNotificationUser(): User
    {
        return $this->user;
    }

    /**
     * Get the message envelope.
     */
    public function envelope(): Envelope
    {
        $subject = $this->subject ?: $this->getSubject();

        return new Envelope(
            subject: $subject,
        );
    }

    /**
     * Get the message content definition.
     */
    public function content(): Content
    {
        // Try DB/file override via resolver first
        $resolver = app(NotificationTemplateResolver::class);
        $renderer = app(NotificationTemplateRenderer::class);
        $localeResolver = app(NotificationLocaleResolver::class);

        $locale = $this->templateLocaleOverride ?? $localeResolver->resolve($this->user, request());
        $resolved = $resolver->resolve($this->notificationType->value, 'email', $locale);

        if ($resolved) {
            // If resolved from file and we have a concrete view name, prefer returning the view
            if (($resolved['source'] ?? null) === 'file' && ! empty($resolved['view'])) {
                return new Content(
                    view: $resolved['view'],
                    with: $this->getTemplateData(),
                );
            }

            // Otherwise, render inline HTML (DB overrides)
            $rendered = $renderer->render($resolved, $this->getTemplateData(), 'email');
            if (! empty($rendered['subject'])) {
                $this->subject($rendered['subject']);
            }

            return new Content(
                htmlString: $rendered['html'] ?? ''
            );
        }

        // Fallback to legacy view
        return new Content(
            view: $this->getTemplate(),
            with: $this->getTemplateData(),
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
     * Get the email template path.
     */
    abstract protected function getTemplate(): string;

    /**
     * Get the email subject line.
     */
    abstract protected function getSubject(): string;

    /**
     * Get the data to pass to the email template.
     *
     * @return array<string, mixed>
     */
    protected function getTemplateData(): array
    {
        $templateData = [
            'user' => $this->user,
            'notificationType' => $this->notificationType,
            'appName' => config('app.name', 'Meo Mai Moi'),
            'appUrl' => config('app.url'),
            'settingsNotificationsUrl' => frontend_url().'/settings/notifications',
        ];

        // Add specific data based on notification type
        if (isset($this->data['pet_id'])) {
            $templateData['pet'] = Pet::find($this->data['pet_id']);
        }

        if (isset($this->data['helper_profile_id'])) {
            $templateData['helperProfile'] = HelperProfile::find($this->data['helper_profile_id']);
        }

        if (isset($this->data['placement_request_id'])) {
            $templateData['placementRequest'] = PlacementRequest::find($this->data['placement_request_id']);
        }

        // Add action URL for deep linking
        $templateData['actionUrl'] = $this->getActionUrl();

        // Add unsubscribe URL
        $templateData['unsubscribeUrl'] = $this->getUnsubscribeUrl();

        return array_merge($templateData, $this->data);
    }

    /**
     * Get the action URL for the notification.
     */
    protected function getActionUrl(): string
    {
        $baseUrl = config('app.url');

        // Use the link from notification data if provided
        if (! empty($this->data['link'])) {
            $link = $this->data['link'];
            if (str_starts_with($link, 'http://') || str_starts_with($link, 'https://')) {
                return $link;
            }

            return rtrim($baseUrl, '/').'/'.ltrim($link, '/');
        }

        return match ($this->notificationType) {
            // Owner-side placement notifications
            NotificationType::PLACEMENT_REQUEST_RESPONSE,
            NotificationType::HELPER_RESPONSE_CANCELED,
            NotificationType::TRANSFER_CONFIRMED => $baseUrl.'/pets/'.($this->data['pet_id'] ?? ''),

            // Helper-side placement notifications
            NotificationType::HELPER_RESPONSE_ACCEPTED,
            NotificationType::HELPER_RESPONSE_REJECTED,
            NotificationType::PLACEMENT_ENDED => $baseUrl.'/pets/'.($this->data['pet_id'] ?? '').'/view',

            // Pet care reminders
            NotificationType::PET_BIRTHDAY,
            NotificationType::VACCINATION_REMINDER => $baseUrl.'/pets/'.($this->data['pet_id'] ?? ''),

            // Messaging
            NotificationType::NEW_MESSAGE => $baseUrl.'/messages/'.($this->data['chat_id'] ?? ''),
            NotificationType::CHAT_DIGEST => $baseUrl.'/messages',
            NotificationType::HABIT_REMINDER => $baseUrl.'/habits/'.($this->data['habit_id'] ?? ''),

            default => $baseUrl,
        };
    }

    /**
     * Get the unsubscribe URL.
     */
    protected function getUnsubscribeUrl(): string
    {
        $unsubscribeService = app(UnsubscribeService::class);

        return $unsubscribeService->generateUnsubscribeUrl($this->user, $this->notificationType);
    }
}
