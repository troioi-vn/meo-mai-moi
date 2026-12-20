<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ProfileInformationTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_information_can_be_updated(): void
    {
        $this->actingAs($user = User::factory()->create(['email' => 'test@example.com']));

        $this->put('/user/profile-information', [
            'name' => 'Test Name',
            'email' => 'test@example.com',
        ])->assertSessionHasNoErrors();

        $this->assertEquals('Test Name', $user->fresh()->name);
        $this->assertEquals('test@example.com', $user->fresh()->email);
        $this->assertTrue($user->fresh()->hasVerifiedEmail());
    }

    public function test_an_unverified_contact_address_can_still_be_corrected(): void
    {
        Notification::fake();
        $this->actingAs($user = User::factory()->unverified()->create());

        $this->put('/user/profile-information', [
            'name' => 'Test Name',
            'email' => 'test@example.com',
        ])->assertSessionHasNoErrors();

        $this->assertSame('Test Name', $user->refresh()->name);
        $this->assertSame('test@example.com', $user->email);
        $this->assertFalse($user->hasVerifiedEmail());
        Notification::assertCount(1);
    }

    public static function caseEdits(): array
    {
        return [
            'Fortify verified' => ['/user/profile-information', true],
            'SPA verified' => ['/api/users/me', true],
            'Fortify unverified' => ['/user/profile-information', false],
            'SPA unverified' => ['/api/users/me', false],
        ];
    }

    #[DataProvider('caseEdits')]
    public function test_case_only_edits_preserve_the_address_and_verification(string $route, bool $verified): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'Linh@example.org', 'email_verified_at' => $verified ? now() : null]);
        $verifiedAt = $user->refresh()->email_verified_at;

        $this->actingAs($user)->putJson($route, ['name' => 'Linh', 'email' => 'linh@EXAMPLE.org'])->assertSuccessful();

        $this->assertSame('Linh', $user->refresh()->name);
        $this->assertSame('Linh@example.org', $user->email);
        $this->assertEquals($verifiedAt, $user->email_verified_at);
        Notification::assertNothingSent();
    }

    public static function protectedAddresses(): array
    {
        return [
            'verified email' => ['verified@example.org', 'new@example.org', true],
            'Telegram setup bypass' => ['telegram_123@telegram.meo-mai-moi.local', 'new@example.org', true],
            'placeholder as contact email' => ['typo@example.org', 'telegram_123@telegram.meo-mai-moi.local', false],
        ];
    }

    #[DataProvider('protectedAddresses')]
    public function test_fortify_cannot_replace_a_verified_address_or_set_a_placeholder(string $address, string $replacement, bool $verified): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => $address, 'email_verified_at' => $verified ? now() : null]);
        $this->actingAs($user)->putJson('/user/profile-information', [
            'name' => $user->name,
            'email' => $replacement,
        ])->assertUnprocessable()->assertJsonPath('errors.email.0', __('messages.auth.email_change_forbidden_verified'));

        $this->assertSame($address, $user->refresh()->email);
        $this->assertSame($verified, $user->hasVerifiedEmail());
        Notification::assertNothingSent();
    }
}
