<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Filament\Resources\NotificationTemplateResource\Pages\EditNotificationTemplate;
use App\Filament\Resources\NotificationTemplateResource\Pages\ListNotificationTemplates;
use App\Models\NotificationTemplate;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Filament\Actions\Testing\TestAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Mail;
use Livewire\Livewire;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class NotificationTemplateLocaleTest extends TestCase
{
    use RefreshDatabase;

    private const KEY = 'messages.emails.vaccination_reminder.title';

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolesAndPermissionsSeeder::class);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $this->actingAs($admin);
    }

    #[Test]
    public function the_preview_uses_the_language_chosen_in_the_form(): void
    {
        $template = $this->template('vi');

        Livewire::test(EditNotificationTemplate::class, ['record' => $template->id])
            ->fillForm(['locale' => 'es'])
            ->mountAction(TestAction::make('preview')->schemaComponent())
            ->assertMountedActionModalSee(__(self::KEY, [], 'es'))
            ->assertMountedActionModalDontSee(__(self::KEY, [], 'en'));

        $this->assertSame('en', app()->getLocale());
    }

    #[Test]
    public function the_test_email_uses_the_language_of_the_template(): void
    {
        Mail::fake();

        Livewire::test(ListNotificationTemplates::class)
            ->callAction(TestAction::make('send_test')->table($this->template('es')))
            ->assertNotified('Test email sent');

        Mail::assertSent(Mailable::class, function (Mailable $mail): bool {
            $mail->assertHasSubject(__(self::KEY, [], 'es'));
            $mail->assertSeeInHtml(__(self::KEY, [], 'es'));

            return true;
        });
        $this->assertSame('en', app()->getLocale());
    }

    private function template(string $locale): NotificationTemplate
    {
        return NotificationTemplate::query()->create([
            'type' => 'vaccination_reminder',
            'channel' => 'email',
            'locale' => $locale,
            'engine' => 'blade',
            'status' => 'active',
            'subject_template' => "{{ __('".self::KEY."') }}",
            'body_template' => "<p>{{ __('".self::KEY."') }}</p>",
        ]);
    }
}
