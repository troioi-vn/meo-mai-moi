# Placement request lifecycle

## Lifecycle summary

1. A direct owner or active member of a group holding the pet opens a request. Helpers respond. The rescue can review applications and talk with each helper before choosing one.
2. The rescue accepts one response. For adoption or fostering, arrange the physical handover first. The selected helper confirms **only after receiving the animal**. Accepting an application alone gives the helper neither ownership nor a foster relationship.
3. For temporary care, the owner side selects **Pet is Returned** once the pet is back. Finalization ends the associated foster or sitter relationship, notifies the helper and preserves the history. Other [access grants](pet-relationship-system.md) remain independent.

| Request | On acceptance | On recipient confirmation | On return |
| --- | --- | --- | --- |
| Permanent adoption | `pending_transfer` | Transfer ownership and mark `finalized` | No return step |
| Free or paid foster | `pending_transfer` | Start `foster` now and mark `active` | End foster care and mark `finalized` |
| Pet sitting | Start `sitter` and mark `active` | No transfer to confirm | End sitting and mark `finalized` |

During a pending transfer, other applicants stay in `responded`. Confirming rejects the remaining responses. Sitting rejects them immediately at acceptance. Replaying a confirmed transfer must never create another relationship. Only an active temporary placement can be finalized as a return.

The legacy action names on the **placement** can be misleading. `POST /api/placement-requests/{id}/reject` cancels an open listing, rejects outstanding offers and notifies those helpers. Its `/confirm` counterpart reopens a cancelled or expired listing and clears a past expiry. Rejected offers stay rejected. Only confirmation on the **transfer** records a handover.

## Group placement

`placement_requests.user_id` records the creator. The authority comes from `PetAccessService::canManagePlacements()`. A direct editor alone cannot place the animal. Group volunteers can place it without owning it. They cannot apply to their own group's listing.

[PlacementViewerRoleService](../backend/app/Services/Placement/PlacementViewerRoleService.php) checks direct ownership first, with one exception. After an adoption, nobody is on the owner side of the pet's earlier finished listings, so the adopter and later owners cannot read applications sent to the rescue. A placement still under way at the handover follows the pet, because the new owner must be able to end it. For other users, a live response or transfer participation on this request takes precedence over group management. A responder joining the group cannot accept their own application. A response on another listing is irrelevant. Sitting is a corner case because acceptance leaves neither a pending response nor a transfer. A sitter who later joins the group can consequently appear on the owner side for finalization.

## Ownership on handover

[Acceptance](../backend/app/Models/PlacementRequestResponse.php) selects the current direct owner with the earliest start, breaking ties by user ID, as `from_user_id`. The listing creator may be a volunteer. Only the designated recipient can confirm the transfer.

[Permanent handover](../backend/app/Services/TransferRequestLifecycleService.php) checks group attachment before changing ownership. Create the adopter's owner relationship first so there is always an owner, then end **every** other owner relationship. Ending only the sender's would leave co-owners in control of an adopted pet.

- For a group pet, end all active group assignments and run the ledger detach hook. The group retains a historical entry. The sender receives no new viewer grant.
- For a personal pet, the former sending owner receives viewer access.
- Foster and sitting placements leave ownership and group assignments intact.
- A permanent handover also cancels the pet's other open listings and declines the offers waiting on them. Pending transfers and active placements continue, because an animal in someone's care still has to be handed back.

## Concurrency

PostgreSQL's partial unique index `placement_requests_active_type_unique` permits only one live request per pet and type across `open`, `pending_transfer` and `active` rows that have not been soft deleted. An application precheck alone cannot enforce this under concurrent writes.

An adoption locks the pet row before it closes the pet's listings. Creating or reopening a listing, and rejecting or withdrawing a response, take the same lock first. Each checks access again after taking it, so a former rescue can't act behind the handover. Once foster care is active, its accepted response can't be rejected or withdrawn, because only a return ends the caregiver's access. When a pending arrangement falls through after the adoption, its listing closes instead of reopening. Submitting an offer locks the listing and checks that it is still open.

Two volunteers can accept different responses simultaneously. Lock the request first and the response second, then recheck the transition in the transaction. A race lost after the preliminary check returns 409. An already invalid transition can return 403. Reload before deciding what to do next.

## Chat and notifications

For a group placement each responder has a private group conversation. Show the group name, reader count and actual senders so applicants know who can see their home details. [Membership changes](../backend/app/Services/Placement/GroupPlacementChatService.php) must update chat access too. Joining opens threads on open requests. Leaving sets `left_at` across historical threads, including adopted pets. Rejoining reactivates the existing participant row. Retain the history for remaining participants. Personal placements use direct chats.

[PlacementNotifier](../backend/app/Services/Placement/PlacementNotifier.php) deduplicates the audience. Owners and active volunteers can receive bell alerts. For a shared pet the creator and group admins get the broader delivery channels, subject to their preferences. See [public questions](placement-qa.md) for moderation and batched email.

## Placement posters

Poster access on open requests checks placement management separately from response handling. The editor link carries photo ID, focal point, language, paper and tear-off settings. It uses live pet data. Review it again before printing, especially if the photo changed. Notes fall back to the original language. Preview and print must use the same crop. A missing conversion can fall back to the original upload, which may include location metadata.

Wait for fonts and images, then check the connected sheet again before printing. Verify a single A4 or Letter sheet and physically scan both the main QR and any tear-offs. They point to the public listing. The automated PDF check cannot verify a physical scan.

## Reading adoption outcomes in Umami

Compare complete weeks for permanent adoptions. A listing view, contact intent, response and confirmed handover are distinct events. A guest tapping the adoption action may still need to sign in. Count public questions separately because an asker can also apply. Only a completed permanent transfer counts as a confirmed adoption.

Views and intent count once per listing per tab session, with in-memory deduplication when storage
is blocked. Only the tab keeps the listing key. The API signals new writes through the
`X-Adoption-Event` response header. Idempotent replays of responses and handover confirmations
omit the header. Questions count once per created record. A retry that creates another question
counts again, even if a signed-in client supplies the same idempotency key.

The SPA sends only allowlisted event names. It uses route templates for all pageviews and keeps
only the external referrer origin on entry. Both app shells use `strict-origin` so the HTTP
`Referer` header also omits paths and queries on same-origin collection requests.
The payload omits page titles, fragments, free text and raw query parameters.
Home page entries can retain three fixed directory campaigns for AlternativeTo, Hostly and the MCP
Registry. Old page paths and new route templates should be compared separately.

Browser counts can miss blocked analytics, visits ending before the tracker loads, admin actions
and direct API calls. For an operational cross-check, count confirmed transfers by `confirmed_at`
for finalized permanent requests over the same interval. Keep that count aggregate. There is no
historical event backfill or cross-device identifier.
