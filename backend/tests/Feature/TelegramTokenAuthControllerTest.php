<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class TelegramTokenAuthControllerTest extends TestCase
{
    use RefreshDatabase;

    #[Test]
    public function legacy_unbound_tokens_can_no_longer_start_sessions(): void
    {
        $user = User::factory()->create();
        $token = str_repeat('a', 64);

        Cache::put('telegram-miniapp-login:'.$token, $user->id, now()->addMinutes(5));

        $this->postJson('/api/auth/telegram/token', [
            'token' => $token,
        ])->assertNotFound();

        $this->assertGuest();
    }
}
