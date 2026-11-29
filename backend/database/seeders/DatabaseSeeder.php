<?php

namespace Database\Seeders;

use App\Enums\PetRelationshipType;
use App\Enums\PetSex;
use App\Enums\PetStatus;
use App\Enums\PlacementRequestStatus;
use App\Enums\PlacementRequestType;
use App\Models\MedicalRecord;
use App\Models\Notification;
use App\Models\Pet;
use App\Models\PetMicrochip;
use App\Models\PetRelationship;
use App\Models\PetType;
use App\Models\PlacementRequest;
// use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use App\Models\User;
use App\Models\VaccinationRecord;
use App\Models\WeightHistory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            CurrencySeeder::class,
            CitySeeder::class, // Seed base city list (ISO country code stored on cities)
            CountrySeeder::class, // Seed ISO country catalog with phone prefixes
            PetTypeSeeder::class, // Add pet types first
            CategorySeeder::class, // Add categories after pet types
            RolesAndPermissionsSeeder::class,
            UserSeeder::class,
            HelperProfileSeeder::class,
            ShieldSeeder::class,
            NotificationPreferenceSeeder::class,
            EmailConfigurationSeeder::class,
            NotificationTemplateSeeder::class,
        ]);

        // Ensure sample pet images are available.
        $seedImageDir = base_path('database/seed_images');

        $publicPetsDir = storage_path('app/public/pets');
        if (! is_dir($publicPetsDir)) {
            @mkdir($publicPetsDir, 0775, true);
        }

        $expectedImages = [
            'bird.png',
            'cat-1.png', 'cat-2.png', 'cat-3.png', 'cat-4.png',
            'dog-1.png', 'dog-2.png', 'dog-3.png', 'dog-4.png',
        ];

        if (is_dir($seedImageDir)) {
            foreach ($expectedImages as $file) {
                $src = $seedImageDir.DIRECTORY_SEPARATOR.$file;
                $dest = $publicPetsDir.DIRECTORY_SEPARATOR.$file;
                if (file_exists($src)) {
                    try {
                        copy($src, $dest);
                    } catch (\Throwable $e) {
                        echo "Failed to copy seed image {$file}: {$e->getMessage()}".PHP_EOL;
                    }
                }
            }
        }

        // Get pet types
        $catType = PetType::where('slug', 'cat')->first();
        $dogType = PetType::where('slug', 'dog')->first();
        $birdType = PetType::where('slug', 'bird')->first();
        $demoUser = User::where('email', config('demo.user_email'))->first();

        // Get normal users (non-admins)
        $normalUsers = User::whereDoesntHave('roles', function ($query): void {
            $query->whereIn('name', ['admin', 'super_admin']);
        })
            ->where('email', '!=', config('demo.user_email'))
            ->orderBy('id')
            ->get();

        if ($demoUser && $catType && $dogType) {
            $this->seedDemoExperience($demoUser, $catType, $dogType, $normalUsers->first());
        }

        if ($normalUsers->count() >= 3) {
            $user1 = $normalUsers[0];
            $user2 = $normalUsers[1];
            $user3 = $normalUsers[2];

            // User 1: 2 cats
            $user1Cats = [];
            for ($i = 1; $i <= 2; $i++) {
                $pet = $this->createPet($user1, $catType, "cat-{$i}.png");
                $user1Cats[] = $pet;
                $this->addWeightHistory($pet, $i === 1 ? 50 : rand(3, 5));
                $this->addVaccinations($pet, 2);

                $this->createPlacementRequest($user1, $pet);
            }

            // User 2: 2 dogs
            for ($i = 1; $i <= 2; $i++) {
                $pet = $this->createPet($user2, $dogType, "dog-{$i}.png");
                $this->addWeightHistory($pet, rand(3, 5));

                $this->createPlacementRequest($user2, $pet);
            }

            // User 3: 2 cats, 2 dogs, 1 bird
            for ($i = 1; $i <= 2; $i++) {
                $pet = $this->createPet($user3, $catType, 'cat-'.($i + 2).'.png');
                $this->addWeightHistory($pet, rand(3, 5));

                $this->createPlacementRequest($user3, $pet);
            }
            for ($i = 1; $i <= 2; $i++) {
                $pet = $this->createPet($user3, $dogType, 'dog-'.($i + 2).'.png');
                $this->addWeightHistory($pet, rand(3, 5));

                $this->createPlacementRequest($user3, $pet);
            }
            $this->createPet($user3, $birdType, 'bird.png');
        }

        $this->call([DemoLedgerSeeder::class, DemoHabitSeeder::class]);
    }

    private function seedDemoExperience(User $demoUser, PetType $catType, PetType $dogType, ?User $partnerUser): void
    {
        $petSpecs = [
            [
                'name' => 'Lantern',
                'type' => $catType,
                'image' => 'cat-1.png',
                'attributes' => [
                    'sex' => PetSex::MALE,
                    'city' => 'Ho Chi Minh City',
                    'country' => 'VN',
                    'description' => 'An outgoing young tomcat who treats every visitor like a long-lost friend.',
                ],
                'weight_count' => 8,
                'vaccinations' => 2,
                'placement' => 'Playful and social. Looking for an indoor home with plenty of climbing spots.',
                'microchip' => ['chip_number' => '985141000111222', 'issuer' => 'Found Animals'],
            ],
            [
                'name' => 'Bao',
                'type' => $catType,
                'image' => 'cat-2.png',
                'attributes' => [
                    'sex' => PetSex::FEMALE,
                    'city' => 'Da Nang',
                    'country' => 'VN',
                    'description' => 'A senior rescue with kidney support needs and a talent for winning over quiet households.',
                ],
                'weight_count' => 10,
                'vaccinations' => 3,
                'placement' => 'Calm companion. Best matched with an adopter comfortable managing routine medication.',
                'medical_records' => [
                    ['record_type' => 'treatment', 'description' => 'Routine senior wellness panel with stable kidney values.', 'record_date' => now()->subMonths(4), 'vet_name' => 'Dr. Linh Tran'],
                    ['record_type' => 'medication', 'description' => 'Started renal support supplements and hydration plan.', 'record_date' => now()->subMonths(2), 'vet_name' => 'Dr. Linh Tran'],
                ],
                'microchip' => ['chip_number' => '985141000333444', 'issuer' => 'HomeAgain'],
            ],
            [
                'name' => 'Pandan',
                'type' => $dogType,
                'image' => 'dog-1.png',
                'attributes' => [
                    'sex' => PetSex::FEMALE,
                    'city' => 'Can Tho',
                    'country' => 'VN',
                    'description' => 'Gentle medium-sized dog currently thriving in foster care and ready for meet-and-greets.',
                ],
                'weight_count' => 6,
                'vaccinations' => 2,
                'placement' => 'Doing great in foster. Looking for a patient family and a secure yard.',
                'fostered_by_demo' => true,
            ],
            [
                'name' => 'Mochi',
                'type' => $catType,
                'image' => 'cat-3.png',
                'attributes' => [
                    'sex' => PetSex::MALE,
                    'city' => 'Hanoi',
                    'country' => 'VN',
                    'description' => 'A bouncy kitten who loves wand toys, shoulder rides, and posing for photos.',
                ],
                'weight_count' => 5,
                'vaccinations' => 1,
                'placement' => 'Young and adaptable. Ideal for a home ready for kitten energy.',
            ],
        ];

        foreach ($petSpecs as $spec) {
            $owner = ! empty($spec['fostered_by_demo']) && $partnerUser ? $partnerUser : $demoUser;

            $pet = Pet::updateOrCreate(
                [
                    'created_by' => $owner->id,
                    'name' => $spec['name'],
                ],
                [
                    'pet_type_id' => $spec['type']->id,
                    'sex' => $spec['attributes']['sex'],
                    'country' => $spec['attributes']['country'],
                    'city' => $spec['attributes']['city'],
                    'description' => $spec['attributes']['description'],
                    'status' => PetStatus::ACTIVE,
                ],
            );

            $this->attachSeedImage($pet, $spec['image']);
            $this->replaceWeightHistory($pet, $spec['weight_count']);
            $this->replaceVaccinations($pet, $spec['vaccinations']);
            $this->replacePlacementRequest($owner, $pet, $spec['placement']);
            $this->replaceMedicalRecords($pet, $spec['medical_records'] ?? []);
            $this->replaceMicrochip($pet, $spec['microchip'] ?? null);

            if (! empty($spec['fostered_by_demo'])) {
                PetRelationship::updateOrCreate(
                    [
                        'user_id' => $demoUser->id,
                        'pet_id' => $pet->id,
                        'relationship_type' => PetRelationshipType::FOSTER,
                        'end_at' => null,
                    ],
                    [
                        'start_at' => now()->subWeeks(3),
                        'created_by' => $owner->id,
                    ],
                );
            }
        }

        $this->replaceDemoNotifications($demoUser);
    }

    private function createPet(User $user, PetType $type, string $imageName): Pet
    {
        $pet = Pet::factory()->create([
            'created_by' => $user->id,
            'pet_type_id' => $type->id,
        ]);

        $fullPath = storage_path("app/public/pets/{$imageName}");
        if (file_exists($fullPath)) {
            try {
                $pet->addMedia($fullPath)
                    ->preservingOriginal()
                    ->toMediaCollection('photos');
            } catch (\Exception $e) {
                echo "Failed to add photo {$imageName} for pet {$pet->id}: ".$e->getMessage().PHP_EOL;
            }
        }

        return $pet;
    }

    private function attachSeedImage(Pet $pet, string $imageName): void
    {
        $photos = $pet->getMedia('photos');
        $seedImages = ['bird.png', 'cat-1.png', 'cat-2.png', 'cat-3.png', 'cat-4.png', 'dog-1.png', 'dog-2.png', 'dog-3.png', 'dog-4.png'];
        // Refresh stale seed photos, but preserve photos uploaded while exploring the demo.
        if ($photos->contains('file_name', $imageName) || $photos->contains(fn ($photo) => ! in_array($photo->file_name, $seedImages, true))) {
            return;
        }

        $fullPath = storage_path("app/public/pets/{$imageName}");
        if (! file_exists($fullPath)) {
            return;
        }

        try {
            $pet->addMedia($fullPath)
                ->preservingOriginal()
                ->toMediaCollection('photos');
            foreach ($photos as $photo) {
                $photo->delete();
            }
        } catch (\Exception $e) {
            echo "Failed to add photo {$imageName} for pet {$pet->id}: ".$e->getMessage().PHP_EOL;
        }
    }

    private function addWeightHistory(Pet $pet, int $count): void
    {
        $slug = $pet->petType->slug ?? 'cat';
        if ($slug === 'bird') {
            return;
        }

        // Only seed realistic weight histories for cats and dogs.
        if (! in_array($slug, ['cat', 'dog'], true)) {
            return;
        }

        $count = max(1, $count);

        // Keep consecutive measurements stable (<= 3% change per record).
        $maxStepChange = 0.03;

        // Species-specific realistic ranges (kg) and a typical adult baseline.
        // Note: these are intentionally conservative to avoid outliers in demo data.
        if ($slug === 'cat') {
            $minKg = 2.6;
            $maxKg = 6.8;
            $baseWeight = 3.6 + (rand(0, 18) / 10); // 3.6 - 5.4 kg
            $baseBandMin = $baseWeight * 0.88;
            $baseBandMax = $baseWeight * 1.12;
        } else { // dog
            $minKg = 4.0;
            $maxKg = 32.0;
            $baseWeight = 9.0 + (rand(0, 190) / 10); // 9.0 - 28.0 kg
            $baseBandMin = $baseWeight * 0.85;
            $baseBandMax = $baseWeight * 1.15;
        }

        // Start close to baseline.
        $currentWeight = $baseWeight * (1 + (rand(-15, 15) / 1000)); // +/- 1.5%

        // Generate evenly spaced dates starting from 5 years ago
        $startDate = now()->subYears(5)->startOfDay();
        $daysPerRecord = (int) (1825 / max($count, 1)); // Spread evenly across 5 years

        for ($i = 0; $i < $count; $i++) {
            $recordDate = $startDate->copy()->addDays($i * $daysPerRecord);

            // Create a gentle trend over time:
            // - early period: slight growth
            // - middle: mostly stable
            // - later: tiny drift (could be up or down)
            $t = $count > 1 ? ($i / ($count - 1)) : 0.0;

            $drift = match (true) {
                $t < 0.15 => rand(0, 12) / 1000,      // 0.0% .. +1.2%
                $t > 0.85 => rand(-8, 8) / 1000,      // -0.8% .. +0.8%
                default => rand(-4, 4) / 1000,        // -0.4% .. +0.4%
            };

            $noise = rand(-10, 10) / 1000; // -1.0% .. +1.0%

            $changePercent = $drift + $noise;
            $changePercent = max(-$maxStepChange, min($maxStepChange, $changePercent));
            $currentWeight = $currentWeight * (1 + $changePercent);

            // Hard clamp to species limits and also keep within a tighter band around baseline.
            $minWeight = max($minKg, $baseBandMin);
            $maxWeight = min($maxKg, $baseBandMax);
            $currentWeight = max($minWeight, min($maxWeight, $currentWeight));

            WeightHistory::create([
                'pet_id' => $pet->id,
                'record_date' => $recordDate->toDateString(),
                'weight_kg' => round($currentWeight, 2),
            ]);
        }
    }

    private function replaceWeightHistory(Pet $pet, int $count): void
    {
        WeightHistory::where('pet_id', $pet->id)->delete();
        $this->addWeightHistory($pet, $count);
    }

    private function addVaccinations(Pet $pet, int $count): void
    {
        for ($i = 0; $i < $count; $i++) {
            VaccinationRecord::factory()->create([
                'pet_id' => $pet->id,
                'administered_at' => now()->subMonths(($i + 1) * 6),
                'due_at' => now()->addMonths(6 - ($i * 6)),
            ]);
        }
    }

    private function replaceVaccinations(Pet $pet, int $count): void
    {
        VaccinationRecord::where('pet_id', $pet->id)->delete();
        $this->addVaccinations($pet, $count);
    }

    private function createPlacementRequest(User $user, Pet $pet): void
    {
        $slug = strtolower((string) ($pet->petType->slug ?? ''));
        if ($slug === 'bird') {
            return;
        }

        PlacementRequest::create([
            'user_id' => $user->id,
            'pet_id' => $pet->id,
            'request_type' => PlacementRequestType::PERMANENT,
            'status' => PlacementRequestStatus::OPEN,
            'notes' => 'Looking for a permanent home',
            'expires_at' => now()->addMonths(3),
            'start_date' => now()->addWeek(),
            'end_date' => null,
        ]);
    }

    private function replacePlacementRequest(User $user, Pet $pet, string $notes): void
    {
        PlacementRequest::where('pet_id', $pet->id)->delete();

        $slug = strtolower((string) ($pet->petType->slug ?? ''));
        if ($slug === 'bird') {
            return;
        }

        PlacementRequest::create([
            'user_id' => $user->id,
            'pet_id' => $pet->id,
            'request_type' => PlacementRequestType::PERMANENT,
            'status' => PlacementRequestStatus::OPEN,
            'notes' => $notes,
            'expires_at' => now()->addMonths(2),
            'start_date' => now()->addDays(10),
            'end_date' => null,
        ]);
    }

    /**
     * @param  list<array{record_type: string, description: string, record_date: Carbon, vet_name: string}>  $records
     */
    private function replaceMedicalRecords(Pet $pet, array $records): void
    {
        MedicalRecord::where('pet_id', $pet->id)->delete();

        foreach ($records as $record) {
            MedicalRecord::create([
                'pet_id' => $pet->id,
                'record_type' => $record['record_type'],
                'description' => $record['description'],
                'record_date' => $record['record_date']->toDateString(),
                'vet_name' => $record['vet_name'],
            ]);
        }
    }

    /**
     * @param  array{chip_number: string, issuer: string}|null  $microchip
     */
    private function replaceMicrochip(Pet $pet, ?array $microchip): void
    {
        PetMicrochip::where('pet_id', $pet->id)->delete();

        if ($microchip === null) {
            return;
        }

        PetMicrochip::create([
            'pet_id' => $pet->id,
            'chip_number' => $microchip['chip_number'],
            'issuer' => $microchip['issuer'],
            'implanted_at' => now()->subYear()->toDateString(),
        ]);
    }

    private function replaceDemoNotifications(User $demoUser): void
    {
        Notification::where('user_id', $demoUser->id)
            ->where('type', 'system_announcement')
            ->delete();

        Notification::create([
            'user_id' => $demoUser->id,
            'type' => 'system_announcement',
            'message' => 'Welcome to the public demo. This account resets regularly so you can explore safely.',
            'link' => '/pets',
            'data' => ['channel' => 'in_app', 'title' => 'Demo account ready'],
            'delivered_at' => now()->subMinutes(10),
            'read_at' => null,
            'is_read' => false,
        ]);

        Notification::create([
            'user_id' => $demoUser->id,
            'type' => 'system_announcement',
            'message' => 'Bao has a senior-care summary waiting in the medical records tab.',
            'link' => '/pets',
            'data' => ['channel' => 'in_app', 'title' => 'Try a deeper record view'],
            'delivered_at' => now()->subMinutes(5),
            'read_at' => now()->subMinutes(2),
            'is_read' => true,
        ]);
    }
}
