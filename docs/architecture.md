# Architecture

This document outlines the architecture of the Meo Mai Moi application, including the tech stack, key technical decisions, and coding standards.

## Tech and architecture

- **Backend**: Laravel 13 + PHP 8.5
- **Frontend**: React 19 + TypeScript + Vite+ (Vite 8) + Tailwind CSS v4 + shadcn/ui
- **Database**: PostgreSQL only (all envs). SQLite is not supported.
- **Build/Run**: Dockerized with multi-stage builds; frontend assets copied into backend image.
- **API First**: OpenAPI documented with contract testing. The frontend uses **Orval** to automatically generate typesafe React Query hooks from the backend specification.
- **Admin Panel**: Filament 5 with comprehensive pet and user management.

### Key Technical Decisions

- **Authentication**: Fortify + Jetstream (API features), session-based via Sanctum for SPA; email verification required by default
- **File Storage**: Local storage under `storage/app/public`, or an S3-compatible bucket with `MEDIA_STORAGE_DRIVER=s3` (see `deploy.md`). Health media (medical, vaccination, deleted pet photos) is on the private disk behind signed `/media/...` links
- **Quality Gates**: PHPStan Level 5, Deptrac architecture enforcement
- **Background Jobs**: Laravel Scheduler + Database Queue (supervisor-managed)
- **Pet-User Relationships**: Flexible relationship system supporting multiple relationship types (owner/foster/editor/viewer) with temporal tracking

### Database Schema

#### Pet-User Relationship System

The application uses a flexible relationship system to manage connections between pets and users:

**pet_relationships table**:

- `user_id`: Foreign key to users table
- `pet_id`: Foreign key to pets table
- `relationship_type`: Enum (owner, foster, sitter, editor, viewer)
- `start_at`: When relationship began
- `end_at`: When relationship ended (null = active)
- `created_by`: User who created this relationship

**Relationship Types**:

- **owner**: Full ownership rights including transfer capabilities
- **foster**: Temporary caretaking access during fostering
- **editor**: Edit access for pet management assistance
- **viewer**: Read-only access for monitoring

**Key Features**:

- Multiple concurrent relationships per pet
- Historical tracking with start/end dates
- Relationship lifecycle management
- Replaces simple ownership with flexible access control

### Background Jobs & Scheduling

The application uses Laravel's built-in queue and scheduler systems for background task processing:

**Components**:

- **Scheduler**: Runs every minute via supervisor, triggers scheduled commands (e.g., vaccination reminders at 09:00)
- **Queue Worker**: Processes async jobs from the `jobs` database table (emails, push notifications)
- **Queue Driver**: PostgreSQL database (`QUEUE_CONNECTION=database`)

**Scheduled Tasks** (defined in `routes/console.php`):

- Vaccination reminders: Daily at 09:00
- Birthday reminders: Daily at 08:00
- Chat digests: Every 15 minutes (batches unread messages for email delivery)

**Supervisor Programs** (in `supervisord.conf`):

- `scheduler`: Infinite loop running `schedule:run` every 60 seconds
- `queue-worker`: Processes queued jobs with retries and backoff

**Local Development**:

- Set `QUEUE_CONNECTION=sync` in `.env` for immediate job execution (no worker needed)
- Or run `php artisan queue:work` manually to process queued jobs

### Backend Architecture (Laravel)

#### Layer Structure (Enforced by Deptrac)

```
Http (Controllers, Middleware, Requests)
  ↓
Services (Business Logic)
  ↓
Domain (Models, Enums)
```

**Key Patterns**:

- Controllers are thin - delegate to Services
- Services contain business logic and orchestration
- Models are data containers with relationships
- Policies use `$user->can(...)` for authorization
- Use Spatie Permission as single source of truth for RBAC
- Authorization boundary:
  - Main app (`/api` + SPA) uses relationship/ownership rules for domain actions (no admin-role shortcut for owner-only flows).
  - Elevated moderation and operational actions belong to admin surfaces (`/admin` or `/api/admin/*`).
- **API Responses**: All controllers use `ApiResponseTrait` to return a standardized JSON envelope:
  ```json
  {
    "success": true,
    "data": { ... },
    "message": "Operation successful"
  }
  ```
- **Version Header**: The `AppVersionHeader` middleware attaches `X-App-Version` to every API response (value from `config/version.php`, a calendar version `vYYYY.M.N` where `N` counts releases within the month). Must be listed in `cors.php` `exposed_headers` for JS access.

### Frontend Architecture (React + TypeScript)

#### Component Structure

```
src/
├── components/ui/     # shadcn/ui components
├── components/       # Reusable business components
├── pages/           # Route components (don't import other pages)
├── hooks/           # Custom React hooks
├── lib/             # Utilities and configurations
├── api/             # API client and types
└── mocks/           # MSW handlers for testing
```

**State Management**:

- **React Query** for server state
- **React Hook Form** for form state
- **AuthProvider** for authentication context
- Local state with `useState` for UI state

**App Update Detection**:

Two complementary mechanisms ensure users run the latest version:

- **API version header** (`useVersionCheck`): The Axios interceptor reads `X-App-Version` from every response. On mismatch with the initially seen version, a persistent toast offers Reload / Later (30-min snooze). If a blocking dialog is open, the toast waits until the dialog closes so its actions remain clickable. The Reload action now routes through the shared app-update helper instead of relying on a plain `window.location.reload()`.
- **PWA service worker** (`usePwaUpdate`): Detects new frontend asset bundles via SW update cycle (hourly poll + focus events). Shows a similar toast and applies the new service worker only after the user confirms the refresh. Like the API-version prompt, it defers while blocking dialogs are open. Confirming the update listens for service-worker takeover and falls back to a normal reload if the browser does not switch over promptly.

**Offline Data + Mutations**:

- **Offline auth bootstrap** (`frontend/src/lib/auth-identity-cache.ts`,
  `frontend/src/hooks/use-auth-bootstrap.ts`): The app persists a 24-hour
  versioned last-known user so an authenticated PWA can cold-start offline into
  My Pets and pet management routes. Cache-derived sessions are revalidated on
  reconnect/focus and are cleared only after a server-confirmed `401`.
- **Persisted query cache** (`frontend/src/lib/query-cache.ts`): Selected pet, taxonomy, and list queries are stored in IndexedDB for 24 hours so offline reloads can still render useful data.
- **Offline pet writes** (`frontend/src/lib/pet-offline-writes.ts`): Pet create, update, delete, and status changes go onto the durable offline operation queue (`frontend/src/offline/operations`) instead of paused React Query mutations, so they survive an app restart.
- **Projected pet state** (`frontend/src/offline/projections/pets.ts`, `frontend/src/hooks/use-projected-pets.ts`): Pending pet operations are projected over the cached server data, so lists and profiles show offline changes immediately. Replay remaps local ids to server ids once a create lands (`frontend/src/offline/sync`).
- **Sync lifecycle UI** (`frontend/src/hooks/use-sync-status.ts`, `frontend/src/components/layout/OfflineBadge.tsx`): The app surfaces pending offline work with an offline/syncing badge, reconnect toasts, deferred photo upload follow-up for offline-created pets, and a `beforeunload` warning when a deferred photo is still waiting to upload.
- **Offline create prerequisites**: First-ever offline create needs pet types and
  categories to have been fetched while online so they exist in the persisted
  cache. City autocomplete and city creation remain online-only; offline pet
  create can proceed without a city. Banned users stay read-only offline when
  the cached user includes `is_banned`.

**UI Component Library**:

- **shadcn/ui**: primitives in `frontend/src/components/ui/`, configured for Tailwind v4
  - Copy-paste component architecture (components owned by the project)
  - Built on Radix UI primitives for accessibility
  - Fully customizable with Tailwind CSS
- **Tailwind CSS v4**: Modern utility-first CSS framework
  - Uses `@import 'tailwindcss'` syntax (v4 style)
  - Colors are OKLCH CSS variables
  - `@theme inline` directive for CSS variable exposure
  - Custom dark mode with `@custom-variant dark (&:is(.dark *))`
- **lucide-react**: Icon library for consistent iconography

**Theme System**:

- Theme state comes from `next-themes`, wrapped in `frontend/src/components/shared/theme-provider.tsx`
- The same file applies the DOM and PWA side effects (`data-theme`, `color-scheme`, the `theme-color` meta)
- The provider exposes both the saved preference (`light` / `dark` / `system`) and the resolved effective theme (`light` / `dark`)
- The shared default theme is `system`; both the React provider and the SPA shell read the same `vite-ui-theme` storage key
- The backend SPA shell (`backend/resources/views/welcome.blade.php.template`) applies the initial class, `data-theme`, `color-scheme`, and `theme-color` before React hydrates to avoid first-paint mismatches across browsers

**Custom Form Components**:

- `FormField`: Generic form field wrapper with validation display
- `CheckboxField`: Checkbox with label and error handling
- `FileInput`: File upload field with validation
- All follow shadcn/ui design patterns with proper accessibility

### Security Patterns

- CSRF protection enabled
- Mass assignment protection via `$fillable`
- File upload validation and sanitization
- Rate limiting on API endpoints
- Input validation via Form Requests

## Coding Standards & Best Practices

### PHP/Laravel Standards

**Code Style**:

- **Laravel Pint** enforces PSR-12 with Laravel conventions
- Run before commit: `./vendor/bin/pint`

**Naming Conventions**:

- **Models**: Singular PascalCase (`Pet`, `User`, `PlacementRequest`)
- **Controllers**: single-action, named for the action, with a Controller suffix (`StorePetController`)
- **Services**: PascalCase + Service suffix (`PetAccessService`)
- **Methods**: camelCase (`createPet`, `updateStatus`)

### TypeScript/React Standards

**Code Style**:

- **Vite+** owns frontend formatting, linting, and type-aware validation
- Run before commit from `frontend/`: `vp check`

**Offline Write Queue**:

- Offline pet writes use persisted React Query mutations so create/edit/delete can replay after reconnect.
- The reconnect path must work even across reloads, not just while a single tab stays open.
- The regression spec for that behavior is `frontend/e2e/offline-mode.spec.ts`.

### Documentation Standards

**Code Comments**:

- Explain **why**, not **what**
- Document complex business logic

**API Documentation**:

- OpenAPI annotations on all endpoints
- Keep swagger docs up to date
