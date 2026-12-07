#!/usr/bin/env bash
# Nightly pg_dump of Supabase nntn-nonmeat-stock (emjqulzikpxorvpaaiww) to this Mac.
# Source of truth: TTT3P/nntn scripts/nonmeat-pg-backup.sh. Deploy = copy to ~/tt3p/backups/nntn-nonmeat-stock/backup.sh
# (launchd runs the deployed copy so a branch switch in this repo cannot break the nightly job).
# Pattern copied from nntn-stock-greenfield ops/prod/backup.sh (ERP).
# Secret: DB URL read from macOS Keychain item "nntn-nonmeat-db-url" (never printed).
# Retention: dumps older than 30 days are moved to ~/tt3p/_archive/<date>_nntn-nonmeat-stock-backups/.
set -euo pipefail

PG_BIN=/opt/homebrew/opt/postgresql@17/bin   # server is PG 17 → pg_dump must be >= 17
backup_directory=${NONMEAT_BACKUP_DIR:-$HOME/tt3p/backups/nntn-nonmeat-stock}
archive_root=$HOME/tt3p/_archive
timestamp=$(date +%Y-%m-%d_%H%M)

dump_name="${timestamp}.dump"
dump_path="$backup_directory/$dump_name"
temporary_dump="${dump_path}.partial"
archive_directory="$archive_root/${timestamp%%_*}_nntn-nonmeat-stock-backups"

mkdir -p "$backup_directory"
chmod 700 "$backup_directory"

db_url=$(security find-generic-password -s nntn-nonmeat-db-url -w) || {
  printf '%s keychain item nntn-nonmeat-db-url not readable\n' "$(date '+%F %T')" >&2; exit 1; }

trap 'rm -f "$temporary_dump"' EXIT

# Custom format, whole database; log data of net._http_response + cron.job_run_details excluded (structure kept) · TINE 2026-12-07 ~09:58 ICT "เอาแบบที่แนะนำเลยครับ".
# Supabase-managed schemas are included so a restore
# into a Supabase project is possible; for a plain local restore use --no-owner --no-acl.
# Up to 3 tries (a transient DNS failure on the pooler host was seen 2026-12-07).
ok=0
for attempt in 1 2 3; do
  if "$PG_BIN/pg_dump" --dbname="$db_url" --format=custom --compress=6 \
       --no-subscriptions \
       --exclude-table-data='net._http_response' \
       --exclude-table-data='cron.job_run_details' \
       --file="$temporary_dump"; then ok=1; break; fi
  printf '%s pg_dump attempt %s failed\n' "$(date '+%F %T')" "$attempt" >&2
  sleep 60
done
[[ $ok == 1 ]] || { printf '%s pg_dump failed after 3 tries\n' "$(date '+%F %T')" >&2; exit 1; }
unset db_url
[[ -s "$temporary_dump" ]] || { printf '%s empty dump\n' "$(date '+%F %T')" >&2; exit 1; }

chmod 600 "$temporary_dump"
mv "$temporary_dump" "$dump_path"
( cd "$backup_directory" && shasum -a 256 "$dump_name" > "${dump_name}.sha256" )
chmod 600 "${dump_path}.sha256"
trap - EXIT

while IFS= read -r -d '' old_dump; do
  mkdir -p "$archive_directory"; chmod 700 "$archive_directory"
  mv "$old_dump" "$archive_directory/"
  [[ -f "${old_dump}.sha256" ]] && mv "${old_dump}.sha256" "$archive_directory/"
done < <(find "$backup_directory" -maxdepth 1 -type f -name '*.dump' -mtime +30 -print0)

printf '%s backup created: %s (%s)\n' "$(date '+%F %T')" "$dump_path" "$(du -h "$dump_path" | cut -f1)"
