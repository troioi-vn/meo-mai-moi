# Public questions on placement listings

Questions belong to the **pet** so answers survive relisting. A visitor can supply a display name and optionally an email without creating an account. For a private conversation, sign in and use the listing chat. Keep enquiries scoped to the participant and request so a previous listing creator cannot retain access after a handover.

## Publication and moderation

A new question starts pending. Only direct owners and active members of a group holding the pet may moderate it. [Placement management](placement-request-lifecycle.md#group-placement) is stronger than permission to edit health records. The rescue can answer or approve a question for publication. It can also hide a pending or published question. Unhiding restores its previous state.

Only published threads appear publicly. The initial listing HTML omits identities and never starts translation jobs. Only answered pairs qualify for FAQ structured data. Preserve the answers on ownership transfer without attributing them publicly to a former owner who can no longer change them.

The challenge comes from `/altcha-challenge` at the app root. Keep `altcha.single_use` enabled so the first successful submission consumes the solution in cache. Proof of work limits moderation load. Publication still needs human action.

## Contact and erasure

Confirmation controls answer delivery independently of publication. Email links to `/placement-questions/{id}/confirm` must reach Laravel. Keep that path on the service worker navigation denylist or an installed app can open the listing without confirming the address.

The bell alerts the rescue immediately. Daily digest emails avoid one message per question per volunteer. An asker may receive a confirmation and a single answer email. Editing the answer does not resend it. This path uses mailables because an anonymous address has no account for notification preferences.

Keep addresses and IPs out of API responses, including responses to owners. Run `placement-questions:prune-unconfirmed` for abandoned addresses. In Filament, **Erase asker** removes identifying fields across questions for that address while retaining the published threads. There is no self-service account for an anonymous asker.

## Translation budget

[PlacementQuestionTranslator](../backend/app/Services/Placement/PlacementQuestionTranslator.php) limits automatic translation by pet. By default the first 20 published threads qualify, ordered by publication time with ID as the tiebreaker. Counting per listing would renew the budget on every relist. Show the original beyond the cap and allow on-demand translation of eligible content.

Untrusted text can include its own formatting fences. Keep the per-request marker and trailing instruction in the translation prompt and label machine output as unreviewed. A provider failure can be recorded without a thrown exception. In that case queue retries alone cannot recover it. A later eligible read or an explicit retry in Filament can request another translation.
