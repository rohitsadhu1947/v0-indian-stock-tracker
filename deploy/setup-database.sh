#!/bin/bash
set -euo pipefail
PW=$(aws secretsmanager get-secret-value --region ap-south-1 --secret-id trade-aarvion/prod --query SecretString --output text \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["DB_PASSWORD"])')
sudo -u postgres psql -q -v ON_ERROR_STOP=1 -v pw="$PW" <<'SQL'
SELECT 'CREATE ROLE app LOGIN' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app')\gexec
ALTER ROLE app WITH LOGIN PASSWORD :'pw';
SELECT 'CREATE DATABASE vibetrades OWNER app' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'vibetrades')\gexec
SQL
echo "== settings"
sudo -u postgres psql -tAc "SELECT 'ssl=' || current_setting('ssl') || ' listen=' || current_setting('listen_addresses')"
echo "== login test as app over SSL"
PGPASSWORD="$PW" psql "host=localhost dbname=vibetrades user=app sslmode=require" -tAc \
  "SELECT 'user=' || current_user || ' db=' || current_database() || ' ssl=' || ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()"
unset PW
