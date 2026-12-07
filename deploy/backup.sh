#!/bin/bash
set -euo pipefail
F=/tmp/vibetrades-$(date +%F-%H%M).dump
sudo -u postgres pg_dump -Fc vibetrades > "$F"
aws s3 cp "$F" s3://trade-aarvion-723322847012/backups/ --region ap-south-1 --only-show-errors
echo "$(date '+%F %T') backup $(basename "$F") $(stat -c %s "$F") bytes" >> /var/log/trade-aarvion-backup.log
rm -f "$F"
