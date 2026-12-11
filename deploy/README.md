# Deploying to a DigitalOcean Droplet

Production runs on one Droplet that can host several projects. It has two Docker Compose stacks:

- **A shared proxy** ([`proxy/`](proxy), installed at `/opt/proxy`): one Caddy that
  owns ports 80 and 443, gets and renews a Let's Encrypt certificate for every site, and routes by
  domain. Each site is one small file in `/opt/proxy/sites/`. Apps are reached by name over a
  shared `web` Docker network, and static sites are served straight from `/srv/www/<name>`.
- **The auction house** ([`docker-compose.yml`](docker-compose.yml), at `/opt/auction-house`):
  - The app, from the image CI publishes to GitHub Container Registry, with a health check on
    `GET /api/health`. It joins the `web` network as `auction-house-app` and publishes no ports.
  - MySQL 8.4 on the auction house's private network only, which other projects can't reach. Its data is in
    a Docker volume and its settings are sized for a small Droplet.

Socket rooms, rate limits and background jobs live in memory, so the app runs as one instance.
Measured under use, the auction house's stack plus Caddy needs about 500 MB, so it runs on a 1 GB
Droplet. The setup script adds swap as a cushion. Resize to 2 GB before adding another app with a
database; static sites cost almost nothing.

**Continuous deployment.** When CI passes on `main`, the
[Deploy workflow](../.github/workflows/deploy.yml) builds the image, tags it with the commit
(`sha-…`) and `latest`, and pushes it to `ghcr.io`. It then connects to the Droplet over SSH as a
restricted `deploy` user, with the host key pinned. There it checks out that commit, pulls the image
with a short-lived token, restarts with `docker compose up --wait` (which waits for the health
check) and smoke-tests the public URL. The deployed tag is written to the server's `.env`, so a
reboot keeps running the same version. To roll back, run the workflow from an older commit.

## First-time setup

1. **Create the Droplet:** Ubuntu 24.04, 1 GB RAM or more, with your own SSH key. If you have a
   domain, point an `A` record at the Droplet's IP. Without one, the app is served at
   `auction-house.<ip-with-dashes>.sslip.io` with a real certificate.
2. **Make a deploy key** for GitHub Actions on your own machine (no passphrase, used only for this):

   ```bash
   ssh-keygen -t ed25519 -N '' -C auction-house-deploy -f ~/.ssh/auction_house_deploy
   ```

3. **Run the setup script** on the Droplet as root. It installs Docker, enables the firewall
   (SSH, HTTP and HTTPS only), automatic security updates and swap, and creates the `deploy` user.
   It then clones the repo to `/opt/auction-house`, generates the secrets into `deploy/.env`, and
   starts the shared proxy with the auction house's site registered:

   ```bash
   # from your machine: copy the deploy key's public half up, then log in
   scp ~/.ssh/auction_house_deploy.pub root@<droplet-ip>:
   ssh root@<droplet-ip>

   # on the Droplet
   curl -fsSL https://raw.githubusercontent.com/ryan04jeffery/ryans-auction-house/main/deploy/setup-droplet.sh -o setup.sh
   less setup.sh   # read before running
   bash setup.sh "$(cat auction_house_deploy.pub)" auction.example.com   # domain optional
   ```

4. **Add the secrets and variables** the script prints to the GitHub repo
   (Settings → Secrets and variables → Actions): `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`
   (the private key), `DEPLOY_KNOWN_HOSTS`, and the variables `DEPLOY_ENABLED=true` and `SITE_URL`.
5. **Deploy:** Actions → Deploy → Run workflow. Every later merge to `main` deploys itself.

Secrets exist only in `deploy/.env` on the Droplet (readable by the `deploy` user only) and in
GitHub's encrypted secrets. `.env` files are git-ignored and excluded from the Docker build context.

**Useful commands on the Droplet** (as `deploy`, in `/opt/auction-house/deploy`):
`docker compose ps`, `docker compose logs -f app`, and
`docker compose exec mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" auction_house' > backup.sql`
for a backup. Visitor sandboxes are disposable, so DigitalOcean's weekly Droplet backups are enough.

## Adding another project to the Droplet

- **A static site** (e.g. a personal page): copy its built files to `/srv/www/<name>`, then copy
  [`proxy/sites/static-site.caddy.example`](proxy/sites/static-site.caddy.example) to
  `/opt/proxy/sites/<name>.caddy` and set its address and folder.
- **An app in containers:** give its Compose file the external `web` network and a network alias,
  publish no ports, and add a site file with `reverse_proxy <alias>:<port>`.

Then reload Caddy, which picks up the change without dropping connections:

```bash
cd /opt/proxy && docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
```
