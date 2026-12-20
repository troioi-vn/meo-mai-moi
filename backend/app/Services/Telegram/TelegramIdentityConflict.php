<?php

declare(strict_types=1);

namespace App\Services\Telegram;

use DomainException;

class TelegramIdentityConflict extends DomainException
{
    public function __construct(public readonly string $reason = 'conflict')
    {
        parent::__construct($reason);
    }
}
