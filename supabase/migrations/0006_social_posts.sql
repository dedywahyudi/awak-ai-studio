-- Social posts written and approved in /admin/sosial. Run after 0005.
-- RLS is on with no policies: only the service role key can read or write.

create table if not exists public.social_posts (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  caption       text not null default '' check (char_length(caption) <= 2200),
  image_url     text,
  channels      text[] not null default '{}' check (channels <@ array['instagram', 'facebook']),
  status        text not null default 'draft' check (status in ('draft', 'scheduled')),
  scheduled_at  timestamptz,
  constraint social_posts_scheduled_complete
    check (status = 'draft' or (scheduled_at is not null and cardinality(channels) > 0))
);
drop trigger if exists social_posts_set_updated_at on public.social_posts;
create trigger social_posts_set_updated_at before update on public.social_posts
  for each row execute function public.set_updated_at();
alter table public.social_posts enable row level security;

-- One row per channel, created when the runner claims it. The unique key prevents double posting.
create table if not exists public.social_post_results (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  post_id      uuid not null references public.social_posts (id) on delete cascade,
  channel      text not null check (channel in ('instagram', 'facebook')),
  status       text not null default 'publishing' check (status in ('publishing', 'posted', 'failed')),
  external_id  text,
  error        text,
  unique (post_id, channel)
);
drop trigger if exists social_post_results_set_updated_at on public.social_post_results;
create trigger social_post_results_set_updated_at before update on public.social_post_results
  for each row execute function public.set_updated_at();
alter table public.social_post_results enable row level security;

-- Public bucket: Instagram and Facebook fetch the image by URL. Uploads happen only through the admin (service role).
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('social', 'social', true) on conflict (id) do nothing;
  end if;
end $$;
