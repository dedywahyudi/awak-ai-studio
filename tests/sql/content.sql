-- Run by tests/sql/run.sh after all migrations. Uses t.rejects from invoices.sql.
create function t.claim(p_id uuid, p_parts text[] default '{instagram,tiktok}', p_topic_id uuid default null) returns jsonb language sql as
  $$ select claim_content_set(p_id, 'Balas chat lebih cepat', 'catatan', p_parts, p_topic_id) $$;
create function t.slides(n int) returns jsonb language sql as
  $$ select jsonb_agg(jsonb_build_object('title', 'Judul ' || i, 'body', 'Isi')) from generate_series(1, n) i $$;
create function t.urls(n int) returns text[] language sql as $$ select array_agg('https://x.test/' || i || '.jpg') from generate_series(1, n) i $$;
create function t.finish(p_id uuid, p_claim jsonb, p_article jsonb default null) returns jsonb language sql as $$
  select finish_content_set(p_id, (p_claim->>'claimed_at')::timestamptz,
    jsonb_build_object('caption', 'Caption', 'slides', t.slides(5)), '{"script": "Naskah", "caption": "Pendek"}', p_article) $$;
-- a ready set; returns its post
create function t.carousel(p_id uuid default gen_random_uuid()) returns uuid language plpgsql as $$
begin
  perform t.finish(p_id, t.claim(p_id));
  return (select id from social_posts where set_id = p_id);
end $$;
create function t.save(p_id uuid, p_seen timestamptz, p_status text default 'scheduled') returns jsonb language sql as $$
  select save_carousel(p_id, p_seen, 'Baru', t.slides(3), case when p_status = 'scheduled' then t.urls(3) else '{}' end, '{instagram}', p_status, now() + interval '1 day') $$;

do $$
declare s uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); idea uuid; seen timestamptz; p uuid; r jsonb; old jsonb; post social_posts; f text;
  article jsonb := '{"title": "Judul", "slug": "judul-sama", "excerpt": "Ringkas", "category": "Tips Digital", "content": "Isi"}';
begin
  -- posts from before 0010 are untouched
  assert (select image_url = 'https://x.test/lama.jpg' and image_urls = '{}' and slides is null and set_id is null and status = 'scheduled'
          from social_posts where caption = 'Posting lama'), 'old post';

  -- claims
  insert into content_topics (topic) values ('Ide') returning id into idea;
  old := t.claim(s, '{instagram,tiktok,article}', idea);
  assert (old->>'claimed')::boolean, 'claimed';
  assert not (t.claim(s)->>'claimed')::boolean, 'second press';
  update content_sets set claimed_at = claimed_at - interval '4 minutes' where id = s;
  r := t.claim(s, '{instagram,tiktok,article}', idea);
  assert (r->>'claimed')::boolean, 'a stuck set can be taken over';
  update content_sets set claimed_at = claimed_at + interval '1 second' where id = s returning jsonb_build_object('claimed_at', claimed_at) into r;
  assert not (t.finish(s, old, article)->>'ok')::boolean, 'the old claim cannot finish';
  assert not exists (select 1 from social_posts where set_id = s), 'the old claim stored nothing';

  -- finish
  assert (t.finish(s, r, article)->>'ok')::boolean, 'finish';
  select * into post from social_posts where set_id = s;
  assert post.status = 'draft' and post.channels = '{instagram}' and jsonb_array_length(post.slides) = 5 and post.image_urls = '{}', 'carousel draft';
  assert (select script = 'Naskah' and planned_at is null and posted_at is null from tiktok_items where set_id = s), 'tiktok draft';
  assert (select x.status = 'draft' and x.slug = 'judul-sama' and x.published_at is null from posts x join content_sets c on c.article_id = x.id where c.id = s), 'article draft';
  assert (select status = 'ready' from content_sets where id = s), 'ready';
  assert (select status = 'used' and used_at is not null from content_topics where id = idea), 'topic used';
  assert not (t.finish(s, r, article)->>'ok')::boolean, 'finishing twice';
  assert not (t.claim(s)->>'claimed')::boolean, 'a ready set is never written again';

  -- the same slug again gets a suffix
  r := t.claim(s2, '{instagram,tiktok,article}');
  assert (t.finish(s2, r, article)->>'ok')::boolean, 'same slug';
  assert (select x.slug = 'judul-sama-' || left(s2::text, 6) from posts x join content_sets c on c.article_id = x.id where c.id = s2), 'slug suffix';

  -- one bad part stores none of them, and a failed set can be tried again
  s2 := gen_random_uuid();
  r := t.claim(s2, '{instagram,tiktok,article}');
  perform t.rejects(format('select t.finish(%L, %L, %L)', s2, r, article || '{"category": "Salah"}'), 'posts_category_check');
  assert not exists (select 1 from social_posts where set_id = s2) and not exists (select 1 from tiktok_items where set_id = s2), 'nothing half-saved';
  update content_sets set status = 'failed' where id = s2;
  assert (t.claim(s2)->>'claimed')::boolean, 'failed can be tried again';

  -- only the chosen parts
  s2 := gen_random_uuid();
  r := t.claim(s2, '{tiktok}');
  perform finish_content_set(s2, (r->>'claimed_at')::timestamptz, null, '{"script": "N", "caption": "P"}', null);
  assert not exists (select 1 from social_posts where set_id = s2) and exists (select 1 from tiktok_items where set_id = s2), 'tiktok only';
  perform t.rejects(format('select t.claim(%L, %L)', gen_random_uuid(), '{}'), 'content_sets_parts_check');
  perform t.rejects(format('select t.claim(%L, %L)', gen_random_uuid(), '{x}'), 'content_sets_parts_check');

  -- an idea deleted in the meantime does not block writing
  assert (t.claim(gen_random_uuid(), '{tiktok}', gen_random_uuid())->>'claimed')::boolean, 'deleted idea';

  -- the reminder job must not look like an edit; everything else must
  update tiktok_items set updated_at = '2020-01-01Z' where set_id = s2; -- the trigger replaces it
  select updated_at into seen from tiktok_items where set_id = s2;
  perform pg_sleep(0.01);
  update tiktok_items set reminded_at = now() where set_id = s2;
  assert (select updated_at = seen and reminded_at is not null from tiktok_items where set_id = s2), 'reminder keeps updated_at';

  -- saving
  r := t.save(post.id, post.updated_at);
  assert r->>'result' = 'ok', 'saved';
  assert (select status = 'scheduled' and caption = 'Baru' and cardinality(image_urls) = 3 from social_posts where id = post.id), 'scheduled';
  assert t.save(post.id, '2020-01-01Z')->>'result' = 'changed', 'edited elsewhere';
  assert t.save(gen_random_uuid(), now())->>'result' = 'changed', 'unknown post';
  insert into social_post_results (post_id, channel) values (post.id, 'instagram');
  assert t.save(post.id, (r->>'updated_at')::timestamptz)->>'result' = 'posted', 'already picked up';
  perform t.rejects(format($q$update social_posts set image_urls = '{a,b}' where id = %L$q$, post.id), 'social_posts_carousel_complete');
  p := t.carousel();
  perform t.rejects(format($q$update social_posts set status = 'scheduled', scheduled_at = now() where id = %L$q$, p), 'social_posts_carousel_complete');
  perform t.rejects(format($q$update social_posts set slides = t.slides(1), image_urls = '{a}', status = 'scheduled', scheduled_at = now() where id = %L$q$, p), 'social_posts_carousel_complete');

  foreach f in array array['claim_content_set(uuid, text, text, text[], uuid)', 'finish_content_set(uuid, timestamptz, jsonb, jsonb, jsonb)',
    'save_carousel(uuid, timestamptz, text, jsonb, text[], text[], text, timestamptz)'] loop
    assert not has_function_privilege('anon', 'public.' || f, 'execute') and not has_function_privilege('authenticated', 'public.' || f, 'execute'), 'closed ' || f;
    assert has_function_privilege('service_role', 'public.' || f, 'execute'), 'open to the server ' || f;
  end loop;
  foreach f in array array['content_sets', 'tiktok_items'] loop
    assert (select relrowsecurity from pg_class where oid = ('public.' || f)::regclass), 'rls ' || f;
  end loop;
end $$;
