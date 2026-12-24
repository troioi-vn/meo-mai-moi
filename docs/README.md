# Meo Mai Moi documentation

**Mèo** means cat. **Mãi** suggests forever, again and again. **Mới** means new, renewed.

_Cats, always renewed._

Meo Mai Moi is a pet care platform with health tracking, vaccination reminders, weight monitoring, and rehoming features. It grew out of a real rescue life in Vietnam: nine former street cats, too many moving parts to remember safely, and the familiar developer spell, "I'll build a small app for myself."

The result is a Laravel 13 + React 19 monorepo with PostgreSQL, Filament admin, OpenAPI-generated frontend types, and a philosophy that stays stubbornly focused on animals and the people who care for them.

## Start Here

- Project overview and values: [README](../README.md), [Philosophy](./philosophy.md)
- Local setup, testing, and workflow: [Development Guide](./development.md)
- Technical structure and standards: [Architecture](./architecture.md)
- Product capabilities: [Features](./features.md)
- [Email configuration](./email_configuration.md)
- Deployment and operations: [Admin Operations](./admin.md), [Deploy](./deploy.md), [Troubleshooting](./troubleshooting.md)

## Product Areas

- [Pet profiles](./pet-profiles.md) and [vaccination guide sources](./vaccination-guide.md)
- Sharing, ownership, and foster flows: [Pet Relationship System](./pet-relationship-system.md)
- Collaborative pet contexts: [Groups](./groups.md)
- Private income and expense tracking: [Finances](./finance.md)
- Rehoming workflow: [Placement Request Lifecycle](./placement-request-lifecycle.md)
- [Placement posters](./placement-posters.md): photo selection, shareable settings, languages and printing.
- Rescue teams rehoming together: [Group Placement](./group-placement.md)
- Public questions on a listing: [Public Q&A on Placement Requests](./placement-qa.md)
- Community helpers: [Helper Profiles](./helper-profiles.md)
- What crawlers and link previews see: [Discoverability](./discoverability.md)
- Taxonomy and classifications: [Categories](./categories.md)
- Notifications and delivery channels: [Notifications](./notifications.md), [Push Notifications](./push-notifications.md)
- Invitations and collaboration: [Pet Relationship System](./pet-relationship-system.md), [Groups](./groups.md), [Finance](./finance.md)

## Platform Reference

- Auth and session model: [Authentication](./authentication.md)
- PWA launch, installation, and icon updates: [PWA](./pwa.md)
- Offline behavior and sync boundaries: [Offline Mode](./offline-mode.md)
- API envelope and conventions: [API Conventions](./api-conventions.md)
- [API integration](./api-integration.md) and [generated API reference](https://meo-mai-moi.com/api/documentation)
- Localization strategy: [i18n](./i18n.md)
- Test coverage map for main user journeys: [E2E Coverage Map](./e2e-coverage.md)
- Rate limits: [Rate Limiting](./rate-limiting.md)
- DIY hardware integration: [IoT Integration — Smart Scale](./iot-integration.md)
- Roles and permissions: [Roles](./roles.md)
- [Dependency upgrades](./upgrading.md)
- Android wrapper: [Trusted Web Activity](./android-twa.md)

## Running It

```bash
git clone https://github.com/troioi-vn/meo-mai-moi.git
cd meo-mai-moi
./utils/deploy.sh --seed
```

Then open [localhost:8000](http://localhost:8000) for the app, [localhost:8001](http://localhost:8001) for admin, and [localhost:8000/api/documentation](http://localhost:8000/api/documentation) for the API docs.
