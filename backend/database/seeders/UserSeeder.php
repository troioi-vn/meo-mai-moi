<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Throwable;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $superAdminRole = Role::where('name', 'super_admin')->first();
        $adminRole = Role::where('name', 'admin')->first();

        $adminEmail = config('seeder.admin_email');
        $adminPassword = config('seeder.admin_password');
        $adminName = config('seeder.admin_name');
        $demoEmail = config('demo.user_email');
        $demoName = config('demo.user_name');
        $demoPassword = config('demo.user_password');

        if (config('demo.mailer_profile') === 'mailgun' && (! $adminPassword || $adminPassword === 'password')) {
            throw new \RuntimeException('Set a private seed administrator password for the public demo.');
        }

        // Create or update super admin
        $admin = User::firstOrCreate(
            ['email' => $adminEmail],
            [
                'name' => $adminName,
                'password' => Hash::make($adminPassword),
                'email_verified_at' => now(),
            ]
        );

        $adminUpdates = [];

        if ($admin->name !== $adminName) {
            $adminUpdates['name'] = $adminName;
        }

        if (! Hash::check($adminPassword, $admin->password)) {
            $adminUpdates['password'] = Hash::make($adminPassword);
        }

        if (is_null($admin->email_verified_at)) {
            $adminUpdates['email_verified_at'] = now();
        }

        if (! empty($adminUpdates)) {
            $admin->fill($adminUpdates);
            $admin->save();
        }

        if ($superAdminRole && ! $admin->hasRole($superAdminRole)) {
            $admin->assignRole($superAdminRole);
        }

        // Only the isolated test stack needs predictable fixture logins.
        $fixturePassword = static fn (): string => config('demo.mailer_profile') === 'mailgun'
            ? Str::random(48)
            : 'password';

        // Create admin user
        $user1 = User::updateOrCreate(
            ['email' => 'user1@'.config('seeder.fixture_domain')],
            [
                'name' => 'Support 🐱',
                'password' => Hash::make($fixturePassword()),
                'email_verified_at' => now(),
            ]
        );
        $user1->assignRole($adminRole);

        User::updateOrCreate(
            ['email' => 'invitee@'.config('seeder.fixture_domain')],
            [
                'name' => 'Trusted Friend',
                'password' => Hash::make($fixturePassword()),
                'email_verified_at' => now(),
            ]
        );

        User::updateOrCreate(
            ['email' => 'telegram_5612904335@telegram.meo-mai-moi.local'],
            [
                'name' => 'Telegram Placeholder User',
                'password' => Hash::make($fixturePassword()),
                'email_verified_at' => now(),
            ]
        );

        User::updateOrCreate(
            ['email' => 'password-reset@'.config('seeder.fixture_domain')],
            [
                'name' => 'Password Reset Test User',
                'password' => Hash::make($fixturePassword()),
                'email_verified_at' => now(),
            ]
        );

        $demoUser = User::updateOrCreate(
            ['email' => $demoEmail],
            [
                'name' => $demoName,
                'password' => Hash::make($demoPassword),
                'email_verified_at' => now(),
            ]
        );

        $demoUpdates = [];

        if ($demoUser->name !== $demoName) {
            $demoUpdates['name'] = $demoName;
        }

        if (! Hash::check($demoPassword, $demoUser->password)) {
            $demoUpdates['password'] = Hash::make($demoPassword);
        }

        if (is_null($demoUser->email_verified_at)) {
            $demoUpdates['email_verified_at'] = now();
        }

        if ($demoUser->locale !== 'en') {
            $demoUpdates['locale'] = 'en';
        }

        if (! empty($demoUpdates)) {
            $demoUser->fill($demoUpdates);
            $demoUser->save();
        }

        $this->attachDemoAvatar($demoUser);

        // Create 3 regular users using factory
        for ($i = 1; $i <= 3; $i++) {
            User::factory()->create([
                'password' => Hash::make($fixturePassword()),
                'email_verified_at' => now(),
            ]);
        }
    }

    private function attachDemoAvatar(User $user): void
    {
        if ($user->getMedia('avatar')->isNotEmpty()) {
            return;
        }

        $path = __DIR__.'/assets/demo/demo-user-avatar.jpg';

        if (! is_file($path)) {
            $this->command?->warn("Demo avatar missing: {$path}");

            return;
        }

        try {
            $user->addMedia($path)->preservingOriginal()->toMediaCollection('avatar');
        } catch (Throwable $e) {
            $this->command?->warn('Could not attach demo avatar: '.$e->getMessage());
        }
    }
}
