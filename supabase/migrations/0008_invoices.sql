-- Invoices for client bills (/admin/tagihan). Run after 0007, before deploying the code that uses it.
-- RLS is on with no policies: only the service role key can read or write. Tests: tests/sql/run.sh.

alter table public.clients
  add column if not exists email text not null default '' check (char_length(email) <= 200),
  add column if not exists npwp  text not null default '' check (npwp ~ '^([0-9]{15,16})?$');
alter table public.billing_settings
  add column if not exists sender_name    text not null default '',
  add column if not exists sender_address text not null default '',
  add column if not exists sender_contact text not null default '',
  add column if not exists npwp           text not null default '' check (npwp ~ '^([0-9]{15,16})?$');

-- amount stays what the client pays, PPN included. price is before PPN; null means the same as amount.
alter table public.bills
  add column if not exists price bigint check (price > 0),
  add column if not exists ppn   boolean not null default false;
alter table public.bills drop constraint if exists bills_ppn_price_check;
alter table public.bills add constraint bills_ppn_price_check check (not ppn or price is not null);

create table if not exists public.invoices (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  bill_id       uuid not null references public.bills (id) on delete restrict,
  status        text not null default 'draft' check (status in ('draft', 'approved', 'cancelled')),
  version       int not null default 1,       -- raised by every save; approval names the version the owner saw
  lines         jsonb not null default '[]',
  note          text not null default '' check (char_length(note) <= 500),
  number        text unique,
  content       jsonb,                        -- everything on the PDF, frozen at approval
  approved_at   timestamptz,
  cancelled_at  timestamptz,
  pdf_path      text,
  constraint invoices_number_check check ((status = 'draft') = (number is null) and (status = 'draft') = (content is null))
);
create unique index if not exists invoices_one_per_bill_idx on public.invoices (bill_id) where status <> 'cancelled';
create index if not exists invoices_bill_idx on public.invoices (bill_id);
drop trigger if exists invoices_set_updated_at on public.invoices;
create trigger invoices_set_updated_at before update on public.invoices
  for each row execute function public.set_updated_at();
alter table public.invoices enable row level security;

-- One row per press and channel.
create table if not exists public.invoice_sends (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  invoice_id     uuid not null references public.invoices (id) on delete restrict,
  channel        text not null check (channel in ('whatsapp', 'email')),
  recipient      text not null,
  status         text not null default 'sending' check (status in ('sending', 'sent', 'delivered', 'read', 'failed', 'uncertain')),
  client_key     uuid not null,
  wa_message_id  text unique,
  error          text,
  unique (client_key, channel)
);
create unique index if not exists invoice_sends_one_at_a_time_idx on public.invoice_sends (invoice_id, channel) where status = 'sending';
create index if not exists invoice_sends_invoice_idx on public.invoice_sends (invoice_id, created_at desc);
drop trigger if exists invoice_sends_set_updated_at on public.invoice_sends;
create trigger invoice_sends_set_updated_at before update on public.invoice_sends
  for each row execute function public.set_updated_at();
alter table public.invoice_sends enable row level security;

create table if not exists public.invoice_counters (
  year  int primary key,
  last  int not null
);
alter table public.invoice_counters enable row level security;

-- An approved invoice and its bill must keep asking for the same amount.
create or replace function public.lock_invoiced_bill() returns trigger language plpgsql set search_path = public as $$
begin
  if (new.description, new.amount, new.price, new.ppn, new.due_date) is distinct from (old.description, old.amount, old.price, old.ppn, old.due_date)
     and exists (select 1 from public.invoices where bill_id = old.id and status = 'approved') then
    raise exception 'invoice_locked';
  end if;
  return new;
end $$;
drop trigger if exists bills_lock_invoiced on public.bills;
create trigger bills_lock_invoiced before update on public.bills
  for each row execute function public.lock_invoiced_bill();

-- Numbers and freezes a draft in one step. Null when the draft, or the bill, is no longer what the owner saw.
-- Every function here locks the bill first, then the invoice.
create or replace function public.approve_invoice(p_id uuid, p_version int, p_content jsonb, p_now timestamptz default now())
returns text language plpgsql set search_path = public as $$
declare
  b public.bills;
  v_date date := (p_now at time zone 'Asia/Jakarta')::date;
  v_year int := extract(year from v_date);
  v_last int;
  v_number text;
begin
  select * into b from public.bills where id = (select bill_id from public.invoices where id = p_id) for update;
  if not found or b.status <> 'open'
     or (p_content->>'subtotal')::bigint is distinct from coalesce(b.price, b.amount)
     or (p_content->>'total')::bigint is distinct from b.amount
     or (p_content->>'dueDate')::date is distinct from b.due_date then
    return null;
  end if;
  perform 1 from public.invoices where id = p_id and status = 'draft' and version = p_version for update;
  if not found then return null; end if;

  insert into public.invoice_counters as c (year, last) values (v_year, 1)
    on conflict (year) do update set last = c.last + 1 returning last into v_last;
  v_number := 'INV-' || v_year || '-' || lpad(v_last::text, greatest(4, length(v_last::text)), '0');
  update public.invoices set status = 'approved', number = v_number, approved_at = p_now,
    content = p_content || jsonb_build_object('number', v_number, 'date', v_date)
    where id = p_id;
  return v_number;
end $$;

create or replace function public.cancel_invoice(p_id uuid) returns boolean language plpgsql set search_path = public as $$
begin
  perform 1 from public.bills where id = (select bill_id from public.invoices where id = p_id) and status = 'open' for update;
  if not found then return false; end if;
  update public.invoices set status = 'cancelled', cancelled_at = now() where id = p_id and status = 'approved';
  return found;
end $$;

create or replace function public.cancel_bill(p_id uuid) returns boolean language plpgsql set search_path = public as $$
begin
  update public.bills set status = 'cancelled' where id = p_id and status = 'open';
  if not found then return false; end if;
  update public.invoices set status = 'cancelled', cancelled_at = now() where bill_id = p_id and status = 'approved';
  delete from public.invoices where bill_id = p_id and status = 'draft';
  return true;
end $$;

-- As in 0005, and the next bill keeps its price and PPN. The old version must go: two would make a call with
-- two arguments ambiguous.
drop function if exists public.pay_bill(uuid, date);
create or replace function public.pay_bill(p_id uuid, p_next_due date, p_next_amount bigint default null)
returns boolean language plpgsql set search_path = public as $$
declare b public.bills;
begin
  update public.bills set status = 'paid', paid_at = now() where id = p_id and status = 'open' returning * into b;
  if not found then return false; end if;
  if b.recurrence <> 'none' then
    if p_next_due is null or p_next_due <= b.due_date then raise exception 'next due date required'; end if;
    insert into public.bills (client_id, description, kind, price, ppn, amount, due_date, recurrence, anchor_day, previous_bill_id)
    values (b.client_id, b.description, b.kind, b.price, b.ppn, coalesce(p_next_amount, b.amount), p_next_due, b.recurrence, b.anchor_day, b.id);
  end if;
  return true;
end $$;

do $$
declare f text;
begin
  foreach f in array array['approve_invoice(uuid, int, jsonb, timestamptz)', 'cancel_invoice(uuid)', 'cancel_bill(uuid)', 'pay_bill(uuid, date, bigint)'] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon, authenticated', f);
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
  -- Private: invoices are only downloaded through the admin.
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('invoices', 'invoices', false) on conflict (id) do nothing;
  end if;
end $$;
