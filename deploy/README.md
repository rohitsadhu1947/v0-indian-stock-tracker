# Deploy: trade.aarvion.ai on AWS EC2

The app runs on one EC2 server in AWS Mumbai (`ap-south-1`). The server runs the app, PostgreSQL 17, Caddy (HTTPS) and the scheduled jobs. No secrets are in this folder: they are in AWS Secrets Manager.

## What is where

| Thing | Value |
|---|---|
| Server | EC2 `t4g.small`, Ubuntu 24.04 ARM, tag `project=trade-aarvion` |
| Address | `https://trade.aarvion.ai` (Route 53 A record to the server's Elastic IP) |
| Secrets | Secrets Manager `trade-aarvion/prod` (region `ap-south-1`) |
| Code releases and backups | S3 bucket `trade-aarvion-723322847012` (`releases/`, `backups/` kept 7 days, `data/market.db`) |
| Server access | AWS SSM only (no SSH, port 22 closed) |
| Database | PostgreSQL 17 on the server, database `vibetrades`, user `app`, localhost only |

## Files

| File | Goes to | Job |
|---|---|---|
| `setup-server.sh` | run once | Install Node 24, PostgreSQL 17, Caddy, AWS CLI, 2 GB swap, IST clock, `app` user |
| `setup-database.sh` | run once | Create the database and user, password read from the secret |
| `env-refresh.sh` | `/opt/trade-aarvion/bin/` | Build `/etc/trade-aarvion.env` from the secret |
| `deploy.sh` | `/opt/trade-aarvion/bin/` | Download a release from S3, build it, switch to it, restart |
| `cron.sh` | `/opt/trade-aarvion/bin/` | Call one scheduled job on the app |
| `backup.sh` | `/opt/trade-aarvion/bin/` | Dump the database to S3 |
| `trade-aarvion.service` | `/etc/systemd/system/` | Runs the app (`next start` on 127.0.0.1:3000) |
| `Caddyfile` | `/etc/caddy/Caddyfile` | HTTPS for the domain, and rewrites `localhost:3000` redirects to the domain |
| `crontab` | `/etc/cron.d/trade-aarvion` | Job times in IST and the 02:15 backup |
| `logrotate` | `/etc/logrotate.d/trade-aarvion` | Weekly log cleanup |

## Deploy a new version

1. On a laptop, from the repo, package a pushed commit and upload it:
   ```bash
   SHA=$(git rev-parse --short HEAD)
   git archive --format=tar.gz -o release-$SHA.tgz HEAD
   aws s3 cp release-$SHA.tgz s3://trade-aarvion-723322847012/releases/$SHA.tgz --region ap-south-1
   ```
2. Run the deploy on the server:
   ```bash
   aws ssm send-command --region ap-south-1 --instance-ids <instance-id> \
     --document-name AWS-RunShellScript \
     --parameters 'commands=["/opt/trade-aarvion/bin/deploy.sh <SHA>"]'
   ```
3. Check `https://trade.aarvion.ai/api/health` returns `"status":"ok"`.

If the build fails, the script stops before switching, so the old version keeps running.

## Roll back

Old releases stay in `/home/app/releases/`. Point back to one and restart:
```bash
ln -sfn /home/app/releases/<old-SHA> /home/app/app && systemctl restart trade-aarvion
```

## Database changes

Migrations are SQL files in `db/migrations/manual/`, run by hand. They are not run by `deploy.sh`.

Do not run `drizzle-kit push` on the server: it drops tables that are not in `db/schema.ts`, such as `rate_limit_buckets`.

## Price data

`daily_bars` is loaded from a SQLite store built on a laptop (`npm run data:sync`), uploaded to `s3://.../data/market.db`, then published on the server from the app folder with `npx tsx scripts/data/publish-bars.ts`. `deploy.sh` links `/home/app/data` into each release for this. After that, the 20:30 job keeps prices current.

## Backups and restore

`backup.sh` runs daily at 02:15 IST and writes `s3://trade-aarvion-723322847012/backups/vibetrades-<date>.dump`. To restore:
```bash
aws s3 cp s3://trade-aarvion-723322847012/backups/<file>.dump /tmp/restore.dump --region ap-south-1
sudo -u postgres pg_restore --clean --if-exists -d vibetrades /tmp/restore.dump
```

## Logs

| Log | Where |
|---|---|
| App | `journalctl -u trade-aarvion` |
| Scheduled jobs | `/var/log/trade-aarvion-cron.log` |
| Backups | `/var/log/trade-aarvion-backup.log` |
| HTTPS | `journalctl -u caddy` |

## Known gaps

- Old releases are never deleted. Each is about 0.6 to 1 GB, so clean `/home/app/releases/` before the 19 GB disk fills.
- SSM runs commands with `sh`, not `bash`. Send scripts as a file and run them with `bash`.
