<?php

declare(strict_types=1);

namespace App\Filament\Widgets;

use App\Filament\Widgets\Concerns\CountsCreatedRecords;
use App\Models\Pet;
use App\Models\PlacementRequest;
use App\Models\User;
use Filament\Widgets\ChartWidget;
use Illuminate\Database\Eloquent\Model;

class CommunityGrowthChart extends ChartWidget
{
    use CountsCreatedRecords;

    public const WEEKS = 12;

    protected ?string $heading = 'Created per week';

    protected ?string $description = 'Last 12 weeks, the current one included';

    protected static ?int $sort = 2;

    protected int|string|array $columnSpan = 'full';

    protected ?string $maxHeight = '260px';

    protected function getData(): array
    {
        $start = now()->startOfWeek()->subWeeks(self::WEEKS - 1);

        $labels = collect(range(0, self::WEEKS - 1))
            ->map(fn (int $offset): string => $start->copy()->addWeeks($offset)->format('M j'))
            ->all();

        return [
            'datasets' => [
                $this->dataset('Users', User::class, '59, 130, 246'),
                $this->dataset('Pets', Pet::class, '236, 72, 153'),
                $this->dataset('Placement requests', PlacementRequest::class, '245, 158, 11'),
            ],
            'labels' => $labels,
        ];
    }

    /**
     * @param  class-string<Model>  $model
     * @return array<string, mixed>
     */
    private function dataset(string $label, string $model, string $rgb): array
    {
        return [
            'label' => $label,
            'data' => $this->weeklyCreatedCounts($model, self::WEEKS),
            'borderColor' => "rgb({$rgb})",
            'backgroundColor' => "rgba({$rgb}, 0.1)",
            'borderWidth' => 2,
            'tension' => 0.3,
        ];
    }

    protected function getType(): string
    {
        return 'line';
    }

    protected function getOptions(): array
    {
        return [
            'plugins' => [
                'legend' => ['display' => true, 'position' => 'bottom'],
            ],
            'scales' => [
                'y' => ['beginAtZero' => true, 'ticks' => ['precision' => 0]],
            ],
            'interaction' => ['intersect' => false, 'mode' => 'index'],
        ];
    }
}
