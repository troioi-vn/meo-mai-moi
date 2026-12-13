<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Mail\HabitReminderMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class HabitReminderMailTest extends TestCase
{
    use RefreshDatabase;

    #[DataProvider('locales')]
    public function test_body_names_the_habit_and_date_in_the_readers_language(string $locale, string $sentenceStart): void
    {
        $user = User::factory()->create(['locale' => $locale]);
        $date = now();

        $html = (new HabitReminderMail($user, NotificationType::HABIT_REMINDER, [
            'habit_id' => 1,
            'habit_name' => 'Brushing',
            'date' => $date->toDateString(),
        ]))->render();

        $this->assertStringContainsString($sentenceStart, $html);
        $this->assertStringContainsString('Brushing', $html);
        $this->assertStringContainsString($date->copy()->locale($locale)->isoFormat('ll'), $html);
        $this->assertStringNotContainsString('messages.', $html);
    }

    /** @return array<string, array{string, string}> */
    public static function locales(): array
    {
        return [
            'en' => ['en', 'This is a reminder to log'],
            'ru' => ['ru', 'Напоминаем добавить запись'],
            'uk' => ['uk', 'Це нагадування заповнити'],
            'es' => ['es', 'Te recordamos registrar'],
            'vi' => ['vi', 'Đây là lời nhắc ghi lại'],
        ];
    }
}
