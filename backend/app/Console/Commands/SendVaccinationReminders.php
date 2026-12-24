<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\NotificationType;
use App\Enums\PetStatus;
use App\Models\VaccinationRecord;
use App\Services\Notifications\VaccinationReminderSummary;
use App\Services\NotificationService;
use App\Services\PetCapabilityService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class SendVaccinationReminders extends Command
{
    protected $signature = 'reminders:vaccinations {--days=3 : How many days ahead to look for due vaccinations}';

    protected $description = 'Summarize upcoming vaccination dates for each owner and editor';

    public function handle(NotificationService $notifications, VaccinationReminderSummary $summary): int
    {
        $today = today();
        $cutoff = $today->copy()->addDays((int) $this->option('days'));

        $records = VaccinationRecord::query()->active()
            ->whereBetween('due_at', [$today->toDateString(), $cutoff->toDateString()])
            ->whereRaw('reminder_due_at IS DISTINCT FROM due_at')
            ->whereHas('pet', fn ($query) => $query->where('status', PetStatus::ACTIVE))
            ->with(['pet.owners', 'pet.editors', 'pet.petType'])
            ->orderBy('due_at')->orderBy('id')->get();

        $recipients = [];
        $byRecipient = [];
        $byDate = [];
        foreach ($records as $record) {
            $pet = $record->pet;
            if (! $pet || ! PetCapabilityService::supports($pet, 'vaccinations')) {
                continue;
            }

            foreach ($pet->owners->merge($pet->editors) as $user) {
                $recipients[$user->id] = $user;
                $byRecipient[$user->id][] = $record;
                $byDate[$record->due_at->toDateString()][$record->id] = $record->id;
            }
        }

        foreach ($recipients as $user) {
            $notifications->send($user, NotificationType::VACCINATION_REMINDER->value,
                $summary->build($user, $byRecipient[$user->id]));
        }

        // Bookkeeping must not bump updated_at (the offline and MCP version).
        // A date edited during dispatch is still eligible on the next run.
        foreach ($byDate as $date => $ids) {
            DB::table('vaccination_records')->whereIn('id', $ids)->where('due_at', $date)
                ->update(['reminder_sent_at' => now(), 'reminder_due_at' => $date]);
        }

        $this->info('Processed vaccination reminders for '.count($recipients).' recipient(s).');

        return self::SUCCESS;
    }
}
