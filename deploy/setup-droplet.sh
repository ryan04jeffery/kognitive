#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu 24.04 Droplet for Kognitive. Run as root:
#
#   curl -fsSL https://raw.githubusercontent.com/ryan04jeffery/kognitive/main/deploy/setup-droplet.sh -o setup.sh
#   less setup.sh                       # read it first
#   bash setup.sh "<deploy public key>" [site address]
#
# <deploy public key>  the public half of the SSH key GitHub Actions will deploy with
# [site address]       your domain (kognitive.example.com); defaults to <ip>.sslip.io
#
# Safe to re-run: every step checks before it changes anything.
set -euo pipefail

REPO_URL=https://github.com/ryan04jeffery/kognitive.git
APP_DIR=/opt/kognitive
DEPLOY_USER=deploy

[[ $EUID -eq 0 ]] || { echo "Run as root." >&2; exit 1; }
DEPLOY_PUBKEY=${1:?Usage: bash setup.sh "<deploy public key>" [site address]}
[[ $DEPLOY_PUBKEY == ssh-* ]] || { echo "That doesn't look like an SSH public key." >&2; exit 1; }

PUBLIC_IP=$(curl -fsS http://169.254.169.254/metadata/v1/interfaces/public/0/ipv4/address \
  || curl -fsS https://api.ipify.org)
SITE_ADDRESS=${2:-${PUBLIC_IP//./-}.sslip.io}

echo "==> Updates and automatic security patches"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -yq
apt-get install -yq git ufw unattended-upgrades
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "==> Swap (a cushion for MySQL and image pulls on a small Droplet)"
if [[ -z $(swapon --show --noheadings) ]]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Docker"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  # shellcheck disable=SC1091
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

echo "==> Firewall: SSH, HTTP and HTTPS only"
# MySQL and the app publish no ports; only Caddy's 80/443 are reachable from outside.
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

echo "==> Deploy user for GitHub Actions"
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  adduser --disabled-password --gecos '' "$DEPLOY_USER"
fi
# Note: the docker group is effectively root on this machine. The key is only for CI deploys.
usermod -aG docker "$DEPLOY_USER"
install -d -m 700 -o "$DEPLOY_USER" -g "$DEPLOY_USER" "/home/$DEPLOY_USER/.ssh"
AUTH_KEYS="/home/$DEPLOY_USER/.ssh/authorized_keys"
touch "$AUTH_KEYS"
grep -qxF "$DEPLOY_PUBKEY" "$AUTH_KEYS" || echo "$DEPLOY_PUBKEY" >> "$AUTH_KEYS"
chown "$DEPLOY_USER:$DEPLOY_USER" "$AUTH_KEYS"
chmod 600 "$AUTH_KEYS"

echo "==> App checkout in $APP_DIR"
if [[ ! -d $APP_DIR/.git ]]; then
  git clone --quiet "$REPO_URL" "$APP_DIR"
fi
chown -R "$DEPLOY_USER:$DEPLOY_USER" "$APP_DIR"

ENV_FILE=$APP_DIR/deploy/.env
if [[ ! -f $ENV_FILE ]]; then
  echo "==> Generating secrets in $ENV_FILE"
  umask 077
  cat > "$ENV_FILE" <<EOF
SITE_ADDRESS=$SITE_ADDRESS
MYSQL_ROOT_PASSWORD=$(openssl rand -hex 32)
MYSQL_PASSWORD=$(openssl rand -hex 32)
IP_HASH_SALT=$(openssl rand -hex 32)
EOF
  chown "$DEPLOY_USER:$DEPLOY_USER" "$ENV_FILE"
else
  echo "==> Keeping existing $ENV_FILE"
fi

cat <<EOF

Done. Now add these to the GitHub repo (Settings -> Secrets and variables -> Actions):

  Secrets
    DEPLOY_HOST         $PUBLIC_IP
    DEPLOY_USER         $DEPLOY_USER
    DEPLOY_SSH_KEY      (the private half of the key you passed in)
    DEPLOY_KNOWN_HOSTS  $PUBLIC_IP $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)

  Variables
    DEPLOY_ENABLED      true
    SITE_URL            https://$(grep '^SITE_ADDRESS=' "$ENV_FILE" | cut -d= -f2)

Then run the Deploy workflow (Actions -> Deploy -> Run workflow).
EOF
