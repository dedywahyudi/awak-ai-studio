import test from 'node:test';
import assert from 'node:assert/strict';
import { runTikTokReminders } from '../lib/tiktok-runner.ts';
import { fakeDb } from './fake-db.mjs';

const NOW = new Date('2027-01-10T03:00:00Z');
const item = (over = {}) => ({ id: 'i1', set_id: 's1', planned_at: '2027-01-10T02:50:00.000Z', reminded_at: null, posted_at: null, ...over });
const setup = (items, { ok = true, fails } = {}) => {
  const tables = { tiktok_items: items };
  const mails = [];
  const state = { ok };
  const run = (now = NOW) => runTikTokReminders({ db: fakeDb(tables, {}, {}, fails), now, siteUrl: 'https://x.test', notify: async (...m) => (mails.push(m), state.ok) });
  return { tables, mails, state, run };
};

test('one email per planned time, with a link to the texts', async () => {
  const s = setup([item()]);
  assert.deepEqual(await Promise.all([s.run(), s.run()]), [{ reminded: 1 }, { reminded: 0 }]);
  assert.deepEqual(await s.run(), { reminded: 0 });
  assert.equal(s.mails.length, 1);
  assert.match(s.mails[0][1], /https:\/\/x\.test\/admin\/sosial\/konten\/s1/);
  // a new time clears reminded_at (see content-runner) and gives a new email with a new key
  Object.assign(s.tables.tiktok_items[0], { planned_at: '2027-01-10T02:55:00.000Z', reminded_at: null });
  assert.deepEqual(await s.run(), { reminded: 1 });
  assert.notEqual(s.mails[0][2], s.mails[1][2]);
});

test('posted, unplanned, future and day-old items give no email', async () => {
  const s = setup([item({ posted_at: 'x' }), item({ id: 'i2', planned_at: null }), item({ id: 'i3', planned_at: '2027-01-10T03:30:00.000Z' }), item({ id: 'i4', planned_at: '2027-01-09T02:00:00.000Z' })]);
  assert.deepEqual(await s.run(), { reminded: 0 });
  assert.equal(s.mails.length, 0);
});

test('a failed email is tried again with the same key', async () => {
  const s = setup([item()], { ok: false });
  assert.deepEqual(await s.run(), { reminded: 0 });
  s.state.ok = true;
  assert.deepEqual(await s.run(), { reminded: 1 });
  assert.equal(s.mails[0][2], s.mails[1][2]);
});

test('without migration 0010 nothing happens; other database errors are reported', async () => {
  assert.deepEqual(await setup([], { fails: { 'tiktok_items.select': { code: 'PGRST205', message: 'x' } } }).run(), { reminded: 0 });
  await assert.rejects(setup([], { fails: { 'tiktok_items.select': { code: '57014', message: 'x' } } }).run());
});
