<?php

declare(strict_types=1);

namespace App\Filament\Widgets;

use App\Filament\Pages\QueueOperations;
use App\Models\EmailConfiguration;
use App\Models\Notification;
use Filament\Widgets\Widget;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class EmailSystemAlertsWidget extends Widget
{
    protected string $view = 'filament.widgets.email-system-alerts';

    protected static ?int $sort = 3;

    protected int|string|array $columnSpan = 'full';

    /**
     * Shown only when something needs attention: a healthy mail system
     * doesn't need a card saying so.
     */
    public static function canView(): bool
    {
        return (new self)->getSystemAlerts() !== [];
    }

    public function getViewData(): array
    {
        $alerts = $this->getSystemAlerts();
        $hasDanger = collect($alerts)->contains('type', 'danger');

        return [
            'alerts' => $alerts,
            'hasAlerts' => count($alerts) > 0,
            'hasDanger' => $hasDanger,
        ];
    }

    /**
     * @return list<array{type: string, title: string, message: string, action: string, action_url: string}>
     */
    protected function getSystemAlerts(): array
    {
        $alerts = [];

        // Check for no active email configurations
        $activeConfigs = EmailConfiguration::active()->count();
        if ($activeConfigs === 0) {
            $alerts[] = [
                'type' => 'danger',
                'title' => 'No Active Email Configuration',
                'message' => 'No email configurations are currently active. Email delivery is disabled.',
                'action' => 'Configure Email',
                'action_url' => route('filament.admin.resources.email-configurations.index'),
            ];
        }

        // Check for high failure rate in last 24 hours
        $last24Hours = now()->subDay();
        // Email only: in-app notifications (and fallbacks for failed emails)
        // would dilute the rate and could hide a real email outage.
        $recentFailed = Notification::query()->email()->where('created_at', '>=', $last24Hours)->failed()->count();
        $recentTotal = Notification::query()->email()->where('created_at', '>=', $last24Hours)->count();

        if ($recentTotal > 10) { // Only alert if we have significant volume
            $failureRate = $recentFailed / $recentTotal * 100;
            if ($failureRate > 20) {
                $alerts[] = [
                    'type' => 'danger',
                    'title' => 'High Email Failure Rate',
                    'message' => sprintf(
                        'Email failure rate is %.1f%% in the last 24 hours (%d failed out of %d total).',
                        $failureRate,
                        $recentFailed,
                        $recentTotal
                    ),
                    'action' => 'View Failed Notifications',
                    'action_url' => route('filament.admin.resources.notifications.index', [
                        'tableFilters' => ['delivery_status' => ['value' => 'failed']],
                    ]),
                ];
            }
        }

        // Check for stuck email jobs in queue
        try {
            $stuckJobs = DB::table('jobs')
                ->where('payload', 'like', '%SendNotificationEmail%')
                // jobs.created_at is stored as an integer (Unix timestamp)
                // so compare using a Unix timestamp to avoid type errors on PostgreSQL
                ->where('created_at', '<', now()->subHours(2)->timestamp)
                ->count();

            if ($stuckJobs > 0) {
                $alerts[] = [
                    'type' => 'warning',
                    'title' => 'Stuck Email Jobs',
                    'message' => "There are {$stuckJobs} email jobs that have been queued for more than 2 hours.",
                    'action' => 'Check Queue Status',
                    'action_url' => QueueOperations::canAccess() ? QueueOperations::getUrl() : '#',
                ];
            }
        } catch (\Exception $e) {
            // Log the exception but don't fail the widget
            // This commonly happens when the jobs table doesn't exist during setup
            Log::debug('EmailSystemAlertsWidget: Failed to get queued jobs count', [
                'error' => $e->getMessage(),
            ]);
        }

        // Check for notifications pending delivery for too long
        $oldPending = Notification::pending()
            ->where('created_at', '<', now()->subHours(1))
            ->count();

        if ($oldPending > 0) {
            $alerts[] = [
                'type' => 'warning',
                'title' => 'Delayed Email Deliveries',
                'message' => "There are {$oldPending} notifications pending delivery for more than 1 hour.",
                'action' => 'View Pending Notifications',
                'action_url' => route('filament.admin.resources.notifications.index', [
                    'tableFilters' => ['delivery_status' => ['value' => 'pending']],
                ]),
            ];
        }

        // Check for invalid email configurations
        $invalidConfigs = EmailConfiguration::active()
            ->get()
            ->filter(function ($config) {
                return ! $config->isValid();
            })
            ->count();

        if ($invalidConfigs > 0) {
            $alerts[] = [
                'type' => 'danger',
                'title' => 'Invalid Email Configurations',
                'message' => "There are {$invalidConfigs} active email configuration(s) with validation errors.",
                'action' => 'Review Email Configurations',
                'action_url' => route('filament.admin.resources.email-configurations.index'),
            ];
        }

        return $alerts;
    }
}
