<?php

declare(strict_types=1);

namespace App\Filament\Widgets;

use App\Models\Notification;
use Filament\Widgets\StatsOverviewWidget as BaseWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;
use Illuminate\Support\Facades\DB;

class NotificationStatsWidget extends BaseWidget
{
    protected static ?int $sort = 5;

    protected int|string|array $columnSpan = 'full';

    protected ?string $heading = 'Email, last 24 hours';

    protected function getColumns(): int
    {
        return 3;
    }

    protected function getStats(): array
    {
        $last24Hours = now()->subDay();
        $delivered = Notification::where('created_at', '>=', $last24Hours)->delivered()->count();
        $failed = Notification::where('created_at', '>=', $last24Hours)->failed()->count();
        $pending = Notification::pending()->count();

        $attempted = $delivered + $failed;
        $failureRate = $attempted > 0 ? round($failed / $attempted * 100, 1) : 0.0;

        return [
            Stat::make('Delivered', number_format($delivered))
                ->description('Daily delivery rate, last 7 days')
                ->descriptionIcon('heroicon-m-paper-airplane')
                ->color('success')
                ->chart($this->getDeliveryRateChart()),

            Stat::make('Failed', number_format($failed))
                ->description($failureRate.'% of attempts')
                ->descriptionIcon($failed > 0 ? 'heroicon-m-exclamation-triangle' : 'heroicon-m-check-circle')
                ->color($failureRate > 15 ? 'danger' : ($failed > 0 ? 'warning' : 'success')),

            Stat::make('Waiting to send', number_format($pending))
                ->description($this->getQueuedEmailJobsCount().' email jobs in the queue')
                ->descriptionIcon('heroicon-m-clock')
                ->color($pending > 20 ? 'warning' : 'gray'),
        ];
    }

    /**
     * @return list<float>
     */
    protected function getDeliveryRateChart(): array
    {
        // Get delivery rates for the last 7 days
        $data = [];
        for ($i = 6; $i >= 0; $i--) {
            $date = now()->subDays($i)->startOfDay();
            $endDate = $date->copy()->endOfDay();

            $delivered = Notification::whereBetween('created_at', [$date, $endDate])
                ->delivered()
                ->count();
            $total = Notification::whereBetween('created_at', [$date, $endDate])
                ->count();

            $rate = $total > 0 ? round($delivered / $total * 100, 1) : 0;
            $data[] = $rate;
        }

        return $data;
    }

    protected function getQueuedEmailJobsCount(): int
    {
        try {
            // Try to get queued jobs count from the jobs table
            return DB::table('jobs')
                ->where('payload', 'like', '%SendNotificationEmail%')
                ->count();
        } catch (\Exception $e) {
            // If jobs table doesn't exist or query fails, return 0
            return 0;
        }
    }
}
