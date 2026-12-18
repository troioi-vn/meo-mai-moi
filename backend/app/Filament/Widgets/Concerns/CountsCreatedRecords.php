<?php

declare(strict_types=1);

namespace App\Filament\Widgets\Concerns;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Counts how many records were created per day or per week, for the
 * dashboard's growth stats. Soft-deleted records are left out by the
 * models' own scopes, so the numbers match what admins can find.
 */
trait CountsCreatedRecords
{
    /**
     * @param  class-string<Model>  $model
     */
    protected function countCreatedBetween(string $model, Carbon $from, Carbon $to): int
    {
        return $model::query()
            ->where('created_at', '>=', $from)
            ->where('created_at', '<', $to)
            ->count();
    }

    /**
     * One count per day, oldest first, ending today.
     *
     * @param  class-string<Model>  $model
     * @return list<int>
     */
    protected function dailyCreatedCounts(string $model, int $days): array
    {
        $start = now()->startOfDay()->subDays($days - 1);

        $counts = $this->groupedCounts($model::query(), 'DATE(created_at)', $start);

        return collect(range(0, $days - 1))
            ->map(fn (int $offset): int => $counts[$start->copy()->addDays($offset)->toDateString()] ?? 0)
            ->all();
    }

    /**
     * One count per ISO week, oldest first, ending with the current week.
     *
     * @param  class-string<Model>  $model
     * @return list<int>
     */
    protected function weeklyCreatedCounts(string $model, int $weeks): array
    {
        $start = now()->startOfWeek()->subWeeks($weeks - 1);

        $counts = $this->groupedCounts($model::query(), "DATE(DATE_TRUNC('week', created_at))", $start);

        return collect(range(0, $weeks - 1))
            ->map(fn (int $offset): int => $counts[$start->copy()->addWeeks($offset)->toDateString()] ?? 0)
            ->all();
    }

    /**
     * @param  Builder<Model>  $query
     * @return array<string, int>
     */
    private function groupedCounts(Builder $query, string $bucket, Carbon $start): array
    {
        return $query
            ->where('created_at', '>=', $start)
            ->selectRaw("{$bucket} as bucket, count(*) as total")
            ->groupByRaw($bucket)
            ->toBase()
            ->get()
            ->mapWithKeys(fn (object $row): array => [
                Carbon::parse((string) $row->bucket)->toDateString() => (int) $row->total,
            ])
            ->all();
    }
}
