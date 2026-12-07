#!/bin/bash
JOB="$1"
LOG=/var/log/trade-aarvion-cron.log
set -a; . /etc/trade-aarvion.env; set +a
echo "$(date '+%F %T') $JOB start" >> "$LOG"
curl -s -m 900 -o /tmp/cron-$JOB.json -w "HTTP %{http_code}" -H "Authorization: Bearer $CRON_SECRET" "http://127.0.0.1:3000/api/cron/$JOB" >> "$LOG"
echo " $(head -c 300 /tmp/cron-$JOB.json) [$(date '+%T') end]" >> "$LOG"
