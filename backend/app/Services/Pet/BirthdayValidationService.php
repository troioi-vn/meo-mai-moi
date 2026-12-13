<?php

declare(strict_types=1);

namespace App\Services\Pet;

use Carbon\Carbon;
use Carbon\CarbonInterface;
use Exception;
use Illuminate\Support\MessageBag;

class BirthdayValidationService
{
    /**
     * @return array<string, string>
     */
    public function componentRules(CarbonInterface $latestBirthday): array
    {
        return [
            'birthday_precision' => 'nullable|in:day,month,year,unknown',
            'birthday_year' => 'nullable|integer|min:1900|max:'.$latestBirthday->year,
            'birthday_month' => 'nullable|integer|min:1|max:12',
            'birthday_day' => 'nullable|integer|min:1|max:31',
        ];
    }

    /**
     * @param  array<string, mixed>  $input
     */
    public function validatePrecision(array $input, CarbonInterface $latestBirthday, MessageBag $errors): void
    {
        $precision = $input['birthday_precision'] ?? null;
        $legacyBirthday = $input['birthday'] ?? null;
        $year = $input['birthday_year'] ?? null;
        $month = $input['birthday_month'] ?? null;
        $day = $input['birthday_day'] ?? null;

        if (! $precision) {
            // If none of birthday / components provided, that's fine (unknown)
            if ($legacyBirthday || $year || $month || $day) {
                // Components without precision not allowed
                $errors->add('birthday_precision', 'birthday_precision is required when providing birthday components.');
            }

            return;
        }

        switch ($precision) {
            case 'unknown':
                if ($legacyBirthday || $year || $month || $day) {
                    $errors->add('birthday_precision', 'No date components allowed when precision is unknown.');
                }
                break;
            case 'year':
                if (! $year) {
                    $errors->add('birthday_year', 'birthday_year is required for year precision.');
                }
                if ($month || $day) {
                    $errors->add('birthday_month', 'Remove month/day for year precision.');
                }
                if ($year && $year > $latestBirthday->year) {
                    $errors->add('birthday_year', 'Year cannot be in the future.');
                }
                break;
            case 'month':
                if (! $year || ! $month) {
                    $errors->add('birthday_month', 'birthday_year and birthday_month are required for month precision.');
                }
                if ($day) {
                    $errors->add('birthday_day', 'Remove day for month precision.');
                }
                if ($year && $month) {
                    $date = Carbon::create($year, $month, 1, 0, 0, 0);
                    if ($date->toDateString() > $latestBirthday->toDateString()) {
                        $errors->add('birthday_month', 'Month cannot be in the future.');
                    }
                }
                break;
            case 'day':
                if ($legacyBirthday) {
                    break;
                }
                if (! ($year && $month && $day)) {
                    $errors->add('birthday_day', 'birthday_year, birthday_month and birthday_day are required for day precision.');
                    break;
                }
                try {
                    $date = Carbon::create($year, $month, $day, 0, 0, 0);
                    if ($date->toDateString() > $latestBirthday->toDateString()) {
                        $errors->add('birthday_day', 'Birthday cannot be in the future.');
                    }
                } catch (Exception $e) {
                    $errors->add('birthday_day', 'Invalid date combination.');
                }
                break;
        }
    }
}
