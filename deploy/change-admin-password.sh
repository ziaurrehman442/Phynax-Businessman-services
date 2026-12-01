#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
read -rsp 'New super-admin password: ' password
echo
printf '%s\n' "$password" | docker compose exec -T -e SUPER_ADMIN_EMAIL=zia.ur.rehman10102@gmail.com api node dist/scripts/bootstrap-super-admin.js --change-password
