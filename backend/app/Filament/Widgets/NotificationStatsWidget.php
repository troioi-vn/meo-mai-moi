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
        // Outcomes count by when they happened, so an email queued yesterday
        // and sent today after a backlog still shows up as sent today.
        $sent = Notification::query()->email()->where('delivered_at', '>=', $last24Hours)->count();
        $failed = Notification::query()->email()->where('failed_at', '>=', $last24Hours)->count();
        $pending = Notification::query()->email()->pending()->where('created_at', '>=', $last24Hours)->count();

        $attempted = $sent + $failed;
        $failureRate = $attempted > 0 ? round($failed / $attempted * 100, 1) : 0.0;

        return [
            Stat::make('Sent', number_format($sent))
                ->description('Accepted by the mail server · daily rate, last 7 days')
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

            $delivered = Notification::query()->email()->whereBetween('created_at', [$date, $endDate])
                ->delivered()
                ->count();
            $total = Notification::query()->email()->whereBetween('created_at', [$date, $endDate])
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
