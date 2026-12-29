#!/usr/bin/env bash
# Tests the invoice and lead functions on a throwaway local Postgres. Needs initdb, pg_ctl and psql on the PATH.
# Usage: bash tests/sql/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
dir=$(mktemp -d "${TMPDIR:-/tmp}/awak-sql.XXXXXX")
port=$(node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
stop() { pg_ctl -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"; }
trap stop EXIT
initdb -D "$dir/data" -U postgres -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$dir/data" -o "-p $port -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" -l "$dir/log" -w start >/dev/null
sql() { PGOPTIONS='-c client_min_messages=warning' psql -h 127.0.0.1 -p "$port" -U postgres -tAq -v ON_ERROR_STOP=1 "$@"; }

sql -c "create role anon; create role authenticated; create role service_role bypassrls;"
for f in supabase/migrations/000[1-7]*.sql; do sql -f "$f"; done
sql -c "insert into clients (id, name, whatsapp) values ('00000000-0000-0000-0000-0000000000c1', 'Lama', '6281200000001');
        insert into bills (id, client_id, description, kind, amount, due_date, recurrence, anchor_day)
        values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', 'Tagihan lama', 'hosting', 500000, '2027-01-31', 'monthly', 31);"
sql -f supabase/migrations/0008_invoices.sql
sql -f supabase/migrations/0008_invoices.sql
sql -c "insert into leads (nama, nama_bisnis, kontak, jenis_kebutuhan, deskripsi, status) values ('Lead lama', 'Usaha', '0812', 'Asisten AI', 'Butuh bot', 'closed')"
sql -f supabase/migrations/0009_leads.sql
sql -f supabase/migrations/0009_leads.sql
sql -f tests/sql/invoices.sql
sql -f tests/sql/leads.sql

fail() { echo "FAIL: $1"; exit 1; }

# Ten drafts approved at once: ten numbers in a row.
sql -c "select t.draft('par' || i) from generate_series(1, 10) i" >/dev/null
pids=()
for i in $(seq 1 10); do sql -c "select t.approve('par$i', '2031-05-01T00:00Z')" >>"$dir/par" & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done
[ "$(sort -u "$dir/par" | tr '\n' ' ')" = "$(for i in $(seq 1 10); do printf 'INV-2031-%04d ' "$i"; done)" ] || fail "parallel approvals: $(tr '\n' ' ' <"$dir/par")"

# One draft approved five times at once: one number.
sql -c "select t.draft('same')" >/dev/null
pids=()
for i in 1 2 3 4 5; do sql -c "select t.approve('same', '2032-05-01T00:00Z')" >>"$dir/same" & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done
[ "$(grep -c INV "$dir/same")" = 1 ] || fail "same draft approved more than once"
[ "$(sql -c "select last from invoice_counters where year = 2032")" = 1 ] || fail "a number was skipped"

# Approval while the bill's amount changes: one of the two loses, they never disagree.
sql -c "select t.draft('race' || i) from generate_series(1, 12) i" >/dev/null
pids=()
for i in $(seq 1 12); do
  sql -c "select t.approve('race$i')" >/dev/null & pids+=($!)
  sql -c "update bills set price = 1, ppn = false, amount = 1 where description = 'race$i'" >/dev/null 2>&1 &
done
for p in "${pids[@]}"; do wait "$p"; done
wait || true
[ "$(sql -c "select count(*) from invoices i join bills b on b.id = i.bill_id where i.status = 'approved' and (i.content->>'total')::bigint <> b.amount")" = 0 ] || fail "an invoice differs from its bill"

clients() { sql -c "select count(*) from clients where whatsapp = '$1'"; }

# One lead converted five times at once: one client, and every press gets that client.
sql -c "select t.lead('lima')" >"$dir/lead"
pids=()
for i in 1 2 3 4 5; do sql -c "select t.convert('$(cat "$dir/lead")', '6281400000001')->>'client_id'" >>"$dir/once" & pids+=($!); done
for p in "${pids[@]}"; do wait "$p"; done
[ "$(clients 6281400000001)" = 1 ] || fail "one lead made several clients"
[ "$(wc -l <"$dir/once" | tr -d ' ') $(sort -u "$dir/once" | wc -l | tr -d ' ')" = "5 1" ] || fail "presses got different clients"

# Different leads and a chat with one number, all at once: one client.
sql -c "select t.lead('sama' || i) from generate_series(1, 6) i" >"$dir/leads"
pids=()
while read -r id; do
  sql -c "select t.convert('$id', '6281400000002')" >/dev/null & pids+=($!)
  sql -c "select convert_chat('6281400000002', 'Sari')" >/dev/null & pids+=($!)
done <"$dir/leads"
for p in "${pids[@]}"; do wait "$p"; done
[ "$(clients 6281400000002)" = 1 ] || fail "one number made several clients"

# The same two cases with the first press certainly still open: the second must wait for it.
slow() { sql -c "begin; select $1; select pg_sleep(1.5); commit" >/dev/null & }
slow_ready() { for _ in $(seq 1 100); do [ "$(sql -c "select count(*) from pg_stat_activity where wait_event = 'PgSleep'")" = 1 ] && return; sleep 0.05; done; fail "the slow press never started"; }
id=$(sql -c "select t.lead('lambat')")
slow "t.convert('$id', '6281400000003')"
slow_ready
[ "$(sql -c "select t.convert('$id', '6281400000004')->>'result'")" = already ] || fail "the second press on one lead did not wait"
[ "$(clients 6281400000004)" = 0 ] || fail "the second press made another client"
wait
id=$(sql -c "select t.lead('lambat2')")
slow "t.convert('$id', '6281400000005')"
slow_ready
[ "$(sql -c "select convert_chat('6281400000005', 'Sari')->>'result'")" = exists ] || fail "the chat did not wait for the number"
wait

echo 'sql ok'
