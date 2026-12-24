-- Client billing and automatic WhatsApp payment reminders. Run after 0004.
-- RLS is on with no policies: only the service role key (admin pages, reminder runner) can read or write.

create table if not exists public.clients (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  name              text not null check (char_length(name) between 2 and 80),
  business_name     text not null default '' check (char_length(business_name) <= 120),
  whatsapp          text not null check (whatsapp ~ '^[1-9][0-9]{7,14}$'),
  wa_opt_in_at      timestamptz,               -- when the owner recorded the client's consent; null = never message
  reminders_paused  boolean not null default false,
  notes             text not null default '' check (char_length(notes) <= 2000)
);
drop trigger if exists clients_set_updated_at on public.clients;
create trigger clients_set_updated_at before update on public.clients
  for each row execute function public.set_updated_at();
alter table public.clients enable row level security;

create table if not exists public.bills (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  client_id             uuid not null references public.clients (id) on delete restrict,
  description           text not null check (char_length(description) between 3 and 120),
  kind                  text not null check (kind in ('langganan', 'hosting', 'domain', 'lainnya')),
  amount                bigint not null check (amount > 0),   -- whole rupiah
  due_date              date not null,
  recurrence            text not null check (recurrence in ('none', 'monthly', 'yearly')),
  anchor_day            int not null check (anchor_day between 1 and 31),  -- keeps "31st" across short months
  status                text not null default 'open' check (status in ('open', 'paid', 'cancelled')),
  paid_at               timestamptz,
  previous_bill_id      uuid unique references public.bills (id) on delete set null,
  follow_up_alerted_at  timestamptz
);
create index if not exists bills_open_due_idx on public.bills (due_date) where status = 'open';
create index if not exists bills_client_idx on public.bills (client_id, due_date desc);
drop trigger if exists bills_set_updated_at on public.bills;
create trigger bills_set_updated_at before update on public.bills
  for each row execute function public.set_updated_at();
alter table public.bills enable row level security;

-- One row per reminder. The unique key is what prevents sending the same reminder twice.
create table if not exists public.bill_reminders (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  bill_id        uuid not null references public.bills (id) on delete cascade,
  due_date       date not null,
  stage          int not null check (stage in (-7, -1, 0, 3, 7)),
  status         text not null default 'sending' check (status in ('sending', 'sent', 'delivered', 'read', 'failed')),
  wa_message_id  text unique,
  error          text,
  unique (bill_id, due_date, stage)
);
drop trigger if exists bill_reminders_set_updated_at on public.bill_reminders;
create trigger bill_reminders_set_updated_at before update on public.bill_reminders
  for each row execute function public.set_updated_at();
alter table public.bill_reminders enable row level security;

create table if not exists public.billing_settings (
  id              int primary key default 1 check (id = 1),
  bank_name       text not null default '',
  account_number  text not null default '',
  account_holder  text not null default ''
);
insert into public.billing_settings (id) values (1) on conflict do nothing;
alter table public.billing_settings enable row level security;

-- Marks a bill paid and creates the next one in a single step. A second call changes nothing.
create or replace function public.pay_bill(p_id uuid, p_next_due date)
returns boolean language plpgsql set search_path = public as $$
declare b public.bills;
begin
  update public.bills set status = 'paid', paid_at = now() where id = p_id and status = 'open' returning * into b;
  if not found then return false; end if;
  if b.recurrence <> 'none' then
    if p_next_due is null or p_next_due <= b.due_date then raise exception 'next due date required'; end if;
    insert into public.bills (client_id, description, kind, amount, due_date, recurrence, anchor_day, previous_bill_id)
    values (b.client_id, b.description, b.kind, b.amount, p_next_due, b.recurrence, b.anchor_day, b.id);
  end if;
  return true;
end $$;
revoke all on function public.pay_bill(uuid, date) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function public.pay_bill(uuid, date) from anon, authenticated;
    grant execute on function public.pay_bill(uuid, date) to service_role;
  end if;
end $$;
