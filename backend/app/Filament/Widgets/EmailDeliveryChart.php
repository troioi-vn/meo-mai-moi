<?php

declare(strict_types=1);

namespace App\Filament\Widgets;

use App\Models\Notification;
use Filament\Widgets\ChartWidget;

class EmailDeliveryChart extends ChartWidget
{
    protected ?string $heading = 'Email delivery, last 7 days';

    protected static ?int $sort = 6;

    protected int|string|array $columnSpan = 'full';

    protected ?string $maxHeight = '220px';

    public static function canView(): bool
    {
        // The chart plots today and the six calendar days before it.
        return Notification::query()->email()->where('created_at', '>=', now()->startOfDay()->subDays(6))->exists();
    }

    protected function getData(): array
    {
        $data = $this->getEmailDeliveryData();

        return [
            'datasets' => [
                [
                    'label' => 'Delivered',
                    'data' => $data['delivered'],
                    'backgroundColor' => 'rgba(34, 197, 94, 0.1)',
                    'borderColor' => 'rgb(34, 197, 94)',
                    'borderWidth' => 2,
                    'fill' => true,
                ],
                [
                    'label' => 'Failed',
                    'data' => $data['failed'],
                    'backgroundColor' => 'rgba(239, 68, 68, 0.1)',
                    'borderColor' => 'rgb(239, 68, 68)',
                    'borderWidth' => 2,
                    'fill' => true,
                ],
                [
                    'label' => 'Pending',
                    'data' => $data['pending'],
                    'backgroundColor' => 'rgba(245, 158, 11, 0.1)',
                    'borderColor' => 'rgb(245, 158, 11)',
                    'borderWidth' => 2,
                    'fill' => true,
                ],
            ],
            'labels' => $data['labels'],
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
                'legend' => [
                    'display' => true,
                    'position' => 'top',
                ],
            ],
            'scales' => [
                'y' => [
                    'beginAtZero' => true,
                    'ticks' => [
                        'precision' => 0,
                    ],
                ],
            ],
            'interaction' => [
                'intersect' => false,
                'mode' => 'index',
            ],
        ];
    }

    /**
     * @return array{delivered: list<int>, failed: list<int>, pending: list<int>, labels: list<string>}
     */
    protected function getEmailDeliveryData(): array
    {
        $delivered = [];
        $failed = [];
        $pending = [];
        $labels = [];

        for ($i = 6; $i >= 0; $i--) {
            $date = now()->subDays($i);
            $startOfDay = $date->copy()->startOfDay();
            $endOfDay = $date->copy()->endOfDay();

            $labels[] = $date->format('M j');

            // Get counts for each status
            $deliveredCount = Notification::query()->email()->whereBetween('created_at', [$startOfDay, $endOfDay])
                ->delivered()
                ->count();
            $delivered[] = $deliveredCount;

            $failedCount = Notification::query()->email()->whereBetween('created_at', [$startOfDay, $endOfDay])
                ->failed()
                ->count();
            $failed[] = $failedCount;

            $pendingCount = Notification::query()->email()->whereBetween('created_at', [$startOfDay, $endOfDay])
                ->pending()
                ->count();
            $pending[] = $pendingCount;
        }

        return [
            'delivered' => $delivered,
            'failed' => $failed,
            'pending' => $pending,
            'labels' => $labels,
        ];
    }
}
