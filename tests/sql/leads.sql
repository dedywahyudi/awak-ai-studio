-- Run by tests/sql/run.sh after all migrations. Uses t.rejects from invoices.sql.
create function t.lead(p_name text, p_status text default 'new') returns uuid language sql as $$
  insert into leads (nama, nama_bisnis, kontak, jenis_kebutuhan, deskripsi, status) values (p_name, 'Usaha ' || p_name, '0812', 'Asisten AI', 'Butuh bot', p_status) returning id $$;
create function t.convert(p_id uuid, p_wa text, p_status text default 'new', p_client uuid default null) returns jsonb language sql as
  $$ select convert_lead(p_id, p_status, 'Budi', 'Klinik', p_wa, 'b@example.test', p_client) $$;

do $$
declare l uuid; l2 uuid; r jsonb; c clients; n int; f text;
begin
  -- a lead from before 0009 is untouched
  assert (select status = 'closed' and client_id is null and notes = '' from leads where nama = 'Lead lama'), 'old lead';

  l := t.lead('satu');
  r := t.convert(l, '6281300000001');
  assert r->>'result' = 'created' and r->>'name' = 'Budi', 'created';
  select * into c from clients where id = (r->>'client_id')::uuid;
  assert c.name = 'Budi' and c.business_name = 'Klinik' and c.whatsapp = '6281300000001' and c.email = 'b@example.test' and c.wa_opt_in_at is null, 'client details, no consent';
  assert (select status = 'closed' and client_id = c.id from leads where id = l), 'lead linked';

  select count(*) into n from clients;
  r := t.convert(l, '6281300000001');
  assert r->>'result' = 'already' and (r->>'client_id')::uuid = c.id, 'already';

  -- existing number: nothing changes until the owner links it
  l2 := t.lead('dua');
  r := convert_lead(l2, 'new', 'Lain', 'Lain', '6281300000001', 'x@example.test');
  assert r->>'result' = 'exists' and (r->>'client_id')::uuid = c.id and r->>'name' = 'Budi', 'exists';
  assert (select status = 'new' and client_id is null from leads where id = l2), 'exists changes nothing';
  r := convert_lead(l2, 'new', 'Lain', 'Lain', '6281300000001', 'x@example.test', c.id);
  assert r->>'result' = 'linked', 'linked';
  assert (select client_id = c.id and status = 'closed' from leads where id = l2), 'linked lead';
  assert (select (name, business_name, email) = ('Budi', 'Klinik', 'b@example.test') from clients where id = c.id), 'client unchanged';

  -- refused
  l2 := t.lead('tiga');
  assert t.convert(l2, '6281300000009', 'new', c.id)->>'result' = 'stale', 'client with another number';
  assert t.convert(l2, '6281300000009', 'contacted')->>'result' = 'stale', 'old status';
  assert t.convert(gen_random_uuid(), '6281300000009')->>'result' = 'stale', 'unknown lead';
  assert (select status = 'new' and client_id is null from leads where id = l2), 'refusals change nothing';
  perform t.rejects(format('select t.convert(%L, %L)', l2, '0812'), 'clients_whatsapp_check');
  assert (select status = 'new' and client_id is null from leads where id = l2), 'failed conversion leaves the lead';
  assert (select count(*) from clients) = n, 'no extra clients';

  -- a lead that was given up can still become a client
  assert t.convert(t.lead('empat', 'closed'), '6281300000004', 'closed')->>'result' = 'created', 'closed lead';

  -- only unlinking reopens a converted lead
  perform t.rejects(format('update leads set status = ''contacted'' where id = %L', l), 'leads_client_closed_check');
  update leads set client_id = null, status = 'contacted' where id = l;
  perform t.rejects(format('update leads set notes = repeat(''x'', 2001) where id = %L', l), 'leads_notes_check');

  -- chats
  r := convert_chat('6281300000005', 'Sari');
  assert r->>'result' = 'created', 'chat created';
  assert (select wa_opt_in_at is null and email = '' from clients where id = (r->>'client_id')::uuid), 'chat client, no consent';
  assert convert_chat('6281300000005', 'Lain') = r || '{"result": "exists"}', 'chat exists';

  foreach f in array array['convert_lead(uuid, text, text, text, text, text, uuid)', 'convert_chat(text, text)'] loop
    assert not has_function_privilege('anon', 'public.' || f, 'execute') and not has_function_privilege('authenticated', 'public.' || f, 'execute'), 'no public access to ' || f;
    assert has_function_privilege('service_role', 'public.' || f, 'execute'), 'server access to ' || f;
  end loop;
end $$;
