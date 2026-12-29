-- Content studio in /admin/sosial: one topic becomes a carousel, a TikTok script and optionally an article draft.
-- Run after 0009. Tests: tests/sql/run.sh. RLS is on with no policies: only the service role key can read or write.

create table if not exists public.content_sets (
  id          uuid primary key, -- made by the page, so pressing the button twice is one set
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  topic       text not null,
  note        text not null default '',
  parts       text[] not null,
  status      text not null default 'writing' check (status in ('writing', 'ready', 'failed')),
  claimed_at  timestamptz not null default now(),
  topic_id    uuid references public.content_topics (id) on delete set null,
  article_id  uuid references public.posts (id) on delete set null,
  constraint content_sets_topic_check check (char_length(topic) between 3 and 200),
  constraint content_sets_note_check check (char_length(note) <= 2000),
  constraint content_sets_parts_check check (cardinality(parts) > 0 and parts <@ array['instagram', 'tiktok', 'article'])
);
create index if not exists content_sets_created_idx on public.content_sets (created_at desc);
drop trigger if exists content_sets_set_updated_at on public.content_sets;
create trigger content_sets_set_updated_at before update on public.content_sets
  for each row execute function public.set_updated_at();
alter table public.content_sets enable row level security;

alter table public.social_posts
  add column if not exists set_id     uuid unique references public.content_sets (id) on delete set null,
  add column if not exists slides     jsonb,
  add column if not exists image_urls text[] not null default '{}';
-- An approved carousel has exactly one picture per slide.
alter table public.social_posts drop constraint if exists social_posts_carousel_complete;
alter table public.social_posts add constraint social_posts_carousel_complete check (
  slides is null or status = 'draft' or (jsonb_array_length(slides) between 2 and 10 and cardinality(image_urls) = jsonb_array_length(slides))
);

-- TikTok is posted by hand. The site only reminds the owner.
create table if not exists public.tiktok_items (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  set_id       uuid not null unique references public.content_sets (id) on delete cascade,
  script       text not null default '' check (char_length(script) <= 4000),
  caption      text not null default '' check (char_length(caption) <= 2200),
  planned_at   timestamptz,
  reminded_at  timestamptz,
  posted_at    timestamptz,
  link         text
);
drop trigger if exists tiktok_items_set_updated_at on public.tiktok_items;
-- Sending a reminder is not an edit: an open form must still be able to save.
create trigger tiktok_items_set_updated_at before update on public.tiktok_items
  for each row when ((to_jsonb(old) - 'reminded_at') is distinct from (to_jsonb(new) - 'reminded_at')) execute function public.set_updated_at();
alter table public.tiktok_items enable row level security;

-- Only the caller that gets claimed = true may ask the AI. A failed set, or one stuck for 3 minutes, can be claimed again.
create or replace function public.claim_content_set(p_id uuid, p_topic text, p_note text, p_parts text[], p_topic_id uuid)
returns jsonb language plpgsql set search_path = public as $$
declare
  claim timestamptz;
begin
  insert into public.content_sets as s (id, topic, note, parts, topic_id, claimed_at)
  values (p_id, p_topic, p_note, p_parts, (select t.id from public.content_topics t where t.id = p_topic_id), clock_timestamp())
  on conflict (id) do update
    set topic = excluded.topic, note = excluded.note, parts = excluded.parts, topic_id = excluded.topic_id,
        status = 'writing', claimed_at = excluded.claimed_at
    where s.status = 'failed' or (s.status = 'writing' and s.claimed_at < now() - interval '3 minutes')
  returning s.claimed_at into claim;
  return jsonb_build_object('claimed', claim is not null, 'claimed_at', claim);
end $$;

-- Stores all drafts of a set, or none. Does nothing when another press has taken the set over.
create or replace function public.finish_content_set(p_id uuid, p_claimed_at timestamptz, p_social jsonb, p_tiktok jsonb, p_article jsonb)
returns jsonb language plpgsql set search_path = public as $$
declare
  s public.content_sets;
  article uuid;
  article_slug text := p_article->>'slug';
begin
  select * into s from public.content_sets where id = p_id and status = 'writing' and claimed_at = p_claimed_at for update;
  if not found then return jsonb_build_object('ok', false); end if;
  if jsonb_typeof(p_social) = 'object' then
    insert into public.social_posts (set_id, caption, slides, channels)
    values (p_id, p_social->>'caption', p_social->'slides', array['instagram']);
  end if;
  if jsonb_typeof(p_tiktok) = 'object' then
    insert into public.tiktok_items (set_id, script, caption) values (p_id, p_tiktok->>'script', p_tiktok->>'caption');
  end if;
  if jsonb_typeof(p_article) = 'object' then
    if exists (select 1 from public.posts where slug = article_slug) then article_slug := article_slug || '-' || left(p_id::text, 6); end if;
    insert into public.posts (title, slug, excerpt, category, content, status)
    values (p_article->>'title', article_slug, p_article->>'excerpt', p_article->>'category', p_article->>'content', 'draft')
    returning id into article;
  end if;
  update public.content_topics set status = 'used', used_at = now(), post_id = coalesce(article, post_id) where id = s.topic_id and status = 'queued';
  update public.content_sets set status = 'ready', article_id = article where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- The posting job inserts a row in social_post_results before it posts. That insert waits for the lock taken here,
-- so an edit is either seen by the job or refused.
-- result: ok | posted (the job has it) | changed (edited elsewhere, or gone)
create or replace function public.save_carousel(
  p_id uuid, p_seen timestamptz, p_caption text, p_slides jsonb, p_image_urls text[], p_channels text[], p_status text, p_scheduled_at timestamptz
) returns jsonb language plpgsql set search_path = public as $$
declare
  post public.social_posts;
begin
  select * into post from public.social_posts where id = p_id and slides is not null for update;
  if not found then return jsonb_build_object('result', 'changed'); end if;
  if exists (select 1 from public.social_post_results where post_id = p_id) then return jsonb_build_object('result', 'posted'); end if;
  if post.updated_at <> p_seen then return jsonb_build_object('result', 'changed'); end if;
  update public.social_posts
  set caption = p_caption, slides = p_slides, image_urls = p_image_urls, channels = p_channels, status = p_status, scheduled_at = p_scheduled_at
  where id = p_id returning * into post;
  return jsonb_build_object('result', 'ok', 'updated_at', post.updated_at);
end $$;

do $$
declare f text;
begin
  foreach f in array array['claim_content_set(uuid, text, text, text[], uuid)', 'finish_content_set(uuid, timestamptz, jsonb, jsonb, jsonb)',
    'save_carousel(uuid, timestamptz, text, jsonb, text[], text[], text, timestamptz)'] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon, authenticated', f);
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;
