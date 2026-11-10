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

## First super administrator

Create a normal account through signup, then—only while no super administrator exists—run:

`npm run promote:super-admin -w backend -- user@example.com`

The command refuses to run after the first super administrator exists. Sign in again after promotion so the API issues a new role token.

Do not copy or open the legacy Rawabi `.env`. Never commit `.env`, service-account JSON, refresh tokens, OTPs, or production logs.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start API and web client |
| `npm run build` | Compile API/web and type-check mobile |
| `npm run migrate -w backend` | Apply pending migrations |
| `npm run start -w mobile-app` | Start Expo development server |

## Migration policy

Migrations are immutable after application. Add a new numbered file for each change. Back up production before schema changes. Legacy data migration will be separate and audited; plaintext legacy passwords must never be copied.

## Definition of done

Every feature requires validation, authorization, audit coverage for sensitive actions, tests, documentation updates, responsive web behavior, and mobile/API compatibility. Admin queries must include tenant scope. Security failures return generic public messages and keep detailed server logs with secrets redacted.
