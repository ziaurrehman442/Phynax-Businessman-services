# Phynxa

Clean redevelopment of the legacy Rawabi platform. Phase 1 contains the authentication API, database migrations, and responsive web/mobile-ready authentication UI.

## Documentation

- Open [docs/PHYNXA_HANDBOOK.html](docs/PHYNXA_HANDBOOK.html) in a browser for the complete handbook and clickable outline.
- Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for boundaries and security decisions.
- Read [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for setup and operating rules.
- Read [SECURITY.md](SECURITY.md) before production or dependency changes.

## Start locally

1. Copy `backend/.env.example` to `backend/.env` and provide secrets/database details.
2. Copy `my-app/.env.example` to `my-app/.env`.
3. Run `npm install`.
4. Run `npm run migrate -w backend`.
5. Run `npm run dev`.

The Expo mobile client is in `mobile-app`; run `npm run start -w mobile-app` after configuring its API URL and EAS project ID.

Public registration always creates a `user`. Elevated roles will only be provisioned later by authorized admin workflows.
