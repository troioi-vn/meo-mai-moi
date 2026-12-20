<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

class DemoFixtureAccessTest extends TestCase
{
    public function test_public_demo_refuses_the_test_admin_password(): void
    {
        config(['demo.mailer_profile' => 'mailgun', 'seeder.admin_password' => 'password']);
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('private seed administrator password');
        $this->seed(UserSeeder::class);
    }

    public function test_public_demo_fixture_admin_has_no_predictable_login(): void
    {
        Storage::fake('public');
        config([
            'demo.mailer_profile' => 'mailgun',
            'seeder.fixture_domain' => 'example.invalid',
            'seeder.admin_email' => 'operator@example.invalid',
            'seeder.admin_password' => bin2hex(random_bytes(24)),
        ]);
        $this->seed([RolesAndPermissionsSeeder::class, UserSeeder::class]);

        $support = User::whereEmail('user1@example.invalid')->firstOrFail();
        $this->assertTrue($support->hasRole('admin'));
        $this->assertFalse(Hash::check('password', $support->password));
        $this->assertTrue(Hash::check(config('seeder.admin_password'), User::whereEmail('operator@example.invalid')->firstOrFail()->password));
    }
}
