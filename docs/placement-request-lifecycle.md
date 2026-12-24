# Placement Request Lifecycle

This document describes the end-to-end lifecycle of a placement request: creation, helper responses, (optional) physical handover via TransferRequest, and (for temporary fostering) return/finalization.

Terminology:

- **Owner side**: whoever may act on the request for the pet. That is the pet's direct owner, or any
  active member of a Group holding the pet. Resolved by `PetAccessService::canManagePlacements()`;
  see [Group Placement](./group-placement.md). This document says "owner side" where the actor need
  not be the owner personally, and "the pet's owner" where it specifically must be.
- **Helper**: the user who responds to the placement request and may receive the pet.

`placement_requests.user_id` records who created the request and is **not** used for authorization.

Core models:

- **PlacementRequest**: the owner's request and overall state.
- **PlacementRequestResponse**: a helper's response to a placement request.
- **TransferRequest**: the physical handover confirmation object (created only for types that require handover).
- **PetRelationship**: the source of truth for ownership/foster access over time.

## Status + Type Overview

Placement request statuses (as used by the current API flow):

- `open`: visible to helpers.
- `pending_transfer`: owner accepted a response and the flow is waiting for physical handover confirmation.
- `active`: temporary placement is currently in effect (foster\_\* and pet_sitting).
- `finalized`: permanent placement completed, or temporary fostering ended.

Notes:

- `fulfilled` exists as an enum value but is not used by the current API flow.
- `pet_sitting` is intentionally a special case: acceptance moves the request to `active` immediately and **does not** create a TransferRequest.

Placement request types:

- `permanent`
- `foster_free`
- `foster_paid`
- `pet_sitting`

## Lifecycle Summary

1. Owner creates a placement request (`open`).
2. Helpers respond (`responded`).
3. Owner accepts one response:
   - `pet_sitting` → request becomes `active` immediately; other responses auto-rejected; no TransferRequest.
   - `permanent` / `foster_*` → request becomes `pending_transfer`; a TransferRequest is created (`pending`).
4. Helper confirms physical handover (TransferRequest confirm):
   - `permanent` → ownership transfers via PetRelationship; request becomes `finalized`.
   - `foster_*` → foster relationship begins at confirm-time; request becomes `active`.
   - other pending responses auto-rejected.
5. Owner finalizes temporary placement ("Pet is Returned"):
   - `foster_*` or `pet_sitting`: ends `foster` or `sitter` relationship; request becomes `finalized`.

## 1) Create a Placement Request (Owner)

- Endpoint: POST `/api/placement-requests`
- Authorization: owner side (`canManagePlacements`) — the pet's direct owner or an active member of
  a Group holding the pet. An `editor` relationship is not enough.

Request fields include:

- `pet_id`
- `request_type` (`permanent`, `foster_free`, `foster_paid`, `pet_sitting`)
- `notes`?
- `expires_at`?
- `start_date` (required)
- `end_date`? (nullable)

## 2) Respond to a Placement Request (Helper)

Helpers create PlacementRequestResponses (status starts as `responded`).

## 3) Accept a Helper Response (Owner)

- Endpoint: POST `/api/placement-responses/{placementResponse}/accept`
- Authorization: owner side. A user who holds a live response or is party to a transfer on *this*
  request is treated as a helper for it and cannot accept, which stops a volunteer accepting their
  own application after joining the Group.
- Concurrency: the transition is remade inside a transaction under `lockForUpdate()`. A caller that
  loses the race gets `409` (`response_race_lost`), distinct from the `403` for an invalid
  transition. Two volunteers can no longer both accept.

Effects:

- Marks the PlacementRequestResponse as `accepted` (and sets `accepted_at`).

### `request_type = pet_sitting`

- Sets PlacementRequest status to `active` immediately.
- Creates/ensures an active `sitter` relationship for the helper.
- Auto-rejects all other `responded` responses.
- No TransferRequest is created.

### `request_type ∈ {permanent, foster_free, foster_paid}`

- Creates a TransferRequest with:
  - `from_user_id` = the pet's **current direct owner** (active `owner` relationship, earliest
    `start_at`, tie-broken by lowest `user_id`) — never the request's creator, who on a Group pet
    may own nothing
  - `to_user_id` = helper
  - `status` = `pending`
- Sets PlacementRequest status to `pending_transfer`.
- Other responses remain `responded` until physical handover is confirmed (they will be auto-rejected at confirm-time).

Related endpoints:

- Reject a response (owner): POST `/api/placement-responses/{placementResponse}/reject`
- Cancel a response (helper): POST `/api/placement-responses/{placementResponse}/cancel`

## 4) Confirm Physical Handover (Helper)

Action: helper confirms they physically received the pet.

- Endpoint: POST `/api/transfer-requests/{transferRequest}/confirm`
- Authorization: only the TransferRequest `to_user` (recipient) can confirm.
- Idempotency: confirming an already confirmed transfer is a no-op and must not create duplicate relationships.

Effects:

- Marks TransferRequest `status = confirmed` and sets `confirmed_at`.
- Auto-rejects all other `responded` responses for the same placement request.

### Relationship effects by type

For `permanent`:

- Creates/ensures an active `owner` relationship for the helper **first**, so the pet is never
  ownerless mid-transaction.
- Ends **every** other active `owner` relationship (`transferAllOwnership`), not just the one named
  on the transfer. A co-owned rescue pet must not leave a volunteer holding ownership of an adopted
  cat.
- If the pet was held by a Group: detaches it from every Group (`GroupPet.end_at`, firing the ledger
  detach hook) and grants the former owner **no** `viewer` relationship. The Group keeps the record
  in its `group_past` section instead of standing access to someone else's pet.
- If the pet was in no Group: creates/ensures an active `viewer` relationship for the former owner,
  keeping read-only access as before.
- Sets PlacementRequest status to `finalized`.

For `foster_free` / `foster_paid`:

- Creates/ensures an active `foster` relationship for the helper with `start_at = now()`.
- Pet ownership remains with the original owner.
- Sets PlacementRequest status to `active`.

For `pet_sitting` (happens at acceptance time):

- Creates/ensures an active `sitter` relationship for the helper.
- Sets PlacementRequest status to `active`.

TransferRequest related endpoints:

- Reject transfer (owner / `from_user`): POST `/api/transfer-requests/{transferRequest}/reject`
- Cancel transfer (either party): DELETE `/api/transfer-requests/{transferRequest}`
- Responder profile: GET `/api/transfer-requests/{transferRequest}/responder-profile`

## 5) Finalize Temporary Placement (Owner)

Action: owner clicks "Pet is Returned" when fostering or sitting ends.

- Endpoint: POST `/api/placement-requests/{placementRequest}/finalize`
- Requirements:
  - PlacementRequest status must be `active`
  - PlacementRequest type must be `foster_free`, `foster_paid`, or `pet_sitting`
  - Owner side (`canManagePlacements`) can call this endpoint

Effects:

- Sets PlacementRequest status to `finalized`.
- Ends the active `foster` or `sitter` relationship for the helper associated with this placement.
- Notifies the helper that the placement has ended.

## Permissions

"Owner side" below means `canManagePlacements` — the pet's direct owner, or an active member of a
Group holding the pet. See [Group Placement](./group-placement.md).

- Create placement request: owner side
- Accept/Reject placement response: owner side
- Cancel placement response: helper (response author)
- Confirm transfer (physical handover): helper (TransferRequest `to_user`)
- Reject transfer: owner (TransferRequest `from_user`)
- Cancel transfer: either party
- Finalize placement (Pet is Returned): owner side (only for `active` fostering)
- Detach a pet from a Group: refused while the pet has an `open` or `pending_transfer` request

Boundary note:

- Main-app placement actions (accept/reject/finalize/delete/list all responses) are scoped to the
  owner side, which includes Group members but never a lone `editor` or `viewer`.
- Admin users should use admin surfaces for moderation (`/admin` or explicit `/api/admin/*` endpoints).

## Data Model Notes

- **PlacementRequest**: status ∈ {`open`, `fulfilled`, `pending_transfer`, `active`, `finalized`, `expired`, `cancelled`}
  - a partial unique index enforces one live request per `(pet_id, request_type)`, where live means
    `open`, `pending_transfer` or `active` and not soft-deleted
- **PlacementRequestResponse**: status ∈ {`responded`, `accepted`, `rejected`, `cancelled`}
- **TransferRequest**: status ∈ {`pending`, `confirmed`, `rejected`, `expired`, `canceled`}
- **PetRelationship**: relationship_type ∈ {`owner`, `foster`, `sitter`, `editor`, `viewer`}; uses `start_at` / `end_at`.

## Client UX (Frontend) – Current

Helper view (public pet profile):

- After an owner accepts a response that requires a handover (`permanent`, `foster_*`), the helper sees a "Confirm" action while the placement request is `pending_transfer` and they have the pending TransferRequest.

Owner view (pet profile page):

- For `active` temporary fostering, owner sees "Pet is Returned" to finalize.

## Planned: Foster Return Handover Procedure

The current implementation uses the simpler "Pet is Returned" flow (finalization endpoint) instead of a full return-handover lifecycle.

The following is planned (not currently implemented):

- Initiate return (fosterer): create a return handover (scheduled_at/location).
- Owner confirms return conditions.
- Either party completes return and ends foster relationship.

## Note on PlacementRequest confirm/reject endpoints

These owner-only endpoints provide a non-destructive close/re-open pair while retaining their
existing route names for client compatibility:

- POST `/api/placement-requests/{placementRequest}/reject` cancels an `open` request without
  accepting a helper. The request moves to `cancelled`, and every response still in `responded`
  moves to `rejected`; each affected helper is notified. Requests in `pending_transfer`, `active`,
  or any other state must use their dedicated lifecycle action instead.
- POST `/api/placement-requests/{placementRequest}/confirm` re-opens a `cancelled` or `expired`
  request by moving it to `open`. A past expiry is cleared so the request is active again, while a
  future expiry is preserved. Previously rejected responses remain rejected; re-opening invites
  new responses rather than undoing earlier decisions.

Both actions support idempotency keys and optimistic concurrency through `base_version`. Invalid
state transitions return `409 Conflict` without changing the request.

## Reading adoption outcomes in Umami

In the app's Umami property, select complete weeks after rollout. In **Events**, compare these
counts for permanent adoption listings. Only the last event means a successful placement.

| Event | What happened |
| --- | --- |
| `adoption_listing_view` | An open listing loaded for a public viewer, including a signed-in visitor without an existing role on the request. |
| `adoption_contact_intent` | The visitor tapped the quick adoption action or submitted the profile form. A guest may still need to sign in. |
| `adoption_response_sent` | The server created a new adoption response, including one resumed after sign-in. |
| `adoption_question_sent` | The server received a public question for moderation. This is a separate contact path. |
| `adoption_confirmed` | A permanent handover transferred ownership and finalized the request. Acceptance alone, foster placements, returns and repeat confirmations do not count. |

Build a funnel from listing view to response sent to confirmed. To investigate sign-in friction,
insert contact intent before response sent. Review questions separately because the same person can
ask a question and apply. Opening a chat does not prove that a message was sent.

For Google traffic, segment visits by the external search referrer (exclude `accounts.google.com`)
and entry page. Listing entries use `/requests/:id`, city entries use `/requests/in/:country/:city`,
and localized routes keep their prefix, for example `/vi/requests/:id`. Compare the funnel with
total confirmations over a longer window. Handover may happen in another visit or on a different
device. The sequence cannot prove that a particular search click led to a particular adoption.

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
