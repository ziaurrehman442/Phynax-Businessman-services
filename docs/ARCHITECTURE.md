# Phynxa Architecture

## Purpose

Phynxa is a clean multi-tenant redevelopment informed by the legacy Rawabi system. Legacy code is reference material only; secrets and `.env` files are not imported.

## Repository map

```text
backend/                 Fastify API
  migrations/            Ordered MySQL migrations
  src/controllers/       HTTP request/response adapters
  src/middleware/        Cross-cutting request/error/auth behavior
  src/routes/            Endpoint registration and route limits
  src/schemas/           Zod request validation
  src/services/          Business rules and database workflows
  src/utils/             Cryptography and shared helpers
  src/database/          MySQL pool and migration runner
my-app/                  React + Vite responsive web client
  src/components/layout/ Shared role-aware navigation shell
  src/pages/             Authentication and dashboard pages
mobile-app/              Expo + React Native application
docs/                    Living technical and product documentation
```

## Layer rule

Routes declare URLs and limits. Controllers validate and translate HTTP. Services own business rules. Middleware owns cross-cutting concerns. This keeps controllers small and makes later testing straightforward.

## Tenant and role model

- `super_admin`: platform-wide visibility; never available through public signup.
- `admin`: belongs to one organization and manages its services, agents, and clients.
- `agent`: belongs to one organization and sees only assigned clients/work.
- `user`: the only role created by public signup.

`client_ownerships.active_client_id` has a unique index, so a client can have only one active company owner. Ordinary admin/agent queries must always scope by `organization_id` from the authenticated token, never a client-provided organization ID.

## Authentication

Passwords use Argon2id. OTP codes are random, HMAC-hashed, expire after ten minutes, are single-use, and allow five attempts. Google ID tokens are verified server-side. Access JWTs expire after ten minutes. Opaque refresh tokens are stored hashed, sent through secure HttpOnly SameSite cookies, and rotated on refresh.

## Notifications

Web and mobile will use the same notifications domain. Mobile obtains an Expo push token and will register it at `POST /api/devices` in the next phase. Push payloads must contain only safe summaries and event IDs; complete authorized data is fetched from the API.

## Role dashboards

The API is the authority for the authenticated role. After password, OTP, or Google login, the web client routes to `/{role}/dashboard`. The customer, agent, company-admin, and super-admin dashboards share one responsive application shell but expose different navigation and operational summaries. Client-side navigation is presentation only; future APIs must enforce role and organization authorization independently.

## Super-admin module

All `/api/super-admin/*` routes require a valid access JWT and a fresh database check confirming the account is active and still has the `super_admin` role. The module manages organizations and their first admins, cross-company user visibility and ownership, multilingual platform services, audit history, and platform settings. Sensitive mutations emit audit events. Company suspension invalidates its users' current access tokens.

The web module supports English (`en`), Arabic (`ar`), French (`fr`), and Urdu (`ur`). Arabic and Urdu automatically switch the document to right-to-left layout.

## Finance, analytics, notifications, and backups

Super-admin analytics aggregate real rows from `platform_transactions` and `platform_requests`. Financial reporting separates cash, wallet, and gateway income, deductions/refunds, and current wallet balance. Request distribution and agent workload are computed from live request assignments. Manual cash/wallet entries can be recorded by a super admin; future Stripe webhooks should create gateway entries after signature verification.

Stripe secrets are encrypted with authenticated AES-256-GCM before database storage and are never returned to the browser. System snapshots exclude password hashes and authentication secrets, are encrypted before storage, and can only be created or downloaded through super-admin-authorized routes. Notifications are scoped to their user and track read state. The platform assistant stores its conversation and answers from live aggregate data; it does not send private platform data to an external model.

## Decision log

- Fastify: low overhead and clean plugin encapsulation.
- MySQL: compatible with the supplied legacy SQL and controlled future imports.
- TypeScript: shared compile-time contracts across API and clients.
- Expo: one React Native codebase with Android/iOS notification support.
