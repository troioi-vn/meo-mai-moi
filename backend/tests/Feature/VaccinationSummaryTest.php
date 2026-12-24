<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\NotificationType;
use App\Enums\PetStatus;
use App\Jobs\SendNotificationEmail;
use App\Mail\VaccinationReminderMail;
use App\Models\Notification;
use App\Models\NotificationPreference;
use App\Models\NotificationTemplate;
use App\Models\Pet;
use App\Models\PetRelationship;
use App\Models\PetType;
use App\Models\User;
use App\Models\VaccinationRecord;
use App\Services\Notifications\VaccinationReminderSummary;
use App\Services\Offline\OfflineVersionService;
use Database\Seeders\PetTypeSeeder;
use GuzzleHttp\Psr7\Response;
use Illuminate\Support\Facades\Queue;
use NotificationChannels\Telegram\Telegram;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class VaccinationSummaryTest extends TestCase
{
    private User $owner;

    private Pet $cat;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(PetTypeSeeder::class);
        Queue::fake([SendNotificationEmail::class]);
        $this->owner = User::factory()->create(['locale' => 'en']);
        $this->cat = $this->cat('Miu');
    }

    private function cat(string $name): Pet
    {
        return $this->createPetWithOwner($this->owner, [
            'name' => $name,
            'pet_type_id' => PetType::where('slug', 'cat')->sole()->id,
        ]);
    }

    private function vaccination(Pet $cat, string $name, ?int $days): VaccinationRecord
    {
        return VaccinationRecord::factory()->for($cat)->create([
            'vaccine_name' => $name,
            'due_at' => $days === null ? null : today()->addDays($days),
            'notes' => 'Private notes',
        ]);
    }

    public function test_rollout_preserves_old_reminders_only_through_the_historical_three_day_window(): void
    {
        $migration = require database_path('migrations/2026_12_23_000000_track_vaccination_reminder_due_date.php');
        $migration->down();

        $this->travelTo(today()->midDay());
        $sent = today()->subDay()->setTime(23, 59);
        $covered = $this->vaccination($this->cat, 'FVRCP', 2);
        $moved = $this->vaccination($this->cat, 'Rabies', 3);
        $covered->update(['reminder_sent_at' => $sent]);
        $moved->update(['reminder_sent_at' => $sent]);
        $version = $covered->refresh()->updated_at;
        $this->travel(1)->minute();
        $migration->up();

        $this->assertSame($sent->copy()->addDays(3)->toDateString(), $covered->refresh()->reminder_due_at);
        $this->assertTrue($version->equalTo($covered->updated_at));
        $this->assertNull($moved->refresh()->reminder_due_at);
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $this->assertSame([$moved->id => $moved->due_at->toDateString()], Notification::bellVisible()->sole()->data['vaccination_dates']);
    }

    public function test_a_queued_reminder_cannot_reach_a_former_editor(): void
    {
        $editor = User::factory()->create();
        $access = PetRelationship::factory()->active()->editor()->create([
            'user_id' => $editor->id, 'pet_id' => $this->cat->id, 'created_by' => $this->owner->id,
        ]);
        NotificationPreference::updatePreference($editor, NotificationType::VACCINATION_REMINDER->value, true, false, false);
        $this->vaccination($this->cat, 'Rabies', 1);
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $access->update(['end_at' => now()]);
        $job = Queue::pushed(SendNotificationEmail::class)->sole(fn ($job) => $job->user->is($editor));
        $job->handle();
        $this->assertDatabaseMissing('notifications', ['user_id' => $editor->id]);
        $this->assertDatabaseMissing('email_logs', ['user_id' => $editor->id]);
    }

    public function test_only_active_pets_and_open_dates_in_the_inclusive_window_are_reminded(): void
    {
        $this->vaccination($this->cat, 'Cleared', null);
        $this->vaccination($this->cat, 'Yesterday', -1);
        $this->vaccination($this->cat, 'Later', 4);
        $this->vaccination($this->cat, 'Renewed', 1)->markAsCompleted();
        foreach ([PetStatus::LOST, PetStatus::DECEASED, PetStatus::ARCHIVED, PetStatus::DELETED] as $status) {
            $cat = $this->cat($status->value);
            $this->vaccination($cat, 'Rabies', 1);
            $cat->update(['status' => $status]);
        }
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $this->assertDatabaseCount('notifications', 0);
        $this->assertSame(0, VaccinationRecord::whereNotNull('reminder_sent_at')->count());
    }

    public function test_nine_cats_fit_in_one_bell_fallback_when_email_fails(): void
    {
        NotificationPreference::updatePreference($this->owner, NotificationType::VACCINATION_REMINDER->value, true, false, false);
        foreach (range(1, 9) as $number) {
            $cat = $this->cat("Cat $number");
            $this->vaccination($cat, 'FVRCP', 1);
            $this->vaccination($cat, 'Rabies', 1);
        }
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $this->assertFalse(Notification::bellVisible()->exists());
        Queue::pushed(SendNotificationEmail::class)->sole()->failed(new \RuntimeException('Email delivery failed'));
        $bell = Notification::bellVisible()->sole();
        $this->assertSame('in_app_fallback', $bell->data['channel']);
        $this->assertGreaterThan(255, mb_strlen($bell->getBellBody()));
        $this->assertSame(9, substr_count($bell->getBellBody(), 'FVRCP'));
        $this->assertSame(9, substr_count($bell->getBellBody(), 'Rabies'));
        Queue::assertPushed(SendNotificationEmail::class, 1);
    }

    public function test_each_recipient_gets_one_summary_of_only_their_pets(): void
    {
        $other = $this->cat('Bao');
        $editor = User::factory()->create(['locale' => 'vi']);
        $access = PetRelationship::factory()->active()->editor()->create([
            'user_id' => $editor->id, 'pet_id' => $this->cat->id, 'created_by' => $this->owner->id,
        ]);
        $first = $this->vaccination($this->cat, 'Rabies', 3);
        $this->vaccination($other, 'FeLV', 1);
        $second = $this->vaccination($this->cat, 'FVRCP', 0);
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $this->artisan('reminders:vaccinations')->assertSuccessful();

        Queue::assertPushed(SendNotificationEmail::class, 2);
        $ownerBell = Notification::bellVisible()->where('user_id', $this->owner->id)->sole();
        $editorBell = Notification::bellVisible()->where('user_id', $editor->id)->sole();
        $this->assertSame('/', $ownerBell->link);
        $this->assertSame('/pets/'.$this->cat->id.'#vaccinations', $editorBell->link);
        $this->assertSame('Nhắc nhở tiêm phòng', $editorBell->getBellTitle());
        $this->assertStringNotContainsString('Bao', json_encode($editorBell->data));
        $this->assertStringContainsString('Bao: FeLV', $ownerBell->getBellBody());
        $this->assertSame(1, substr_count($ownerBell->getBellBody(), 'Miu'));
        $this->assertStringContainsString('FVRCP', $ownerBell->getBellBody());
        $this->assertStringContainsString('Rabies', $ownerBell->getBellBody());
        $this->assertStringNotContainsString('Private notes', json_encode($ownerBell->data));

        $mail = new VaccinationReminderMail($this->owner, NotificationType::VACCINATION_REMINDER, $ownerBell->data);
        $mail->assertSeeInOrderInHtml(['Miu', 'FVRCP', 'Rabies', 'Bao', 'FeLV']);
        $mail->assertDontSeeInHtml('Private notes');
        $mail->assertSeeInHtml('View my pets');

        // A renewal, a reschedule and a removed editor while mail is queued.
        $first->markAsCompleted();
        $second->update(['due_at' => today()->addDays(2)]);
        $access->update(['end_at' => now()]);
        $summary = app(VaccinationReminderSummary::class);
        $remaining = $summary->forDelivery($this->owner, $ownerBell->data['vaccination_dates']);
        $this->assertSame('/pets/'.$other->id.'#vaccinations', $remaining['link']);
        $this->assertStringNotContainsString('Miu', $remaining['body']);
        $this->assertNull($summary->forDelivery($editor, $editorBell->data['vaccination_dates']));
    }

    public function test_a_changed_date_can_remind_again_without_changing_the_record_version(): void
    {
        $record = $this->vaccination($this->cat, 'FVRCP', 2);
        $versions = app(OfflineVersionService::class);
        $original = $versions->serializeVersion($record->refresh());
        $this->travel(1)->minute();
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $this->assertTrue($versions->matchesBaseVersion($record->refresh(), $original));
        $this->assertArrayNotHasKey('reminder_due_at', $record->toArray());

        $record->markAsCompleted();
        $record->update(['completed_at' => null, 'notes' => 'Edited']);
        $this->travel(1)->day();
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        Queue::assertPushed(SendNotificationEmail::class, 1);

        $record->update(['due_at' => today()->addDays(3)]);
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        Queue::assertPushed(SendNotificationEmail::class, 2);
    }

    public function test_telegram_only_recipient_gets_one_short_localized_message_for_a_large_summary(): void
    {
        config()->set('telegram.user_bot.token', 'test-token');
        $this->owner->update(['locale' => 'vi', 'telegram_chat_id' => '123']);
        NotificationPreference::updatePreference($this->owner, NotificationType::VACCINATION_REMINDER->value, false, false, true);
        $telegram = $this->mock(Telegram::class);
        $telegram->shouldReceive('setToken')->andReturnSelf();
        $telegram->shouldReceive('sendMessage')->andReturn(new Response(200));

        foreach (range(1, 16) as $number) {
            $this->vaccination($this->cat, str_pad((string) $number, 255, 'X'), 1);
        }

        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $telegram->shouldHaveReceived('sendMessage')->once()->withArgs(function (array $params): bool {
            $this->assertLessThanOrEqual(4096, mb_strlen($params['text']));
            $this->assertStringContainsString('16 mũi tiêm', $params['text']);
            $this->assertStringContainsString('/pets/'.$this->cat->id.'#vaccinations', $params['text']);

            return true;
        });
        Queue::assertNotPushed(SendNotificationEmail::class);
        $this->assertDatabaseCount('notifications', 0);
    }

    public function test_single_vaccination_override_keeps_its_fields_and_cannot_hide_a_grouped_reminder(): void
    {
        NotificationTemplate::create([
            'type' => NotificationType::VACCINATION_REMINDER->value,
            'channel' => 'email',
            'locale' => 'en',
            'engine' => 'blade',
            'status' => 'active',
            'body_template' => '<p>Custom reminder for {{ $pet->name }} ({{ $pet_id }}), {{ $vaccine_name }} on {{ $due_at }}</p><p>{{ $message }}{{ $notes }}</p>',
        ]);
        $first = $this->vaccination($this->cat, 'FVRCP', 1);
        $summary = app(VaccinationReminderSummary::class);
        $dates = [$first->id => $first->due_at->toDateString()];
        $single = new VaccinationReminderMail($this->owner, NotificationType::VACCINATION_REMINDER, $summary->forDelivery($this->owner, $dates));
        $single->assertSeeInHtml('Custom reminder for Miu ('.$this->cat->id.'), FVRCP on '.$dates[$first->id]);
        $single->assertSeeInHtml('Miu is due for FVRCP');
        $single->assertDontSeeInHtml('Private notes');

        $second = $this->vaccination($this->cat, 'Rabies', 2);
        $dates[$second->id] = $second->due_at->toDateString();
        $grouped = new VaccinationReminderMail($this->owner, NotificationType::VACCINATION_REMINDER, $summary->forDelivery($this->owner, $dates));
        $grouped->assertSeeInOrderInHtml(['Miu', 'FVRCP', 'Rabies', 'View vaccinations']);
        $grouped->assertDontSeeInHtml('{{ $pet');
        $grouped->assertDontSeeInHtml('Private notes');
    }

    public static function locales(): array
    {
        return [['en'], ['es'], ['ru'], ['uk'], ['vi']];
    }

    #[DataProvider('locales')]
    public function test_single_reminder_is_localized_and_escaped_in_each_channel(string $locale): void
    {
        config()->set('telegram.user_bot.token', 'test-token');
        $this->owner->update(['locale' => $locale, 'telegram_chat_id' => '123']);
        NotificationPreference::updatePreference($this->owner, NotificationType::VACCINATION_REMINDER->value, true, true, true);
        $telegram = $this->mock(Telegram::class);
        $telegram->shouldReceive('setToken')->andReturnSelf();
        $telegram->shouldReceive('sendMessage')->andReturn(new Response(200));

        $this->vaccination($this->cat, 'A & B', 1);
        $this->artisan('reminders:vaccinations')->assertSuccessful();
        $bell = Notification::bellVisible()->sole();
        $text = __('messages.emails.vaccination_reminder.intro', [
            'pet' => 'Miu', 'vaccine' => 'A & B', 'date' => today()->addDay()->locale($locale)->isoFormat('LL'),
        ], $locale);
        $this->assertSame($text, $bell->getBellBody());
        $title = __('messages.emails.vaccination_reminder.title', [], $locale);
        $label = __('messages.emails.vaccination_reminder.view_dates', [], $locale);
        $url = 'http://laravel.test/pets/'.$this->cat->id.'#vaccinations';
        $expected = "<b>{$title}</b>\n\n".e($text)."\n\n<a href=\"{$url}\">{$label}</a>";
        $telegram->shouldHaveReceived('sendMessage')->once()->withArgs(fn (array $params) => $params['text'] === $expected);
        Queue::assertPushed(SendNotificationEmail::class, function (SendNotificationEmail $job) use ($text, $title, $url) {
            $mail = new VaccinationReminderMail($this->owner, NotificationType::VACCINATION_REMINDER, $job->data);
            $mail->assertHasSubject($title);
            $mail->assertSeeInHtml($text);
            $mail->assertSeeInHtml($url);

            return true;
        });
    }
}
