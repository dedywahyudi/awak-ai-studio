import test from 'node:test';
import assert from 'node:assert/strict';
import { rewritePart, saveCarousel, saveTikTok, setTikTokPosted, suggestIdeas, writeSet } from '../lib/content-runner.ts';
import { fakeDb } from './fake-db.mjs';

const NOW = new Date('2027-01-10T03:00:00Z');
const ID = '00000000-0000-4000-8000-000000000001';
const input = { id: ID, topic: 'Balas chat', note: 'Catatan', parts: ['instagram', 'tiktok'], topicId: '' };
const slides = (n) => Array.from({ length: n }, (_, i) => ({ title: `Judul ${'abcdefg'[i]}`, body: 'Isi' }));
const draft = { instagram: { slides: slides(5), caption: 'Halo', hashtags: ['#AI'] }, tiktok: { script: 'Naskah', caption: 'Pendek' } };
const article = { title: 'Judul baik', slug: 'judul-baik', excerpt: 'Ringkas', category: 'Tips Digital', content: 'x'.repeat(60) };

const setup = ({ tables = {}, fails, ...over } = {}) => {
  tables.content_sets ??= [];
  const asked = [], finished = [], uploads = [];
  // short versions of the functions in 0010_content_studio.sql; the real ones are tested in tests/sql/content.sql
  const rpcs = {
    claim_content_set: (a) => {
      const old = tables.content_sets.find((s) => s.id === a.p_id);
      if (old && old.status !== 'failed') return { claimed: false, claimed_at: null };
      if (old) Object.assign(old, { status: 'writing', claimed_at: 'c2' });
      else tables.content_sets.push({ id: a.p_id, topic: a.p_topic, note: a.p_note, parts: a.p_parts, topic_id: a.p_topic_id, status: 'writing', claimed_at: 'c1' });
      return { claimed: true, claimed_at: old ? 'c2' : 'c1' };
    },
    finish_content_set: (a) => (finished.push(a), (tables.content_sets.find((s) => s.id === a.p_id).status = 'ready'), { ok: true }),
    save_carousel: (a) => {
      const post = tables.social_posts.find((p) => p.id === a.p_id);
      if (tables.social_post_results?.some((r) => r.post_id === a.p_id)) return { result: 'posted' };
      if (post.updated_at !== a.p_seen) return { result: 'changed' };
      Object.assign(post, { caption: a.p_caption, slides: a.p_slides, image_urls: a.p_image_urls, channels: a.p_channels, status: a.p_status, scheduled_at: a.p_scheduled_at, updated_at: `${a.p_seen}+` });
      return { result: 'ok', updated_at: post.updated_at };
    },
  };
  const deps = {
    db: fakeDb(tables, {}, rpcs, fails), now: () => NOW, brand: 'Awak', sources: () => 'Buka 24 jam', aiReady: true, emailReady: true,
    ask: async (o) => (asked.push(o), o.parse(o.schema.properties.content ? article : o.schema.properties.ideas ? { ideas: ['Ide satu', 'Ide dua', 'Ide tiga', 'Ide empat', 'Ide lima'] } : o.schema.properties.slides ? draft.instagram : o.schema.properties.script ? draft.tiktok : draft)),
    upload: async (bytes) => (uploads.push(bytes), `https://x.test/${uploads.length}.jpg`), ...over,
  };
  return { deps, tables, asked, finished, uploads };
};

test('one press writes the chosen parts; a second press asks nothing', async () => {
  const s = setup();
  const [a, b] = await Promise.all([writeSet(s.deps, input), writeSet(s.deps, input)]);
  assert.ok(a.ok && b.ok && a.created && b.created);
  assert.equal(s.asked.length, 1);
  assert.match(s.asked[0].messages[0].content, /Balas chat[\s\S]*Catatan/);
  assert.deepEqual([s.finished.length, s.finished[0].p_claimed_at, s.finished[0].p_article], [1, 'c1', null]);
  assert.deepEqual(s.finished[0].p_social, { slides: slides(5), caption: 'Halo\n\n#AI' });
  assert.deepEqual(s.finished[0].p_tiktok, draft.tiktok);

  const only = setup();
  await writeSet(only.deps, { ...input, parts: ['article'] });
  assert.deepEqual([only.asked.length, only.finished[0].p_social, only.finished[0].p_tiktok, only.finished[0].p_article.slug], [1, null, null, 'judul-baik']);
  const all = setup();
  await writeSet(all.deps, { ...input, parts: ['instagram', 'tiktok', 'article'] });
  assert.equal(all.asked.length, 2);
});

test('a failing or malformed answer stores no draft and keeps the topic', async () => {
  const bad = [
    async () => { throw new Error('Claude stopped: max_tokens'); },
    async (o) => o.parse({ ...draft, instagram: { ...draft.instagram, slides: slides(2) } }),
    async (o) => (o.schema.properties.content ? Promise.reject(new Error('x')) : o.parse(draft)), // only the article fails
  ];
  for (const ask of bad) {
    const s = setup({ ask });
    const r = await writeSet(s.deps, { ...input, parts: ['instagram', 'tiktok', 'article'] });
    assert.deepEqual([r.ok, r.created, s.finished.length], [false, true, 0]);
    assert.deepEqual([s.tables.content_sets[0].status, s.tables.content_sets[0].topic, s.tables.content_sets[0].note], ['failed', 'Balas chat', 'Catatan']);
    s.deps.ask = setup().deps.ask;
    assert.ok((await writeSet(s.deps, input)).ok, 'can be tried again');
  }
  const s = setup({ fails: { 'rpc.finish_content_set': { code: '23514', message: 'x' } } });
  assert.equal((await writeSet(s.deps, input)).ok, false);
  assert.equal(s.tables.content_sets[0].status, 'failed');
});

test('invalid input, no AI key and no migration are explained before anything is asked', async () => {
  const cases = [[{}, { ...input, topic: '' }, /ditandai/], [{ aiReady: false }, input, /ANTHROPIC_API_KEY/], [{ fails: { 'rpc.claim_content_set': { code: 'PGRST202', message: 'x' } } }, input, /0010_content_studio/]];
  for (const [over, data, message] of cases) {
    const s = setup(over);
    const r = await writeSet(s.deps, data);
    assert.ok(!r.ok && !r.created);
    assert.match(r.message, message);
    assert.equal(s.asked.length, 0);
  }
});

const carousel = () => ({
  content_sets: [{ id: ID, topic: 'Balas chat', note: 'Hemat 40%', status: 'ready' }],
  social_posts: [{ id: 'p1', set_id: ID, slides: slides(3), caption: 'Lama', image_urls: ['a', 'b', 'c'], channels: ['instagram', 'facebook'], status: 'scheduled', scheduled_at: '2027-01-11T03:00:00Z', updated_at: 'v1' }],
  social_post_results: [],
  tiktok_items: [{ id: 't1', set_id: ID, script: 'Lama', caption: 'Lama', planned_at: '2027-01-11T03:00:00+00:00', reminded_at: 'x', posted_at: null, updated_at: 'v1' }],
});

test('a rewrite gives a new draft without pictures, and never replaces an edit or a posted post', async () => {
  const s = setup({ tables: carousel() });
  const r = await rewritePart(s.deps, { setId: ID, part: 'instagram', instruction: 'lebih santai', seen: 'v1' });
  assert.ok(r.ok);
  assert.match(s.asked[0].messages[0].content, /lebih santai/);
  assert.match(s.asked[0].messages[0].content, /Judul a/);
  const post = s.tables.social_posts[0];
  assert.deepEqual([post.status, post.image_urls, post.slides.length, post.channels.length], ['draft', [], 5, 2]);
  assert.deepEqual([r.seen, r.text], ['v1+', { slides: slides(5), caption: 'Halo\n\n#AI' }]); // the form shows it without a reload
  await rewritePart(s.deps, { setId: ID, part: 'tiktok', instruction: '', seen: 'v1' });
  assert.deepEqual([s.tables.tiktok_items[0].script, s.tables.tiktok_items[0].planned_at], ['Naskah', null]);

  // edited while the AI was writing
  for (const part of ['instagram', 'tiktok']) {
    const e = setup({ tables: carousel() });
    const row = part === 'instagram' ? e.tables.social_posts[0] : e.tables.tiktok_items[0];
    const ask = e.deps.ask;
    e.deps.ask = async (o) => (Object.assign(row, { caption: 'Suntingan', updated_at: 'v2' }), ask(o));
    assert.equal((await rewritePart(e.deps, { setId: ID, part, instruction: '', seen: 'v1' })).ok, false);
    assert.equal(row.caption, 'Suntingan');
    // already changed or posted: not even asked
    assert.equal((await rewritePart(e.deps, { setId: ID, part, instruction: '', seen: 'v1' })).ok, false);
    assert.equal(e.asked.length, 1);
  }
  const p = setup({ tables: carousel() });
  p.tables.social_post_results.push({ post_id: 'p1' });
  p.tables.tiktok_items[0].posted_at = 'x';
  for (const part of ['instagram', 'tiktok']) assert.equal((await rewritePart(p.deps, { setId: ID, part, instruction: '', seen: 'v1' })).ok, false);
  assert.equal(p.asked.length, 0);
});

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 1]);
const edit = { postId: 'p1', seen: 'v1', slides: slides(3), caption: 'Hemat 40%', channels: ['instagram'], scheduledAt: '2027-01-12T10:00', checked: [], approve: true, images: [jpeg, jpeg, jpeg] };

test('approval stores exactly the pictures given; a draft stores none', async () => {
  const s = setup({ tables: carousel() });
  const r = await saveCarousel(s.deps, edit); // 40% is in the note
  assert.ok(r.ok, r.message);
  assert.deepEqual([r.seen, s.tables.social_posts[0].status, s.tables.social_posts[0].image_urls.length, s.tables.social_posts[0].scheduled_at], ['v1+', 'scheduled', 3, '2027-01-12T03:00:00.000Z']);
  const d = await saveCarousel(s.deps, { ...edit, seen: 'v1+', approve: false, images: [], channels: [], caption: '', slides: [{ title: '', body: '' }], scheduledAt: '' });
  assert.ok(d.ok);
  assert.deepEqual([s.tables.social_posts[0].status, s.tables.social_posts[0].image_urls], ['draft', []]);
  assert.equal(s.uploads.length, 3);
});

test('approval is refused, and nothing uploaded, when something is wrong', async () => {
  const cases = [[{ caption: 'Hemat 70%' }, 'numbers'], [{ images: [jpeg] }, 'images'], [{ images: [jpeg, jpeg, new Uint8Array([1, 2, 3])] }, 'images'], [{ images: [jpeg, jpeg, new Uint8Array(3_600_000).fill(0xff)] }, 'images'], [{ caption: '[PERLU DIVERIFIKASI: x]' }, 'caption'], [{ scheduledAt: '2026-01-01T10:00' }, 'scheduledAt'], [{ channels: ['x'] }, 'channels']];
  for (const [over, key] of cases) {
    const s = setup({ tables: carousel() });
    const r = await saveCarousel(s.deps, { ...edit, ...over });
    assert.ok(!r.ok && r.errors?.[key], key);
    assert.equal(s.uploads.length, 0);
    assert.equal(s.tables.social_posts[0].caption, 'Lama');
  }
  const s = setup({ tables: carousel() });
  assert.ok((await saveCarousel(s.deps, { ...edit, caption: 'Hemat 70%', checked: ['70%'] })).ok);
  assert.match((await saveCarousel(s.deps, edit)).message, /berubah/); // v1 is old now
  const failed = setup({ tables: carousel(), upload: async () => { throw new Error('x'); } });
  assert.equal((await saveCarousel(failed.deps, edit)).ok, false);
  assert.equal(failed.tables.social_posts[0].caption, 'Lama');
});

test('TikTok: planning, reminders and marking by hand', async () => {
  const base = { id: 't1', script: 'Naskah', caption: 'Pendek', checked: [], plan: true };
  const item = (s) => s.tables.tiktok_items[0];
  let s = setup({ tables: carousel() });
  assert.ok((await saveTikTok(s.deps, { ...base, seen: 'v1', plannedAt: '2027-01-11T10:00' })).ok); // the same moment
  assert.equal(item(s).reminded_at, 'x');
  s = setup({ tables: carousel() });
  assert.ok((await saveTikTok(s.deps, { ...base, seen: 'v1', plannedAt: '2027-01-12T10:00' })).ok);
  assert.deepEqual([item(s).planned_at, item(s).reminded_at], ['2027-01-12T03:00:00.000Z', null]);
  for (const [over, key] of [[{ script: '[PERLU DIVERIFIKASI: x]' }, 'script'], [{ script: '' }, 'script'], [{ caption: '[perlu diverifikasi]' }, 'caption'], [{ plannedAt: '2026-01-01T10:00' }, 'plannedAt'], [{ script: 'Hemat 70%' }, 'numbers']]) {
    s = setup({ tables: carousel() });
    const r = await saveTikTok(s.deps, { ...base, seen: 'v1', plannedAt: '2027-01-12T10:00', ...over });
    assert.ok(!r.ok && r.errors?.[key], key);
    assert.equal(item(s).script, 'Lama');
  }
  s = setup({ tables: carousel() });
  assert.ok((await saveTikTok(s.deps, { ...base, seen: 'v1', script: 'Hemat 70%', plannedAt: '', plan: false })).ok);
  assert.deepEqual([item(s).script, item(s).planned_at], ['Hemat 70%', null]);
  assert.match((await saveTikTok(s.deps, { ...base, seen: 'old', plannedAt: '', plan: false })).message, /berubah/);

  for (const link of ['http://tiktok.com/x', 'https://tiktok.com.evil.test/x', 'javascript:alert(1)', 'https://eviltiktok.com/']) assert.equal((await setTikTokPosted(s.deps, 't1', 'v1', true, link)).ok, false, link);
  assert.equal(item(s).posted_at, null);
  assert.match((await setTikTokPosted(s.deps, 't1', 'old', true, '')).message, /berubah/);
  assert.equal((await setTikTokPosted(s.deps, 't1', 'v1', true, 'https://vt.tiktok.com/abc')).seen, 'v1');
  assert.deepEqual([item(s).posted_at, item(s).link], [NOW.toISOString(), 'https://vt.tiktok.com/abc']);
  assert.equal((await saveTikTok(s.deps, { ...base, seen: item(s).updated_at, plannedAt: '', plan: false })).ok, false);
  assert.ok((await setTikTokPosted(s.deps, 't1', 'v1', false, '')).ok);
  assert.deepEqual([item(s).posted_at, item(s).link], [null, null]);
});

test('without email the owner is told that no reminder comes', async () => {
  const s = setup({ tables: carousel(), emailReady: false });
  const r = await saveTikTok(s.deps, { id: 't1', seen: 'v1', script: 'Naskah', caption: '', checked: [], plan: true, plannedAt: '2027-01-12T10:00' });
  assert.ok(r.ok);
  assert.match(r.message, /belum terhubung/);
});

test('AI errors are logged by kind, never with text', async () => {
  const logs = [], original = console.error;
  console.error = (...a) => logs.push(a.join(' '));
  try {
    for (const message of ['Claude answered 401', 'rahasia pelanggan']) await writeSet(setup({ ask: async () => { throw new Error(message); } }).deps, input);
  } finally {
    console.error = original;
  }
  assert.match(logs[0], /401/);
  assert.doesNotMatch(logs[1], /rahasia/);
});

test('ideas are suggested, never saved by themselves', async () => {
  const s = setup({ tables: { content_topics: [{ topic: 'Ide lama', created_at: '1' }] } });
  const r = await suggestIdeas(s.deps);
  assert.equal(r.ideas.length, 5);
  assert.match(s.asked[0].messages[0].content, /Ide lama/);
  assert.equal(s.tables.content_topics.length, 1);
  assert.deepEqual((await suggestIdeas(setup({ ask: async () => { throw new Error('x'); } }).deps)).ideas, []);
});
