#!/bin/bash
set -euo pipefail
umask 027
aws secretsmanager get-secret-value --region ap-south-1 --secret-id trade-aarvion/prod --query SecretString --output text \
  | python3 -c 'import sys,json
s=json.load(sys.stdin)
for k,v in s.items():
    if k in ("DB_PASSWORD","ADMIN_EMAIL","ADMIN_PASSWORD"): continue
    print(f"{k}={v}")
print("NODE_ENV=production")' > /etc/trade-aarvion.env.tmp
chown root:app /etc/trade-aarvion.env.tmp && chmod 640 /etc/trade-aarvion.env.tmp
mv /etc/trade-aarvion.env.tmp /etc/trade-aarvion.env
echo "env file refreshed: $(grep -c = /etc/trade-aarvion.env) keys"
