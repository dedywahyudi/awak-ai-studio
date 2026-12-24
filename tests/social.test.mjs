import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { approvalErrors, postState } from '../lib/social-posts.ts';
import { retrySocialPost, runSocialPosts } from '../lib/social-runner.ts';
import { publishToChannel, sendWhatsAppTemplate, verifyMetaSignature } from '../lib/meta.ts';
import { fakeDb } from './fake-db.mjs';

const NOW = new Date('2027-01-10T03:00:00Z');
const setup = (post = {}, over = {}) => {
  const tables = {
    social_posts: [{ id: 'p1', caption: 'Halo', image_url: 'https://x/a.jpg', channels: ['instagram', 'facebook'], status: 'scheduled', scheduled_at: '2027-01-10T02:50:00.000Z', ...post }],
    social_post_results: [],
  };
  const calls = [];
  const deps = {
    db: fakeDb(tables, { social_post_results: ['post_id', 'channel'] }), now: NOW, configured: () => true,
    publish: async (c) => (calls.push(c), `id-${c}`), notify: async () => true, ...over,
  };
  return { tables, calls, deps };
};

test('two runs at once post once per channel', async () => {
  const s = setup();
  await Promise.all([runSocialPosts(s.deps), runSocialPosts(s.deps)]);
  assert.deepEqual([...s.calls].sort(), ['facebook', 'instagram']);
});

test('drafts, future, day-old and unconnected posts stay put', async () => {
  for (const post of [{ status: 'draft' }, { scheduled_at: '2027-01-10T04:00:00.000Z' }, { scheduled_at: '2027-01-08T03:00:00.000Z' }]) {
    const s = setup(post);
    await runSocialPosts(s.deps);
    assert.equal(s.calls.length, 0, JSON.stringify(post));
  }
  const s = setup({}, { configured: () => false });
  await runSocialPosts(s.deps);
  assert.equal(s.tables.social_post_results.length, 0);
});

test('one failed channel does not repost the other', async () => {
  let fail = true;
  const calls = [];
  const s = setup({}, { publish: async (c) => { calls.push(c); if (c === 'instagram' && fail) throw new Error('Ditolak'); return 'x'; } });
  await runSocialPosts(s.deps);
  await runSocialPosts(s.deps);
  assert.deepEqual(calls, ['instagram', 'facebook']);
  assert.equal(postState(s.tables.social_posts[0], s.tables.social_post_results), 'failed');
  fail = false;
  const failed = s.tables.social_post_results.find((r) => r.status === 'failed');
  assert.equal((await retrySocialPost(s.deps, failed.id)).ok, true);
  assert.deepEqual(calls, ['instagram', 'facebook', 'instagram']);
  assert.equal(postState(s.tables.social_posts[0], s.tables.social_post_results), 'posted');
});

test('approval rules', () => {
  const ok = { caption: 'a', channels: ['facebook'], hasImage: false, scheduledAt: new Date(NOW.getTime() + 1e6) };
  assert.deepEqual(approvalErrors(ok, NOW.getTime()), {});
  assert.ok(approvalErrors({ ...ok, channels: ['instagram'] }, NOW.getTime()).image);
  assert.ok(approvalErrors({ ...ok, channels: [] }, NOW.getTime()).channels);
  assert.ok(approvalErrors({ ...ok, scheduledAt: new Date(NaN) }, NOW.getTime()).scheduledAt);
});

test('Meta requests have the documented shape; 4xx is certain, 5xx is not', async () => {
  const seen = [];
  let mode = 'ok';
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d)).on('end', () => {
      seen.push([req.method, req.url, raw ? JSON.parse(raw) : null, req.headers.authorization]);
      res.setHeader('content-type', 'application/json');
      if (mode !== 'ok') { res.statusCode = mode; return res.end(JSON.stringify({ error: { message: 'x', code: 100 } })); }
      if (req.url.includes('/messages')) return res.end('{"messages":[{"id":"wamid.1"}]}');
      if (req.url.includes('status_code')) return res.end('{"status_code":"FINISHED"}');
      if (req.url.includes('/photos')) return res.end('{"id":"ph","post_id":"pg_1"}');
      res.end('{"id":"m1"}');
    });
  });
  await new Promise((r) => server.listen(0, r));
  Object.assign(process.env, { META_GRAPH_BASE: `http://localhost:${server.address().port}`, WA_PHONE_ID: 'ph1', WA_TOKEN: 't1', IG_USER_ID: 'ig', IG_ACCESS_TOKEN: 't2', FB_PAGE_ID: 'fb', FB_PAGE_ACCESS_TOKEN: 't3' });
  try {
    assert.equal(await sendWhatsAppTemplate('628', 'pengingat_tagihan', ['a']), 'wamid.1');
    assert.deepEqual(seen[0].slice(1), ['/ph1/messages', { messaging_product: 'whatsapp', recipient_type: 'individual', to: '628', type: 'template', template: { name: 'pengingat_tagihan', language: { code: 'id' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'a' }] }] } }, 'Bearer t1']);
    assert.equal(await publishToChannel('instagram', 'c', 'https://x/a.jpg', 1), 'm1');
    assert.deepEqual(seen.slice(1).map((s) => s[1]), ['/ig/media', '/m1?fields=status_code', '/ig/media_publish']);
    assert.equal(await publishToChannel('facebook', 'c', 'https://x/a.jpg'), 'pg_1');
    assert.equal(await publishToChannel('facebook', 'c', null), 'm1');
    mode = 400;
    await assert.rejects(sendWhatsAppTemplate('628', 't', []), (e) => e.uncertain === false);
    mode = 503;
    await assert.rejects(sendWhatsAppTemplate('628', 't', []), (e) => e.uncertain === true);
    await assert.rejects(publishToChannel('instagram', 'c', 'https://x/a.jpg', 1), (e) => e.uncertain === false);
  } finally {
    server.close();
  }
});

test('webhook signature', () => {
  const raw = '{"a":"é"}';
  const sig = `sha256=${createHmac('sha256', 's').update(raw).digest('hex')}`;
  assert.equal(verifyMetaSignature(raw, sig, 's'), true);
  assert.equal(verifyMetaSignature(raw + ' ', sig, 's'), false);
  assert.equal(verifyMetaSignature(raw, null, 's'), false);
  assert.equal(verifyMetaSignature(raw, sig, ''), false);
});
