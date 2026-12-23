# Pet Profiles

This document describes the pet profile system, including public vs. private views and access control.

## Overview

Pet profiles contain detailed information about a pet, including:

- Basic info (name, age, sex, species)
- Location (country, state, city)
- Description
- Photos
- Categories/tags
- Health records (vaccinations, medical records, weight history)
- Placement requests (for rehoming)

## Access Control

Pet profiles use a flexible relationship system that supports multiple user roles per pet. Each pet can have multiple active relationships with different users, allowing for complex scenarios like co-ownership, fostering, and delegated management.

### Relationship Types

The system supports five relationship types.

- **Owner**: Full access with ownership rights, including the ability to transfer ownership, manage relationships, and delete the pet
- **Foster**: View access during a temporary fostering placement; no edit or ownership rights
- **Sitter**: View access during a pet-sitting placement; no edit or ownership rights
- **Editor**: Edit access for pet management assistance, including updating information and managing health records
- **Viewer**: Read-only access for monitoring pet information without edit capabilities

### Access Levels

#### Authenticated profile (`/pets/:id`)

Direct owners, editors and active members of a group sharing the pet can edit the profile. Active fosters and sitters can open this page in read-only mode, even for a private pet. A person with several roles keeps the permissions granted by each.

- Health records require edit access for both reading and writing. This includes vaccination history, notes and photos, weight history, medical records and microchips. The species determines which sections are available.
- Direct owners and active members of a group sharing the pet can manage placements. See [Group placements](./group-placement.md).
- Only direct owners can manage sharing, transfer ownership or delete the pet. The last owner cannot leave.
- An admin role grants no extra access in the main app. Operational access stays in Filament.

#### Viewer Access

A Viewer invitation grants read-only access to basic pet information and placement requests through the limited profile. It does not grant access to health records or permission to edit the pet, manage sharing or transfer ownership.

### View Page (`/pets/:id/view`)

Either profile endpoint allows a user to view a pet when at least one of these conditions holds.

- The user has an active owner, editor, viewer, foster or sitter relationship.
- The user is an active member of a group sharing the pet.
- The user is the intended recipient of a pending transfer.
- The pet is lost or has an open placement request. Guests can also see these pets.

The limited profile shows these fields.

- Basic info: name, sex, age, species
- Location: country, state, city (no street address)
- Description
- Photos
- Categories
- Active placement requests
- Viewer permission flags (relationship awareness, no edit controls)

The limited profile omits the following details.

- The pet’s relationship list and group access sources
- Exact address
- Health records, even for owners
- Edit permissions

## Routing Logic

### Invitation route (`/invite/:token`)

```
Fetch invitation preview (public endpoint)
├── Not found → Show error
├── Not authenticated → Redirect to /login?redirect=/invite/:token
└── Authenticated → Show invitation details (target, role, inviter, countdown)
    ├── Accept → Apply target side effect, navigate to destination
    └── Decline → Record decision, navigate home
```

### Profile route (`/pets/:id`)

```
After a successful profile fetch
├── Can edit → Show the editable profile
├── Active foster or sitter → Show the read-only profile
├── Viewer or publicly viewable pet → Redirect to /pets/:id/view
└── Otherwise → Show "Access Restricted"
```

A failed profile fetch shows an error. A pending transfer recipient without another role can use the limited profile.

On `/pets/:id/view`, owners see a public profile banner and cannot respond to their own open placement requests. Viewers who are not owners see a **Leave** button. The public page never includes health records.

## API Endpoints

### GET /api/pets/{id}

The profile endpoint accepts optional authentication. The access conditions above apply. Signed-in users receive `viewer_permissions` with these fields.

- `can_edit` for direct owners, editors and active members of a group sharing the pet
- `can_manage_placements` for direct owners and active members of a group sharing the pet
- `can_delete`, `can_manage_people` and `can_transfer_ownership` for direct owners
- `can_view_contact` for authenticated non-owners
- `is_owner`, `is_editor`, `is_viewer`, `is_foster`, `is_sitter` and `access_sources`

Health records are fetched separately. A successful profile request alone does not authorize those reads.

### GET /api/pets/{id}/view

The limited endpoint also accepts optional authentication. It returns whitelisted fields and only three permission flags.

Example response excerpt for a Viewer

```json
{
  "data": {
    "id": 1,
    "name": "Fluffy",
    "sex": "female",
    "birthday_precision": "year",
    "birthday_year": 2020,
    "country": "US",
    "state": "California",
    "city": "Los Angeles",
    "description": "A friendly cat",
    "status": "active",
    "pet_type_id": 1,
    "photo_url": "...",
    "photos": [],
    "pet_type": {"id": 1, "slug": "cat", "name": "Cat"},
    "categories": [],
    "placement_requests": [],
    "viewer_permissions": {
      "is_owner": false,
      "is_viewer": true,
      "has_active_relationship": true
    }
  }
}
```

## Components

### Frontend

- `PetProfilePage.tsx` - Editable profile or read-only care profile
- `PetPublicProfilePage.tsx` - Public view with limited information; includes leave banner for viewers
- `PetRelationshipsSection.tsx` - Relationship management: invite people, view pending invitations, remove/leave
- `ResourceInvitationPage.tsx` - Shared page for accepting/declining resource invitations (`/invite/:token`)
- `PublicPlacementRequestSection.tsx` - Placement request section for public view with respond functionality

### Backend

- `ShowPetController.php` - Full pet profile endpoint with relationship-based access control
- `ShowPublicPetController.php` - Public pet profile endpoint with whitelisted fields
- `PetPolicy.php` - Authorization policy with relationship-based permissions and `isPubliclyViewable()` method
- `PetRelationshipService.php` - Service for managing pet-user relationships
- `ResourceInvitationService.php` - Shared invitation lifecycle (create, preview, accept, decline, revoke)
- `PetResourceInvitationHandler.php` - Pet-specific invitation preview/accept side effects
- `ResourceInvitation.php` / `PetResourceInvitation.php` - Shared invitation + pet detail models
- `PetRelationship.php` - Model representing relationships between pets and users

## Related Documentation

- [Pet Relationship System](./pet-relationship-system.md) - Relationship types, invitations, and leave/remove flows
- [Placement Request Lifecycle](./placement-request-lifecycle.md) - How placement requests and transfers work
- [Categories System](./categories.md) - Pet categorization
