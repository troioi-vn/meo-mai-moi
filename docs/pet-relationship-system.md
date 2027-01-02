# Pet relationships, groups and finances

## Fostering scenario

When a helper agrees to foster, the rescue accepts the response first. The helper confirms **after receiving the animal**. Confirmation starts a foster relationship. The original owners keep ownership and the group keeps the pet. Once the pet comes back, the owner side marks it returned to end that placement. Sitting starts at acceptance instead. See the [handover steps](placement-request-lifecycle.md#lifecycle-summary).

A foster or sitter can view the pet. An active foster can also read its weights, vaccinations, medical records and microchips, because whoever houses the animal needs them. Sitters and viewers can't. To let a caregiver edit health records, grant editor access separately. Review that grant on return because ending the placement only ends the associated care relationship.

## Access control

[PetAccessService](../backend/app/Services/PetAccessService.php) combines all active sources. A person can be an owner, editor, viewer, foster or sitter, with several relationships at once. A direct relationship records its start and remains active while `end_at` is null. End it to preserve history. Never infer authority from who created the pet or from an admin role in the main app.

| Access source | View | Read health records | Edit | Manage placements | Manage people, transfer or delete |
| --- | --- | --- | --- | --- | --- |
| Direct owner, including co-owner | Yes | Yes | Yes | Yes | Yes |
| Direct editor | Yes | Yes | Yes | No | No |
| Foster alone | Yes | Yes | No | No | No |
| Viewer or sitter alone | Yes | No | No | No | No |
| Active member or admin of a group holding the pet | Yes | Yes | Yes | Yes | No |

Use the private response's `viewer_permissions` for available actions. The server rechecks permissions, resource ownership and species capabilities. [Request-specific roles](placement-request-lifecycle.md#group-placement) can further restrict placement actions.

A lost pet or a pet with an open listing may be viewed publicly. A pending recipient can still view the pet when the request leaves the public list. Neither path grants edit access. Keep group names and `access_sources` out of public responses. Check separate policies for private media.

Only people who can edit the pet see its street address. Another person's account appears as an ID and name. Whoever handles a listing also gets each applicant's email, contact details, message and photos. Editors do not, and access ends when a volunteer leaves the group. After an adoption, new owners can't read applications to the rescue's [finished listings](placement-request-lifecycle.md#group-placement). The full `User` model serializes email, provider IDs and moderation notes, and selecting columns still adds the avatar and `has_password`, so call `setVisible(User::IDENTITY_FIELDS)`. [UserDataExposureTest](../backend/tests/Feature/UserDataExposureTest.php) covers the affected responses.

## Resource invitations (pets)

Share the `/invite/{token}` link privately. Preserve it across sign-in and verification. Preview distinguishes having some access from already holding the invited role. Pet links default to one hour, group and ledger links to seven days ([configuration](../backend/config/resource_invitations.php)). The service handles expiry when previewing and accepting. A person cannot accept their own link. Revoke outstanding invitations when the issuing owner loses ownership.

Adding someone by ID without an invitation needs an earlier connection: they already have access to this pet, or share another pet, group or ledger with the owner. `SharingSuggestionService` decides this for every endpoint that takes user IDs.

Accepting a pet invitation adds exactly the invited role and preserves other roles. Accepting the same role again must not duplicate it. By contrast, an owner changing someone else's sharing role replaces their owner/editor/viewer roles with the selected one. Removing sharing leaves separate care roles alone. Leaving ends the person's active direct relationships. Remove, change and leave must preserve at least one owner. Check for group access before promising that someone has lost all visibility.

## My Pets sections

A group membership and a pet assignment are independent of direct relationships. Both must be active. A pet can belong to multiple groups. Protect the last group admin under a group row lock. Detachments during open requests or pending transfers would strand volunteers, so those transitions are blocked.

**All pets** deduplicates direct and group access. A group filter requires active membership. Historical `group_past` entries retain the rescue's record after adoption with no access sources and every permission false. They cannot confer rights over the adopter's pet.

## Finances

A ledger is the sole finance authorization boundary. All active members have equal permissions. Group membership and pet ownership grant no ledger access. Ledger membership grants no pet access. A ledger can link one group to synchronize available pets through [LedgerGroupSynchronization](../backend/app/Services/Finance/LedgerGroupSynchronization.php). Membership stays independent.

Keep amounts as positive integer minor units. Income or expense gives the direction. A ledger has one currency, fixed after the first transaction even if later soft-deleted. Disabling a currency prevents new selection while preserving history. Account totals measure **net activity**. They cannot establish a bank balance. Archive labels and end memberships without destroying history.

Creating a supported care record with `finance_expense` must commit the record, transaction, pet availability and link together. When deleting a linked record choose `linked_transaction=keep` or `delete` and enforce the corresponding permissions. Deleting the transaction directly removes the link and preserves the health record. Serve private receipts only through an authorized download.
