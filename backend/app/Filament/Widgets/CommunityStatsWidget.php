<?php

declare(strict_types=1);

namespace App\Filament\Widgets;

use App\Enums\PlacementRequestStatus;
use App\Filament\Widgets\Concerns\CountsCreatedRecords;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\User;
use Filament\Widgets\StatsOverviewWidget as BaseWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;
use Illuminate\Database\Eloquent\Model;

/**
 * Growth at a glance: what was created in the last 30 days, compared with
 * the 30 days before, with a daily sparkline.
 */
class CommunityStatsWidget extends BaseWidget
{
    use CountsCreatedRecords;

    public const PERIOD_DAYS = 30;

    protected static ?int $sort = 1;

    protected int|string|array $columnSpan = 'full';

    protected ?string $heading = 'Last 30 days';

    protected function getColumns(): int
    {
        return 3;
    }

    protected function getStats(): array
    {
        $openRequests = PlacementRequest::query()
            ->where('status', PlacementRequestStatus::OPEN)
            ->count();

        return [
            $this->growthStat('New users', User::class, User::query()->count().' in total')
                ->icon('heroicon-o-users'),
            $this->growthStat('New pets', Pet::class, Pet::query()->count().' in total')
                ->icon('heroicon-o-heart'),
            $this->growthStat('New placement requests', PlacementRequest::class, $openRequests.' open now')
                ->icon('heroicon-o-home'),
        ];
    }

    /**
     * @param  class-string<Model>  $model
     */
    private function growthStat(string $label, string $model, string $context): Stat
    {
        // Same window as the sparkline: today and the 29 days before it.
        $periodStart = now()->startOfDay()->subDays(self::PERIOD_DAYS - 1);
        $previousStart = $periodStart->copy()->subDays(self::PERIOD_DAYS);

        $current = $model::query()->where('created_at', '>=', $periodStart)->count();
        $previous = $this->countCreatedBetween($model, $previousStart, $periodStart);

        [$trend, $icon, $color] = match (true) {
            $current > $previous => [$this->formatChange($current, $previous), 'heroicon-m-arrow-trending-up', 'success'],
            $current < $previous => [$this->formatChange($current, $previous), 'heroicon-m-arrow-trending-down', 'danger'],
            default => ['same as before', 'heroicon-m-minus', 'gray'],
        };

        return Stat::make($label, number_format($current))
            ->description("{$trend} · {$context}")
            ->descriptionIcon($icon)
            ->color($color)
            ->chart(array_map(floatval(...), $this->dailyCreatedCounts($model, self::PERIOD_DAYS)));
    }

    private function formatChange(int $current, int $previous): string
    {
        if ($previous === 0) {
            return 'up from 0';
        }

        $percent = (int) round(($current - $previous) / $previous * 100);

        return ($percent > 0 ? '+' : '').$percent.'% vs previous 30 days';
    }
}
