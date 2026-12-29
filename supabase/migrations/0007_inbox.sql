-- WhatsApp inbox and AI replies (/admin/pesan). Run after 0006, before deploying the code that uses it.
-- RLS is on with no policies: only the service role key can read or write. Contains personal data: see the
-- 90-day clean-up in lib/inbox-runner.ts.

-- ------------------------------------------------ wa_messages (from 0002): who wrote it, and what became of it
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'wa_messages' and column_name = 'role') then
    alter table public.wa_messages drop constraint if exists wa_messages_role_check;
    alter table public.wa_messages rename column role to author;
    update public.wa_messages set author = case author when 'assistant' then 'ai' else 'customer' end;
  end if;
end $$;
alter table public.wa_messages
  add column if not exists kind        text not null default 'text',
  add column if not exists status      text,
  add column if not exists error       text,
  add column if not exists reply_to    bigint unique references public.wa_messages (id) on delete set null, -- one automatic reply per message
  add column if not exists client_key  uuid unique;   -- one message per press of "Kirim"
update public.wa_messages set status = case author when 'customer' then 'received' else 'sent' end where status is null;
alter table public.wa_messages alter column status set default 'received', alter column status set not null;
alter table public.wa_messages drop constraint if exists wa_messages_author_check;
alter table public.wa_messages add constraint wa_messages_author_check check (author in ('customer', 'ai', 'owner'));
alter table public.wa_messages drop constraint if exists wa_messages_status_check;
alter table public.wa_messages add constraint wa_messages_status_check
  check (status in ('received', 'sending', 'sent', 'delivered', 'read', 'failed', 'uncertain'));
create index if not exists wa_messages_created_at_idx on public.wa_messages (created_at);

-- ------------------------------------------------ one row per chat
create table if not exists public.wa_conversations (
  wa_id             text primary key,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  profile_name      text not null default '',
  state             text not null default 'new' check (state in ('new', 'sending', 'needs_owner', 'ai_answered', 'done')),
  taken_over        boolean not null default false,
  last_in_id        bigint,                 -- newest customer message; an answer to an older one is never sent
  last_customer_at  timestamptz,            -- starts WhatsApp's 24-hour reply window
  last_message_at   timestamptz not null default now(),
  draft             text,
  draft_reason      text
);
create index if not exists wa_conversations_last_message_idx on public.wa_conversations (last_message_at desc);
drop trigger if exists wa_conversations_set_updated_at on public.wa_conversations;
create trigger wa_conversations_set_updated_at before update on public.wa_conversations
  for each row execute function public.set_updated_at();
alter table public.wa_conversations enable row level security;

insert into public.wa_conversations (wa_id, state, last_in_id, last_customer_at, last_message_at)
select wa_id, 'done', max(id) filter (where author = 'customer'),
  coalesce(max(created_at) filter (where author = 'customer'), to_timestamp(0)), max(created_at)
from public.wa_messages group by wa_id
on conflict (wa_id) do nothing;

create table if not exists public.inbox_settings (
  id    int primary key default 1 check (id = 1),
  mode  text not null default 'off' check (mode in ('off', 'draft', 'auto'))
);
insert into public.inbox_settings (id) values (1) on conflict do nothing;
alter table public.inbox_settings enable row level security;
