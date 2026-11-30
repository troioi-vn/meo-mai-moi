<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\HabitDaySummaryMode;
use App\Enums\HabitValueType;
use App\Enums\PetStatus;
use App\Models\Habit;
use App\Models\HabitEntry;
use App\Models\Pet;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * Two habits for the demo account, shaped like the ones the Catarchy pride uses:
 * a 1-5 "Play" rating summed per day, and a yes/no "Tooth paste" that has lapsed
 * for the last few days. Re-running replaces the entries, so dates stay relative.
 */
class DemoHabitSeeder extends Seeder
{
    private const TIMEZONE = 'Etc/GMT-7';

    private const DAYS = 84;

    public function run(): void
    {
        $user = User::query()->where('email', config('demo.user_email'))->first();
        if ($user === null) {
            return;
        }

        // Every active pet the demo user owns, so this works whatever the pets are
        // called. Lost, deceased and archived pets have left active tracking.
        $pets = $user->ownedPets()
            ->where('pets.status', PetStatus::ACTIVE)
            ->orderBy('pets.id')
            ->get()
            ->keyBy('name');
        if ($pets->isEmpty()) {
            return;
        }

        // Fixed seed: the same grid on every reseed, only shifted to today.
        mt_srand(20261129);
        $today = Carbon::now(self::TIMEZONE)->startOfDay();

        $play = $this->upsertHabit($user, $pets->pluck('id')->all(), [
            'name' => 'Play',
            'value_type' => HabitValueType::INTEGER_SCALE,
            'scale_min' => 1,
            'scale_max' => 5,
            'day_summary_mode' => HabitDaySummaryMode::SUM,
        ]);

        // Give each pet its own level, like a kitten next to a senior.
        $ranges = [[3, 5], [2, 5], [1, 3], [2, 4]];
        $playLevels = [];
        foreach ($pets->keys()->values() as $i => $name) {
            $playLevels[$name] = $ranges[$i % count($ranges)];
        }
        $firstPet = $pets->keys()->first();
        $this->fillEntries($play, $user, $pets->all(), $today, function (string $petName, int $daysAgo) use ($playLevels, $firstPet): ?int {
            if ($daysAgo === 0) {
                // Today is partly logged, so both filled and empty rows show up.
                return $petName === $firstPet ? 4 : null;
            }
            if (mt_rand(1, 100) <= 30) {
                return null;
            }
            [$min, $max] = $playLevels[$petName] ?? [1, 5];

            return mt_rand($min, $max);
        }, skipDay: fn (): bool => mt_rand(1, 100) <= 12);

        $toothPaste = $this->upsertHabit($user, $pets->pluck('id')->all(), [
            'name' => 'Tooth paste',
            'value_type' => HabitValueType::YES_NO,
            'scale_min' => null,
            'scale_max' => null,
            'day_summary_mode' => HabitDaySummaryMode::AVERAGE_SCORED_PETS,
        ]);

        $this->fillEntries($toothPaste, $user, $pets->all(), $today, function (string $petName, int $daysAgo): ?int {
            // Nobody has brushed for the last two days: a lapse next to logged days.
            if ($daysAgo < 2) {
                return null;
            }

            return mt_rand(1, 100) <= 65 ? 1 : null;
        }, skipDay: fn (): bool => mt_rand(1, 100) <= 8);
    }

    /**
     * @param  list<int>  $petIds
     * @param  array<string, mixed>  $attributes
     */
    private function upsertHabit(User $user, array $petIds, array $attributes): Habit
    {
        $habit = Habit::query()->updateOrCreate(
            ['created_by' => $user->id, 'name' => $attributes['name']],
            $attributes + [
                'timezone' => self::TIMEZONE,
                'share_with_coowners' => true,
                'reminder_enabled' => false,
                'reminder_time' => null,
                'reminder_weekdays' => [],
                'archived_at' => null,
            ],
        );
        $habit->pets()->sync($petIds);

        return $habit;
    }

    /**
     * @param  array<string, Pet>  $pets
     * @param  callable(string, int): ?int  $valueFor
     * @param  callable(): bool  $skipDay
     */
    private function fillEntries(Habit $habit, User $user, array $pets, Carbon $today, callable $valueFor, callable $skipDay): void
    {
        HabitEntry::query()->where('habit_id', $habit->id)->delete();

        $rows = [];
        $now = now();
        for ($daysAgo = self::DAYS - 1; $daysAgo >= 0; $daysAgo--) {
            if ($daysAgo > 0 && $skipDay()) {
                continue;
            }
            $date = $today->copy()->subDays($daysAgo)->toDateString();
            foreach ($pets as $name => $pet) {
                $value = $valueFor($name, $daysAgo);
                if ($value === null) {
                    continue;
                }
                $rows[] = [
                    'habit_id' => $habit->id,
                    'pet_id' => $pet->id,
                    'entry_date' => $date,
                    'value_int' => $value,
                    'updated_by_user_id' => $user->id,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }

        foreach (array_chunk($rows, 200) as $chunk) {
            HabitEntry::query()->insert($chunk);
        }
    }
}
