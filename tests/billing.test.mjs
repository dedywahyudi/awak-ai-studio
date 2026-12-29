import test from 'node:test';
import assert from 'node:assert/strict';
import { billRow, billSchema, buildReminder, clientExtras, clientSchema, dueStage, nextAmount, nextDueDate, normalizeWa, senderSchema, todayWib, withinSendingHours } from '../lib/billing.ts';
import { retryReminder, runReminders } from '../lib/billing-runner.ts';
import { MetaError } from '../lib/meta.ts';
import { fakeDb } from './fake-db.mjs';

test('today follows Jakarta, not UTC', () => {
  assert.equal(todayWib(new Date('2026-12-31T17:30:00Z')), '2027-01-01');
  assert.equal(todayWib(new Date('2026-12-31T16:59:00Z')), '2026-12-31');
});

test('sending hours are 09:00-16:59 WIB', () => {
  assert.equal(withinSendingHours(new Date('2026-12-24T01:59:00Z')), false);
  assert.equal(withinSendingHours(new Date('2026-12-24T02:00:00Z')), true);
  assert.equal(withinSendingHours(new Date('2026-12-24T09:59:00Z')), true);
  assert.equal(withinSendingHours(new Date('2026-12-24T10:00:00Z')), false);
});

test('stage for each day around the due date', () => {
  const due = '2027-01-10';
  const expected = { '2027-01-02': null, '2027-01-03': -7, '2027-01-04': -7, '2027-01-05': null, '2027-01-09': -1, '2027-01-10': 0,
    '2027-01-11': 0, '2027-01-12': null, '2027-01-13': 3, '2027-01-17': 7, '2027-01-18': 7, '2027-01-19': null };
  for (const [day, stage] of Object.entries(expected)) assert.equal(dueStage(day, due), stage, day);
});

test('next due date survives short months and leap years', () => {
  assert.equal(nextDueDate('2027-01-31', 'monthly', 31), '2027-02-28');
  assert.equal(nextDueDate('2027-02-28', 'monthly', 31), '2027-03-31');
  assert.equal(nextDueDate('2026-12-15', 'monthly', 15), '2027-01-15');
  assert.equal(nextDueDate('2028-02-29', 'yearly', 29), '2029-02-28');
  assert.equal(nextDueDate('2026-12-15', 'none', 15), null);
});

test('WhatsApp numbers', () => {
  for (const n of ['081234567890', '+62 812-3456-7890', '6281234567890', '81234567890', '+62 0812 3456 7890']) assert.equal(normalizeWa(n), '6281234567890', n);
  assert.equal(normalizeWa('+65 8123 4567'), '6581234567');
  assert.equal(normalizeWa('halo'), null);
});

test('bill form accepts Indonesian amounts and rejects impossible dates', () => {
  const base = { description: 'Hosting', kind: 'hosting', recurrence: 'yearly', dueDate: '2027-02-28', ppn: false };
  assert.equal(billSchema.parse({ ...base, price: 'Rp 1.500.000' }).price, 1_500_000);
  assert.equal(billSchema.safeParse({ ...base, price: '' }).success, false);
  assert.equal(billSchema.safeParse({ ...base, price: '5000', dueDate: '2027-02-30' }).success, false);
});

const NOW = new Date('2027-01-10T03:00:00Z');
const setup = (over = {}) => {
  const tables = {
    clients: [{ id: 'c1', name: 'Budi\nSantoso', whatsapp: '6281234567890', wa_opt_in_at: '2026-01-01', reminders_paused: false, ...over.client }],
    bills: [{ id: 'b1', client_id: 'c1', description: 'Langganan', amount: 500000, due_date: '2027-01-10', status: 'open', follow_up_alerted_at: null, ...over.bill }],
    billing_settings: [{ id: 1, bank_name: 'BCA', account_number: '123', account_holder: 'Awak', ...over.settings }],
    bill_reminders: over.reminders ?? [],
  };
  const sent = [];
  const mails = [];
  const deps = {
    db: fakeDb(tables, { bill_reminders: ['bill_id', 'due_date', 'stage'] }),
    brand: 'Awak', now: NOW,
    send: over.send ?? (async (...a) => (sent.push(a), `wamid.${sent.length}`)),
    notify: over.notify ?? (async (...a) => (mails.push(a), true)),
  };
  return { tables, sent, mails, deps };
};

test('two runs at once send one message', async () => {
  const s = setup();
  await Promise.all([runReminders(s.deps), runReminders(s.deps)]);
  await runReminders(s.deps);
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0][1], 'pengingat_tagihan');
  assert.deepEqual(s.sent[0][2], ['Budi Santoso', 'Langganan', 'Rp 500.000', '10 Januari 2027', 'BCA 123 a.n. Awak']);
  assert.equal(s.tables.bill_reminders[0].status, 'sent');
});

test('never messages without consent, when paused, when paid, without bank details, or at night', async () => {
  for (const over of [{ client: { wa_opt_in_at: null } }, { client: { reminders_paused: true } }, { bill: { status: 'paid' } }, { settings: { account_number: '' } }]) {
    const s = setup(over);
    await runReminders(s.deps);
    assert.equal(s.sent.length, 0, JSON.stringify(over));
  }
  const s = setup();
  await runReminders({ ...s.deps, now: new Date('2027-01-10T14:00:00Z') });
  assert.equal(s.sent.length, 0);
});

test('failure is recorded, emailed and only retried by hand', async () => {
  let fail = true;
  let calls = 0;
  const s = setup({ send: async () => { calls += 1; if (fail) throw new MetaError('Timeout', true); return 'wamid.ok'; } });
  await runReminders(s.deps);
  await runReminders(s.deps);
  assert.equal(calls, 1);
  assert.match(s.tables.bill_reminders[0].error, /tidak pasti/);
  assert.equal(s.mails.length, 1);
  fail = false;
  const id = s.tables.bill_reminders[0].id;
  assert.equal((await retryReminder(s.deps, id)).ok, true);
  assert.equal((await retryReminder(s.deps, id)).ok, false);
  assert.equal(calls, 2);
});

test('a run that died mid-send is flagged, not resent', async () => {
  const s = setup({ reminders: [{ id: 'r1', bill_id: 'b1', due_date: '2027-01-10', stage: 0, status: 'sending', updated_at: '2027-01-10T02:00:00Z' }] });
  await runReminders(s.deps);
  assert.equal(s.sent.length, 0);
  assert.equal(s.tables.bill_reminders[0].status, 'failed');
});

test('owner is told once when all reminders are used up, and again only if the email failed', async () => {
  const s = setup({ bill: { due_date: '2027-01-01' } });
  assert.equal((await runReminders(s.deps)).followUps, 1);
  await runReminders(s.deps);
  assert.equal(s.mails.length, 1);
  assert.equal(s.sent.length, 0);
  const t = setup({ bill: { due_date: '2027-01-01' }, notify: async () => false });
  await runReminders(t.deps);
  assert.equal(t.tables.bills[0].follow_up_alerted_at, null);
});

test('overdue bills use the overdue template', () => {
  const r = buildReminder({ description: 'Domain', amount: 1000, due_date: '2027-01-07' }, { name: 'Ani' }, { bank_name: 'BCA', account_number: '1', account_holder: 'A' }, '2027-01-10', 'Awak');
  assert.equal(r.template, 'tagihan_lewat_tempo');
  assert.doesNotMatch(r.text, /\{\{/);
});

const billInput = (o) => billSchema.parse({ description: 'Hosting', kind: 'hosting', price: '2.000.000', ppn: false, dueDate: '2027-01-10', recurrence: 'monthly', ...o });

test('a bill stores what the client pays, and its price only when PPN needs it', () => {
  const { price, ppn, amount } = billRow(billInput({ ppn: true }), null);
  assert.deepEqual({ price, ppn, amount }, { price: 2_000_000, ppn: true, amount: 2_220_000 });
  // Without PPN nothing from migration 0008 is written, so it also saves before that migration.
  for (const existing of [null, { amount: 1 }, { amount: 1, price: null, ppn: false }]) {
    assert.deepEqual(billRow(billInput(), existing), { description: 'Hosting', kind: 'hosting', amount: 2_000_000, due_date: '2027-01-10', recurrence: 'monthly' });
  }
  const off = billRow(billInput(), { amount: 2_220_000, price: 2_000_000, ppn: true });
  assert.deepEqual([off.price, off.ppn, off.amount], [2_000_000, false, 2_000_000]);
});

test('the next repeating bill uses the PPN rate of that day', () => {
  assert.equal(nextAmount({ amount: 500_000 }), null);
  assert.equal(nextAmount({ amount: 500_000, price: 500_000, ppn: false }), null);
  assert.equal(nextAmount({ amount: 2_240_000, price: 2_000_000, ppn: true }), 2_220_000);
});

const clientInput = (o) => clientSchema.safeParse({ name: 'Budi', businessName: '', whatsapp: '081234567890', optIn: true, paused: false, notes: '', email: '', npwp: '', ...o });

test('client email and NPWP are optional but checked', () => {
  assert.ok(clientInput({}).success);
  assert.equal(clientInput({ npwp: '01.234.567.8-901.234' }).data.npwp, '012345678901234');
  assert.equal(clientInput({ npwp: '0123 4567 8901 2345' }).data.npwp, '0123456789012345');
  assert.ok(!clientInput({ npwp: '01234567890123' }).success);
  assert.ok(!clientInput({ npwp: 'abc' }).success);
  assert.equal(clientInput({ email: ' budi@contoh.co.id ' }).data.email, 'budi@contoh.co.id');
  assert.ok(!clientInput({ email: 'a@b' }).success);
  assert.deepEqual(clientExtras(clientInput({}).data, null), {});
  assert.deepEqual(clientExtras(clientInput({}).data, { name: 'x' }), {});
  assert.deepEqual(clientExtras(clientInput({}).data, { name: 'x', email: 'old@a.co', npwp: '' }), { email: '', npwp: '' });
  assert.deepEqual(clientExtras(clientInput({ email: 'a@b.co' }).data, null), { email: 'a@b.co', npwp: '' });
});

test('sender details', () => {
  const ok = { name: 'Awak', address: 'Medan', contact: 'halo@a.co', npwp: '' };
  assert.ok(senderSchema.safeParse(ok).success);
  for (const key of ['name', 'address', 'contact']) assert.ok(!senderSchema.safeParse({ ...ok, [key]: ' ' }).success, key);
  assert.ok(!senderSchema.safeParse({ ...ok, npwp: '123' }).success);
  assert.equal(senderSchema.parse({ ...ok, address: 'Jl. Contoh 1\r\nMedan' }).address, 'Jl. Contoh 1\nMedan');
  assert.ok(!senderSchema.safeParse({ ...ok, address: Array(7).fill('a').join('\n') }).success);
});
