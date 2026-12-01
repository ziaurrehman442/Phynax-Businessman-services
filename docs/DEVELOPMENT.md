# Development and Operations

## Prerequisites

Node.js 22 LTS, npm 10+, and MySQL 8.0+.

## First run

1. Run `npm install` at the repository root.
2. Copy `backend/.env.example` to `backend/.env`; use new Phynxa values only.
3. Create an empty MySQL database and least-privilege application user.
4. Run `npm run migrate -w backend`.
5. Copy `my-app/.env.example` to `my-app/.env`.
6. Run `npm run dev` for web/API.
7. Run `npm run start -w mobile-app` for Expo.

For a physical phone, the phone and computer must share a network. The app derives the API host from Metro automatically. If discovery is unavailable, copy `mobile-app/.env.example` to `mobile-app/.env` and set `EXPO_PUBLIC_API_URL` to the computer's LAN IP—not `localhost` or `10.0.2.2`.

## First super administrator

Create a normal account through signup, then—only while no super administrator exists—run:

`npm run promote:super-admin -w backend -- user@example.com`

The command refuses to run after the first super administrator exists. Sign in again after promotion so the API issues a new role token.

Do not copy or open the legacy Rawabi `.env`. Never commit `.env`, service-account JSON, refresh tokens, OTPs, or production logs.

## Commands

| Command                       | Purpose                               |
| ----------------------------- | ------------------------------------- |
| `npm run dev`                 | Start API and web client              |
| `npm run build`               | Compile API/web and type-check mobile |
| `npm run migrate -w backend`  | Apply pending migrations              |
| `npm run start -w mobile-app` | Start Expo development server         |

## Migration policy

Migrations are immutable after application. Add a new numbered file for each change. Back up production before schema changes. Legacy data migration will be separate and audited; plaintext legacy passwords must never be copied.

## User profiles and sidebar

- `GET /api/profile` returns the signed-in user's name, email, phone, role, locale, avatar, and organization name.
- `PATCH /api/profile` updates the user's name, phone, locale, and profile picture. It is available to every role and records a `profile.updated` audit event.
- Profile pictures accept PNG, JPEG, or WebP data URLs up to 1 MB from the web interface. They are stored in `user_profiles.avatar_data`; move them to managed object storage before allowing larger uploads.
- The sidebar workspace selector uses the organization name when one exists and falls back to the user's workspace name. The account control is pinned to the bottom and opens profile settings and logout actions.
- Migration `005_user_profiles.sql` creates the shared profile record and locale preference. Run the normal migration command after deployment.

## Communications, meetings, and live notifications

- Migrations `006_realtime_communications.sql` and `007_device_push_tokens.sql` create conversations, participant read cursors, presence, meetings, and mobile push registrations.
- `GET /api/realtime` upgrades to an authenticated WebSocket. The first frame must be `{ "type": "authenticate", "token": "..." }`; clients then send a heartbeat every 20 seconds.
- All messaging endpoints live below `/api/communications`. A user can open a direct thread only with their assigned agent. Support and complaint requests are routed to the owning company administrators.
- Opening a conversation calls `PATCH /api/communications/conversations/:id/read`. Opening a notification calls `PATCH /api/communications/notifications/:id/read`.
- Meeting invitations, changes, responses, messages, read receipts, presence, and notifications are delivered as real-time events and remain recoverable from MySQL after reconnect.
- Read operations are idempotent: the server publishes a read receipt only when a message cursor or notification actually changes. Web clients coalesce event bursts for 300 ms and never poll continuously.
- Mobile registers Expo tokens through `POST /api/devices`. Set a real EAS project ID before testing remote push on a development build; foreground WebSocket alerts work without background push registration.
- The current WebSocket registry is process-local. Before running more than one API instance, connect event publication through Redis or another shared broker.

## Definition of done

Every feature requires validation, authorization, audit coverage for sensitive actions, tests, documentation updates, responsive web behavior, and mobile/API compatibility. Admin queries must include tenant scope. Security failures return generic public messages and keep detailed server logs with secrets redacted.
## Admin dashboard

Run `npm run migrate -w backend` after pulling the admin module. Sign in with a user whose role is `admin` and whose `organization_id` is set. The web app automatically opens the company dashboard. Admin APIs are available at `/api/admin`; they require an admin access token and return only data for that admin's company.

The service workflow editor is under Super admin → Services → Workflow. Configure at least one sub-service and one priced step, then enable that service in Admin → Services. Admins can create a customer and initial application together, or use Admin → Applications → New application. Assigned agents process the copied workflow from Agent → Applications.

Before accepting customer requests, open Admin → Agents → Services and allocate each agent to the sub-services they are trained to handle. Automatic assignment deliberately returns HTTP 409 when no eligible agent exists; allocate an agent instead of weakening the tenant/service constraint.

Migration `012_agent_allocations_customer_workspace_meeting_reminders.sql` adds agent allocations and meeting reminder state. The API process runs a 30-second idempotent reminder check. For multi-instance production deployments, all instances may run it safely because the database claim prevents duplicate notification delivery.

Migration `013_customer_family_members.sql` adds customer-owned family/staff records. See `RAWABI_CLIENT_PARITY.md` for the page mapping and the authoritative step-pricing rules.

Chat attachments are limited to 8 MB in the web client and to the server allow-list: JPEG, PNG, WebP, GIF, MP4, WebM, supported audio formats, and PDF.

## System backup and restore

- Super admin → Backups creates two records: an encrypted full-database JSON snapshot and a project-source ZIP.
- Source archives exclude `.env`, `.env.*`, `node_modules`, build output, Git metadata, logs, and prior backup folders.
- Every archive has a SHA-256 checksum. Downloads decrypt only after authorization and verify integrity before returning data.
- Database restore accepts database snapshots only and requires the exact confirmation text `RESTORE`. Restore is audited and preserves `system_backups` and `schema_migrations`.
- Code archives are download-only. Deploy them through the normal reviewed deployment process; the live API never overwrites its own executable files.
- Backup downloads contain sensitive operational data. Store downloaded files in encrypted, access-controlled storage and apply a retention policy.
- Migration `017_complete_system_backups.sql` adds backup type, filename, and ZIP support.


## Backend image storage

Uploaded images live in `backend/upload`, grouped by purpose in folders such as `profiles`, `documents`, `receipts`, and `catalog`. Set `IMAGE_STORAGE_DIR` to an absolute path to use another permanent disk. All backend instances using the same database must have access to the same image directory. Keep this directory private and include it alongside the database in infrastructure backups.

Run `npm run migrate:images -w backend` with older backend processes stopped when upgrading an existing installation. The regular backend migration command also performs this step. Each record is verified against the file before the database update commits. The migration can be rerun after interruption.

New JPEG, PNG, and WebP uploads are optimized on the backend. Display photos keep their format and use a maximum long edge of 768 pixels for profiles, 1600 for catalog images, and 2400 elsewhere. Documents, receipts, audit images, and QR codes use lossless compression only. Smaller files and animations are kept as uploaded. To optimize existing disk-backed records, run `npm run compress:images -w backend`. Existing files are retained so outstanding signed URLs remain valid. The private `.compression-v1` folder prevents repeat encoding.
