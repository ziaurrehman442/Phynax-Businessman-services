#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if (( EUID != 0 )); then echo 'Run sudo bash deploy/install.sh'; exit 1; fi
. /etc/os-release
if [[ $ID == almalinux ]] && (( $(awk '/MemTotal:/ {print $2}' /proc/meminfo) < 1572864 )); then
  swap=/mymindyard.swap
  if (( $(awk '/SwapTotal:/ {print $2}' /proc/meminfo) < 2097152 )); then
    if [[ ! -e $swap ]]; then
      (umask 077; set -C; dd if=/dev/zero bs=1M count=2048 status=none > "$swap")
      mkswap "$swap"
    fi
    if ! swapon --show=NAME --noheadings | grep -Fxq "$swap"; then swapon "$swap"; fi
  fi
  if swapon --show=NAME --noheadings | grep -Fxq "$swap"; then
    if ! grep -q '^/mymindyard\.swap[[:space:]]' /etc/fstab; then
      echo '/mymindyard.swap none swap defaults 0 0' >> /etc/fstab
    fi
  fi
fi
if ! docker compose version >/dev/null 2>&1; then
  if [[ $ID == almalinux && ${VERSION_ID%%.*} == 9 ]]; then
    dnf install -y dnf-plugins-core openssl
    dnf config-manager --add-repo https://download.docker.com/linux/alma/docker-ce.repo
    dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  elif [[ $ID == ubuntu ]]; then
  apt-get update
  apt-get install -y ca-certificates curl openssl
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod 0644 /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  else
    echo 'Install Docker Engine and Compose for this distribution, then rerun.'
    exit 1
  fi
fi
systemctl enable --now docker
umask 077
if [[ ! -e .env ]]; then
  tmp=$(mktemp .env.XXXXXXXX)
  for key in DB_ROOT_PASSWORD DB_PASSWORD JWT_ACCESS_SECRET REFRESH_TOKEN_PEPPER OTP_PEPPER; do
    value=$(openssl rand -hex 32)
    printf '%s=%s\n' "$key" "$value" >> "$tmp"
  done
  mv "$tmp" .env
fi
docker compose build api
docker compose build web
docker compose up -d --wait db
docker compose run --rm -T --no-deps api node dist/database/migrate.js
read -rsp 'Initial super-admin password (12–128 characters, upper/lowercase, digit, symbol): ' admin_password
echo
printf '%s\n' "$admin_password" | docker compose run --rm -T --no-deps \
  -e SUPER_ADMIN_EMAIL=zia.ur.rehman10102@gmail.com -e SUPER_ADMIN_PHONE=+923149501784 \
  api node dist/scripts/bootstrap-super-admin.js
unset admin_password
docker compose up -d --wait
docker compose ps
