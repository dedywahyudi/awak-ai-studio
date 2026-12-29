-- Run by tests/sql/run.sh after all migrations.
create schema t;

-- A bill of 2.000.000 + PPN with a draft invoice.
create function t.draft(p_name text, p_recurrence text default 'none') returns uuid language plpgsql as $$
declare b uuid; i uuid;
begin
  insert into bills (client_id, description, kind, price, ppn, amount, due_date, recurrence, anchor_day)
  values ('00000000-0000-0000-0000-0000000000c1', p_name, 'langganan', 2000000, true, 2220000, '2027-01-31', p_recurrence, 31) returning id into b;
  insert into invoices (bill_id, lines) values (b, '[]') returning id into i;
  return i;
end $$;
create function t.inv(p_name text) returns invoices language sql as
  $$ select i from invoices i join bills b on b.id = i.bill_id where b.description = p_name order by i.created_at desc, i.id limit 1 $$;
create function t.approve(p_name text, p_now timestamptz default now(), p_change jsonb default '{}', p_version int default 1) returns text language sql as
  $$ select approve_invoice((t.inv(p_name)).id, p_version, '{"subtotal": 2000000, "total": 2220000, "dueDate": "2027-01-31"}'::jsonb || p_change, p_now) $$;
create function t.rejects(p_sql text, p_message text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%' || p_message || '%' then raise exception 'wrong error for %: %', p_sql, sqlerrm; end if;
    return;
  end;
  raise exception 'was accepted: %', p_sql;
end $$;

do $$
declare b bills; i invoices; n int;
begin
  -- existing bill untouched
  select * into b from bills where description = 'Tagihan lama';
  assert b.amount = 500000 and b.price is null and not b.ppn, 'old bill';
  assert pay_bill(b.id, '2027-02-28'), 'two-argument pay_bill';
  select * into b from bills where previous_bill_id = b.id;
  assert b.amount = 500000 and b.price is null and not b.ppn and b.due_date = '2027-02-28', 'next old bill';

  -- an old bill can be invoiced without PPN
  insert into invoices (bill_id, lines) values (b.id, '[]') returning * into i;
  assert approve_invoice(i.id, 1, '{"subtotal": 500000, "total": 500000, "dueDate": "2027-02-28"}', '2029-01-01T00:00Z') = 'INV-2029-0001', 'old bill invoice';

  -- numbers follow the Jakarta year
  perform t.draft('dec'); perform t.draft('jan'); perform t.draft('jan2');
  assert t.approve('dec', '2026-12-31T16:59Z') = 'INV-2026-0001', 'december';
  assert t.approve('jan', '2026-12-31T17:00Z') = 'INV-2027-0001', 'january';
  assert t.approve('jan2', '2026-12-31T17:01Z') = 'INV-2027-0002', 'january 2';
  i := t.inv('jan');
  assert i.status = 'approved' and i.number = 'INV-2027-0001' and i.content->>'number' = i.number and i.content->>'date' = '2027-01-01', 'frozen content';

  -- nothing is approved when anything differs, and no number is used
  perform t.draft('nope');
  assert t.approve('nope', p_version => 2) is null, 'version';
  assert t.approve('nope', p_change => '{"subtotal": 1}') is null, 'subtotal';
  assert t.approve('nope', p_change => '{"total": 1}') is null, 'total';
  assert t.approve('nope', p_change => '{"dueDate": "2027-02-01"}') is null, 'due date';
  assert t.approve('nope', p_change => '{"total": null}') is null, 'missing total';
  assert t.approve('jan') is null, 'already approved';
  update bills set status = 'paid' where description = 'nope';
  assert t.approve('nope') is null, 'paid';
  update bills set status = 'cancelled' where description = 'nope';
  assert t.approve('nope') is null, 'cancelled';
  update bills set status = 'open' where description = 'nope';
  assert t.approve('nope', '2027-06-01T00:00Z') = 'INV-2027-0003', 'no gap';

  -- the bill is locked while its invoice is approved
  perform t.rejects(format('update bills set %s where description = ''jan''', c), 'invoice_locked')
    from unnest(array['description = ''lain''', 'amount = 1', 'price = 1', 'ppn = false', 'due_date = ''2027-02-01''']) c;
  update bills set recurrence = 'monthly', follow_up_alerted_at = now() where description = 'jan';

  -- one invoice at a time per bill
  perform t.rejects(format('insert into invoices (bill_id, lines) values (%L, ''[]'')', i.bill_id), 'duplicate key');

  -- cancelling keeps the number and unlocks the bill
  assert cancel_invoice(i.id), 'cancel';
  assert not cancel_invoice(i.id), 'cancel twice';
  i := t.inv('jan');
  assert i.status = 'cancelled' and i.number = 'INV-2027-0001' and i.cancelled_at is not null, 'number kept';
  update bills set price = 1000000, amount = 1110000 where description = 'jan';
  insert into invoices (bill_id, lines, created_at) values (i.bill_id, '[]', now() + interval '1 second');
  assert t.approve('jan', '2027-06-01T00:00Z', '{"subtotal": 1000000, "total": 1110000}') = 'INV-2027-0004', 'corrected invoice';
  update bills set status = 'paid' where description = 'jan';
  assert not cancel_invoice((t.inv('jan')).id), 'paid bills keep their invoice';
  assert not cancel_invoice(t.draft('ddd')), 'a draft is not cancelled';

  -- stopping a bill
  select * into b from bills where description = 'jan2';
  assert cancel_bill(b.id), 'cancel bill';
  assert (t.inv('jan2')).status = 'cancelled' and (select status from bills where id = b.id) = 'cancelled', 'bill and invoice';
  assert not cancel_bill(b.id), 'cancel bill twice';
  select * into b from bills where description = 'ddd';
  assert cancel_bill(b.id), 'cancel bill with draft';
  assert not exists (select 1 from invoices where bill_id = b.id), 'draft removed';

  -- repeating bills carry price and PPN
  perform t.draft('rep', 'monthly');
  select * into b from bills where description = 'rep';
  assert pay_bill(b.id, '2027-02-28', 2240000), 'pay';
  assert not pay_bill(b.id, '2027-02-28'), 'pay twice';
  select * into b from bills where previous_bill_id = b.id;
  assert b.price = 2000000 and b.ppn and b.amount = 2240000 and b.status = 'open', 'next bill';
  assert pay_bill(b.id, '2027-03-31'), 'pay again';
  assert (select amount = 2240000 and price = 2000000 and ppn from bills where previous_bill_id = b.id), 'amount kept';

  -- sends
  i := t.inv('dec');
  insert into invoice_sends (invoice_id, channel, recipient, client_key) values (i.id, 'whatsapp', '62', '00000000-0000-0000-0000-000000000001');
  insert into invoice_sends (invoice_id, channel, recipient, client_key) values (i.id, 'email', 'a@b.co', '00000000-0000-0000-0000-000000000001');
  perform t.rejects(format('insert into invoice_sends (invoice_id, channel, recipient, client_key) values (%L, ''whatsapp'', ''62'', gen_random_uuid())', i.id), 'duplicate key');
  update invoice_sends set status = 'sent';
  perform t.rejects(format('insert into invoice_sends (invoice_id, channel, recipient, client_key) values (%L, ''whatsapp'', ''62'', ''00000000-0000-0000-0000-000000000001'')', i.id), 'duplicate key');

  -- constraints
  perform t.rejects('update invoices set number = null where status = ''approved''', 'violates check');
  perform t.rejects('update bills set price = null, ppn = true where description = ''ddd''', 'violates check');
end $$;

-- visitors get nothing
grant usage on schema public to anon;
grant select on invoices, invoice_sends, invoice_counters to anon;
set role anon;
do $$ begin
  assert (select count(*) from invoices) + (select count(*) from invoice_sends) + (select count(*) from invoice_counters) = 0, 'anon reads';
  assert not has_function_privilege('approve_invoice(uuid, int, jsonb, timestamptz)', 'execute'), 'anon approve';
  assert not has_function_privilege('cancel_invoice(uuid)', 'execute') and not has_function_privilege('cancel_bill(uuid)', 'execute'), 'anon cancel';
  assert not has_function_privilege('pay_bill(uuid, date, bigint)', 'execute'), 'anon pay';
end $$;
reset role;
do $$ begin
  assert has_function_privilege('service_role', 'approve_invoice(uuid, int, jsonb, timestamptz)', 'execute'), 'service role';
  assert (select count(*) from pg_proc where proname = 'pay_bill') = 1, 'one pay_bill';
end $$;
