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

Web and mobile use the same persistent notifications domain. Authenticated WebSockets deliver foreground events and presence; Expo push tokens register at `POST /api/devices` for background delivery. Push payloads contain only safe summaries and links; complete authorized data is fetched from the API. Opening an alert sets `read_at`, and opening a conversation advances that participant's `last_read_message_id`.

## Real-time communications

`conversations` supports direct, support, and complaint threads. Direct customer-agent threads require an active `client_ownerships` assignment. Support and complaint threads route to the owning organization's administrators, falling back to super administrators only for unassigned users. Sender identity always comes from the access token.

`conversation_participants` is both the authorization boundary and per-user read cursor. `user_presence` combines active WebSocket connection counts with a heartbeat timestamp. `meetings` and `meeting_participants` provide invitations, responses, lifecycle status, and optional external join URLs. The in-process WebSocket hub is suitable for one API instance; production horizontal scaling requires a Redis pub/sub adapter.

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
## Company administrator workspace

Company-admin HTTP endpoints live under `/api/admin` and follow the existing route → controller → service → database structure. `authenticate` resolves the organization from the signed-in account; every admin service query includes that organization ID. Customers, agents, service pricing, requests, documents, and transactions therefore cannot cross tenant boundaries. Migration `008_admin_workspace.sql` adds company-specific service configuration and request-document metadata.

### Service workflow and agent operations

Migration `009_service_workflow_and_media.sql` adds `service_sub_services`, reusable `sub_service_steps`, and immutable `request_steps`. Super administrators define the global hierarchy and fee components. Company administrators enable services and create customer requests. At creation, active steps and prices are copied into the request so later catalog edits cannot silently change an existing quote. Agents can only read and update requests assigned to their authenticated user ID through `/api/agent`.

Messages support validated image, video, audio, and PDF attachments. The API accepts an attachment only when its declared MIME type is allow-listed and matches its data URL prefix. Conversation membership is checked before reading or sending. For large production volume, replace database data URLs with encrypted object storage while retaining the same authorization checks.

Migration `010_company_owned_services.sql` assigns every newly created service to an organization. Company administrators can create and edit only services whose `organization_id` matches their authenticated organization. Legacy platform services remain opt-in shared catalog entries. Super administrators must select an owning company when creating a new service. Relationship pickers use searchable option lists while the API independently validates ownership, so manually changing a browser field cannot bypass tenant isolation.

Service deletion is permission-scoped: super administrators may delete any catalog service, while company administrators may delete only a service owned by their organization. Catalog sub-services and reusable steps cascade on deletion. Existing applications keep their immutable `request_steps` pricing snapshot; references to deleted catalog records become null rather than deleting application history.

### AI conversation history

Migration `011_ai_conversations.sql` groups assistant messages into user-owned conversations. `/api/communications/ai/conversations` lists and creates chats, while nested message routes load and append to one chat. Every read, write, and delete checks the authenticated owner. Legacy assistant messages are retained in a migrated “Previous chat.” The first prompt automatically becomes the new chat title.

## Allocation, customer workspace, and scheduled meetings

Migration `012_agent_allocations_customer_workspace_meeting_reminders.sql` adds explicit agent-to-sub-service allocations. Request creation always resolves the customer organization on the server. A manually selected agent must be active, belong to that organization, and have the requested sub-service allocation. Without a manual selection, Phynxa reuses the customer's current eligible agent; otherwise it chooses the eligible same-company agent with the fewest open requests. There is no cross-company fallback.

Customer endpoints live under `/api/customer` and expose only the authenticated customer's catalog, requests, assigned agents, documents, transactions, and overview. Customers can submit requests, but cannot select or impersonate an agent.

Meetings receive an unguessable generated room link when no link is supplied. A server-side, idempotent reminder worker claims each reminder in MySQL before sending it, notifies accepted/pending participants approximately ten minutes before the start, changes the meeting to `in_progress` at start time, and sends a second real-time/push notification.

