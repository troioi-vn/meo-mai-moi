<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\EmailLog;
use Illuminate\Support\Facades\DB;

/**
 * Connects Mailgun delivery events to the email logs they are about.
 */
class EmailLogCorrelationService
{
    /**
     * Find the email an event is about, or null when it is not one we logged.
     *
     * The recipient alone is never enough: the Mailgun domain also reports events for mail
     * we did not log, such as inbound mail forwarded to an admin's own address. It always
     * has to match, though, because a forwarded copy can keep the original's identifiers.
     */
    public function find(mixed $emailLogId, mixed $messageId, mixed $recipient): ?EmailLog
    {
        if (! is_string($recipient) || $recipient === '') {
            return null;
        }

        $sentToRecipient = EmailLog::whereRaw('lower(recipient_email) = lower(?)', [$recipient]);

        // filter_var alone would read a JSON true as 1.
        $id = is_int($emailLogId) || is_string($emailLogId)
            ? filter_var($emailLogId, FILTER_VALIDATE_INT)
            : false;
        $emailLog = $id === false ? null : (clone $sentToRecipient)->whereKey($id)->first();

        $messageId = $this->normalizeMessageId($messageId);
        if ($emailLog || $messageId === null) {
            return $emailLog;
        }

        // Older rows may still have the id in angle brackets.
        return $sentToRecipient
            ->whereIn('headers->message-id', [$messageId, "<{$messageId}>"])
            ->latest()
            ->first();
    }

    /**
     * Store what later events need to find this log. The first message id wins.
     *
     * The sent-mail listener and a webhook can get here at the same time, so the headers
     * are merged into a freshly locked row, not into the copy the caller loaded.
     *
     * @param  array<array-key, mixed>  $userVariables
     */
    public function remember(EmailLog $emailLog, mixed $messageId, array $userVariables): void
    {
        $messageId = $this->normalizeMessageId($messageId);

        DB::transaction(function () use ($emailLog, $messageId, $userVariables): void {
            $locked = EmailLog::whereKey($emailLog->id)->lockForUpdate()->first();
            if (! $locked) {
                return;
            }

            $headers = $locked->headers ?? [];
            if ($messageId !== null) {
                $headers['message-id'] ??= $messageId;
            }
            if ($userVariables !== []) {
                $headers['mailgun_user_variables'] = $userVariables;
            }
            if ($headers !== []) {
                $locked->update(['headers' => $headers]);
            }
        });

        $emailLog->refresh();
    }

    /**
     * Mailgun's API returns message ids in angle brackets and its webhooks leave them out.
     */
    private function normalizeMessageId(mixed $messageId): ?string
    {
        $normalized = is_string($messageId) ? trim($messageId, ' <>') : '';

        return $normalized === '' ? null : $normalized;
    }
}
