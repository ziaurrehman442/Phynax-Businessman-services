# Security Policy

## Baseline

Do not commit secrets or reuse the legacy Rawabi environment. Public signup cannot select a role. Legacy plaintext passwords/OTPs must not be migrated. Report suspected credential exposure immediately and rotate affected keys.

## Dependency audit status (10 November 2026)

The application compiles successfully. `npm audit --omit=dev` currently reports advisories in Expo/Metro tooling and transitive packages. npm offers only forced breaking changes, including incompatible Expo/router changes, for most of them; these were not applied blindly. The Fastify authentication implementation is not on the reported dependency paths.

Before mobile store release: upgrade to the first compatible patched Expo SDK, rebuild native clients, run `npm audit --omit=dev`, and complete Android/iOS security testing. Do not process untrusted image/CSS/project files through affected Expo build tools in CI meanwhile.

## Production checklist

- Use managed secrets and independent high-entropy JWT/refresh/OTP keys.
- Use TLS only and `NODE_ENV=production` so refresh cookies are Secure.
- Use a least-privilege MySQL account and encrypted backups.
- Restrict API and database networks; enable WAF/rate monitoring.
- Add CSRF protection before adding state-changing cookie-authenticated routes.
- Rotate the data-encryption derivation key using a planned re-encryption process; losing the key makes Stripe secrets and encrypted backups unrecoverable.
- Verify Stripe webhook signatures before automatically recording gateway transactions.
- Run SAST, dependency audit, penetration testing and restore drills.
- Define token/key rotation and incident response procedures.
