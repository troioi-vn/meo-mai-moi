<?php

declare(strict_types=1);

namespace App\Listeners;

use App\Enums\EmailLogStatus;
use App\Models\EmailLog;
use Illuminate\Mail\Events\MessageSent;
use Illuminate\Support\Facades\Log;

class UpdateEmailLogOnSent
{
    /**
     * Mark the email's log as accepted and keep the message id for later webhooks.
     */
    public function handle(MessageSent $event): void
    {
        try {
            $variables = json_decode(
                $event->message->getHeaders()->get('X-Mailgun-Variables')?->getBodyAsString() ?? '',
                true
            );
            $emailLog = is_array($variables)
                ? EmailLog::query()->whereKey($variables['email_log_id'] ?? null)->first()
                : null;

            if (! $emailLog) {
                return;
            }

            $headers = $emailLog->headers ?? [];
            $headers['mailgun_user_variables'] = $variables;
            // The transport's id is the one Mailgun reports in webhooks. The original
            // message has no Message-ID header unless the sender set one.
            $headers['message-id'] ??= EmailLog::normalizeMessageId($event->sent->getMessageId());
            $emailLog->update(['headers' => $headers]);

            // A webhook may already have moved the log further along.
            if ($emailLog->status === EmailLogStatus::PENDING) {
                $emailLog->markAsAccepted('Email accepted by Laravel Mail system');
            }

            Log::info('EmailLog updated after successful email sending', [
                'email_log_id' => $emailLog->id,
                'recipient' => $emailLog->recipient_email,
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to update EmailLog after email sent', [
                'error' => $e->getMessage(),
            ]);
        }
    }
}
