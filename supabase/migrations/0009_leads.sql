-- Leads in /admin/lead and one-click conversion to a client. Run after 0008. Tests: tests/sql/run.sh.
-- The status values stay the same (n8n reads them): closed with a client means won, closed without one means lost.

alter table public.leads
  add column if not exists client_id uuid references public.clients (id) on delete set null,
  add column if not exists notes     text not null default '';
alter table public.leads drop constraint if exists leads_notes_check;
alter table public.leads add constraint leads_notes_check check (char_length(notes) <= 2000);
-- An old page can therefore never reopen a converted lead without unlinking it.
alter table public.leads drop constraint if exists leads_client_closed_check;
alter table public.leads add constraint leads_client_closed_check check (client_id is null or status = 'closed');
create index if not exists leads_client_idx on public.leads (client_id);

-- Both functions take the same lock per number, so two presses never create two clients. Consent is never set here.
-- result: created | linked | already (this lead has a client) | exists (the number has one) | stale (nothing changed)
create or replace function public.convert_lead(
  p_id uuid, p_status text, p_name text, p_business text, p_whatsapp text, p_email text, p_client uuid default null
) returns jsonb language plpgsql set search_path = public as $$
declare
  l public.leads;
  c public.clients;
  outcome text := 'linked';
begin
  select * into l from public.leads where id = p_id for update;
  if not found then return jsonb_build_object('result', 'stale', 'client_id', null, 'name', null); end if;
  if l.client_id is not null then
    select * into c from public.clients where id = l.client_id;
    return jsonb_build_object('result', 'already', 'client_id', c.id, 'name', c.name);
  end if;
  if l.status <> p_status then return jsonb_build_object('result', 'stale', 'client_id', null, 'name', null); end if;

  perform pg_advisory_xact_lock(hashtext('client:' || p_whatsapp));
  if p_client is not null then
    select * into c from public.clients where id = p_client and whatsapp = p_whatsapp for key share;
    if not found then return jsonb_build_object('result', 'stale', 'client_id', null, 'name', null); end if;
  else
    select * into c from public.clients where whatsapp = p_whatsapp order by created_at, id limit 1;
    if found then return jsonb_build_object('result', 'exists', 'client_id', c.id, 'name', c.name); end if;
    insert into public.clients (name, business_name, whatsapp, email) values (p_name, p_business, p_whatsapp, p_email) returning * into c;
    outcome := 'created';
  end if;
  update public.leads set client_id = c.id, status = 'closed' where id = p_id;
  return jsonb_build_object('result', outcome, 'client_id', c.id, 'name', c.name);
end $$;

create or replace function public.convert_chat(p_whatsapp text, p_name text) returns jsonb language plpgsql set search_path = public as $$
declare
  c public.clients;
begin
  perform pg_advisory_xact_lock(hashtext('client:' || p_whatsapp));
  select * into c from public.clients where whatsapp = p_whatsapp order by created_at, id limit 1;
  if found then return jsonb_build_object('result', 'exists', 'client_id', c.id, 'name', c.name); end if;
  insert into public.clients (name, whatsapp) values (p_name, p_whatsapp) returning * into c;
  return jsonb_build_object('result', 'created', 'client_id', c.id, 'name', c.name);
end $$;

do $$
declare f text;
begin
  foreach f in array array['convert_lead(uuid, text, text, text, text, text, uuid)', 'convert_chat(text, text)'] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon, authenticated', f);
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;
