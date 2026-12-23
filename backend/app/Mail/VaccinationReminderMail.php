<?php

declare(strict_types=1);

namespace App\Mail;

use App\Models\Pet;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Support\Carbon;

class VaccinationReminderMail extends NotificationMail
{
    public function content(): Content
    {
        // A single-dose override cannot describe several appointments.
        if (count($this->data['vaccination_dates'] ?? []) > 1) {
            return new Content(view: $this->getTemplate(), with: $this->getTemplateData());
        }

        return parent::content();
    }

    protected function getTemplateData(): array
    {
        $data = parent::getTemplateData();
        // Older single-record templates can reference both variables directly.
        $data['notes'] = null;
        $data['message'] = $data['body'] ?? $data['message'] ?? '';

        return $data;
    }

    protected function getTemplate(): string
    {
        return 'emails.notifications.vaccination-reminder';
    }

    protected function getSubject(): string
    {
        if (isset($this->data['title'])) {
            return $this->data['title'];
        }

        $petName = null;
        if (isset($this->data['pet_id'])) {
            $pet = Pet::find($this->data['pet_id']);
            if ($pet instanceof Pet) {
                $petName = $pet->name;
            }
        }

        $vaccine = $this->data['vaccine_name'] ?? __('messages.emails.common.a_vaccine');
        $dueStr = isset($this->data['due_at'])
            ? Carbon::parse($this->data['due_at'])->locale(app()->getLocale())->isoFormat('ll')
            : __('messages.emails.common.soon');

        return __('messages.emails.subjects.vaccination_reminder'.($petName === null ? '_without_pet' : ''), [
            'pet' => $petName,
            'vaccine' => $vaccine,
            'due' => $dueStr,
        ]);
    }
}
