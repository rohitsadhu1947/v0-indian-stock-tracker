#!/bin/bash
set -euo pipefail
SHA="$1"
REL=/home/app/releases/$SHA
/opt/trade-aarvion/bin/env-refresh.sh
mkdir -p "$REL"
aws s3 cp "s3://trade-aarvion-723322847012/releases/$SHA.tgz" /tmp/release.tgz --region ap-south-1 --only-show-errors
tar -xzf /tmp/release.tgz -C "$REL" && rm -f /tmp/release.tgz
ln -sfn /home/app/data "$REL/data"
chown -R app:app /home/app/releases
sudo -u app bash -c "cd $REL && set -a && . /etc/trade-aarvion.env && set +a && NODE_ENV=development npm ci --no-audit --no-fund --loglevel=error && npm run build 2>&1 | tail -15"
ln -sfn "$REL" /home/app/app
systemctl restart trade-aarvion 2>/dev/null || true
echo "deployed $SHA"
