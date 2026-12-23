<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\EmailLogStatus;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EmailLog extends Model
{
    /** @use HasFactory<Factory<self>> */
    use HasFactory;

    protected $fillable = [
        'user_id',
        'notification_id',
        'email_configuration_id',
        'recipient_email',
        'subject',
        'body',
        'headers',
        'status',
        'smtp_response',
        'error_message',
        'sent_at',
        'delivered_at',
        'failed_at',
        'opened_at',
        'clicked_at',
        'unsubscribed_at',
        'complained_at',
        'permanent_fail_at',
        'retry_count',
        'next_retry_at',
    ];

    protected $casts = [
        'status' => EmailLogStatus::class,
        'headers' => 'array',
        'sent_at' => 'datetime',
        'delivered_at' => 'datetime',
        'failed_at' => 'datetime',
        'opened_at' => 'datetime',
        'clicked_at' => 'datetime',
        'unsubscribed_at' => 'datetime',
        'complained_at' => 'datetime',
        'permanent_fail_at' => 'datetime',
        'next_retry_at' => 'datetime',
    ];

    /**
     * Get the user that this email was sent to.
     *
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Get the notification that triggered this email.
     *
     * @return BelongsTo<Notification, $this>
     */
    public function notification(): BelongsTo
    {
        return $this->belongsTo(Notification::class);
    }

    /**
     * Get the email configuration used for this email.
     *
     * @return BelongsTo<EmailConfiguration, $this>
     */
    public function emailConfiguration(): BelongsTo
    {
        return $this->belongsTo(EmailConfiguration::class);
    }

    /**
     * Value for the X-Mailgun-Variables header. Mailgun echoes it back in webhooks,
     * which is how a delivery event finds its way to this row.
     */
    public function mailgunVariables(): string
    {
        return json_encode(array_filter([
            'email_log_id' => $this->id,
            'notification_id' => $this->notification_id,
        ]), JSON_THROW_ON_ERROR);
    }

    /**
     * Check if this email can be retried.
     */
    public function canRetry(): bool
    {
        return in_array($this->status, [EmailLogStatus::FAILED, EmailLogStatus::BOUNCED]) && $this->retry_count < 5;
    }

    /**
     * Mark as accepted (Mailgun accepted for delivery), unless the log has moved on.
     *
     * A webhook can report the outcome before the sender gets here, so the database
     * checks the status, not this possibly stale model.
     */
    public function markAsAccepted(?string $smtpResponse = null): void
    {
        self::whereKey($this->id)
            ->where('status', EmailLogStatus::PENDING)
            ->update([
                'status' => EmailLogStatus::ACCEPTED,
                'smtp_response' => $smtpResponse,
                'sent_at' => now(),
                'error_message' => null,
            ]);

        $this->refresh();
    }

    /**
     * Mark as failed with error message.
     */
    public function markAsFailed(string $errorMessage): void
    {
        $this->update([
            'status' => 'failed',
            'error_message' => $errorMessage,
            'failed_at' => now(),
            'retry_count' => $this->retry_count + 1,
        ]);
    }

    /**
     * Mark as delivered (when we get delivery confirmation).
     */
    public function markAsDelivered(): void
    {
        $this->update([
            'status' => 'delivered',
            'delivered_at' => now(),
        ]);
    }

    /**
     * Mark as opened (when recipient opens the email).
     */
    public function markAsOpened(): void
    {
        $this->update([
            'opened_at' => now(),
        ]);
    }

    /**
     * Mark as clicked (when recipient clicks a link).
     */
    public function markAsClicked(): void
    {
        $this->update([
            'clicked_at' => now(),
        ]);
    }

    /**
     * Mark as unsubscribed (when recipient unsubscribes).
     */
    public function markAsUnsubscribed(): void
    {
        $this->update([
            'unsubscribed_at' => now(),
        ]);
    }

    /**
     * Mark as complained (when recipient marks as spam).
     */
    public function markAsComplained(): void
    {
        $this->update([
            'complained_at' => now(),
        ]);
    }

    /**
     * Mark as permanent failure.
     */
    public function markAsPermanentFail(string $reason): void
    {
        $this->update([
            'status' => EmailLogStatus::FAILED,
            'error_message' => $reason,
            'failed_at' => now(),
            'permanent_fail_at' => now(),
            'retry_count' => $this->retry_count + 1,
        ]);
    }
}
