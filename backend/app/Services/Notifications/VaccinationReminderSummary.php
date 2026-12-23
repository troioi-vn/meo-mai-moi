<?php

declare(strict_types=1);

namespace App\Services\Notifications;

use App\Enums\PetStatus;
use App\Models\User;
use App\Models\VaccinationRecord;
use App\Services\PetCapabilityService;

final class VaccinationReminderSummary
{
    public function __construct(private NotificationLocaleResolver $locales) {}

    /**
     * @param  non-empty-list<VaccinationRecord>  $records
     * @return array<string, mixed>
     */
    public function build(User $user, array $records): array
    {
        $locale = $this->locales->resolve($user);
        $title = __('messages.emails.vaccination_reminder.title', [], $locale);
        $singleRecord = [];
        $dates = [];
        $groups = [];
        foreach ($records as $record) {
            $dates[$record->id] = $record->due_at->toDateString();
            $date = $record->due_at->locale($locale)->isoFormat('LL');
            if (count($records) === 1) {
                // Existing single-dose email templates use these fields.
                $singleRecord = [
                    'pet_id' => $record->pet_id,
                    'vaccination_record_id' => $record->id,
                    'vaccine_name' => $record->vaccine_name,
                    'due_at' => $dates[$record->id],
                ];
                $body = __('messages.emails.vaccination_reminder.intro', [
                    'pet' => $record->pet->name,
                    'vaccine' => $record->vaccine_name,
                    'date' => $date,
                ], $locale);
            }
            $groups[$record->pet_id]['name'] = $record->pet->name;
            $groups[$record->pet_id]['items'][] = $record->vaccine_name.' ('.$date.')';
        }

        $singlePet = count($groups) === 1;
        $lines = [];
        foreach ($groups as $group) {
            $lines[] = $group['name'].' — '.implode(', ', $group['items']);
        }
        $body ??= implode(' • ', $lines);

        return [
            'locale' => $locale,
            'title' => $title,
            'body' => $body,
            // notifications.message is varchar(255). The full list lives in data.body.
            'message' => $title,
            'link' => $singlePet ? '/pets/'.array_key_first($groups).'#vaccinations' : '/',
            'link_label' => __('messages.emails.vaccination_reminder.'.($singlePet ? 'view_dates' : 'view_pets'), [], $locale),
            'groups' => $groups,
            'vaccination_dates' => $dates,
        ] + $singleRecord;
    }

    /**
     * A queued email can outlive an appointment or the recipient's access.
     *
     * @param  array<int, string>  $dates
     * @return array<string, mixed>|null
     */
    public function forDelivery(User $user, array $dates): ?array
    {
        $records = VaccinationRecord::query()->active()
            ->whereKey(array_keys($dates))
            ->where('due_at', '>=', today()->toDateString())
            ->with(['pet.owners', 'pet.editors', 'pet.petType'])
            ->orderBy('due_at')->orderBy('id')->get()
            ->filter(function (VaccinationRecord $record) use ($dates, $user): bool {
                $pet = $record->pet;

                return $record->due_at->toDateString() === $dates[$record->id]
                    && $pet?->status === PetStatus::ACTIVE
                    && PetCapabilityService::supports($pet, 'vaccinations')
                    && ($pet->owners->contains($user) || $pet->editors->contains($user));
            })->values()->all();

        return $records ? $this->build($user, $records) : null;
    }
}
