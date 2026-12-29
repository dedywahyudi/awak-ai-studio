import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertChat, convertLead, saveLeadNotes, setLeadStatus, unlinkLead } from '../lib/lead-runner.ts';
import { fakeDb } from './fake-db.mjs';

const lead = { id: 'l1', nama: 'Budi', nama_bisnis: 'Klinik Sehat', kontak: '0812 3456 7890', status: 'new', client_id: null, notes: '' };
function setup({ row = {}, rpc = { result: 'created', client_id: 'c1', name: 'Budi' }, fails } = {}) {
  const calls = [];
  const answer = (args) => (calls.push(args), rpc);
  const tables = { leads: [{ ...lead, ...row }] };
  return { tables, calls, db: fakeDb(tables, {}, { convert_lead: answer, convert_chat: answer }, fails) };
}
const fail = (code) => ({ 'leads.update': { code, message: 'x' }, 'rpc.convert_lead': { code, message: 'x' }, 'rpc.convert_chat': { code, message: 'x' } });

test('a status changes only from the status the owner saw', async () => {
  const s = setup();
  assert.ok((await setLeadStatus(s.db, 'l1', 'new', 'contacted')).ok);
  assert.equal(s.tables.leads[0].status, 'contacted');
  const old = await setLeadStatus(s.db, 'l1', 'new', 'closed');
  assert.ok(!old.ok && /Muat ulang/.test(old.message));
  assert.equal(s.tables.leads[0].status, 'contacted');
  // The database refuses to reopen a converted lead.
  assert.match((await setLeadStatus(setup({ fails: fail('23514') }).db, 'l1', 'new', 'contacted')).message, /Muat ulang/);
  assert.match((await setLeadStatus(setup({ fails: fail('XX000') }).db, 'l1', 'new', 'contacted')).message, /Gagal menyimpan/);
});

test('status buttons work before migration 0009', async () => {
  const s = setup();
  delete s.tables.leads[0].client_id;
  delete s.tables.leads[0].notes;
  assert.ok((await setLeadStatus(s.db, 'l1', 'new', 'closed')).ok);
});

test('converting uses the stored lead, not what the browser sent', async () => {
  const s = setup();
  assert.deepEqual(await convertLead(s.db, 'l1', 'new', { whatsapp: '0899999999' }), { ok: true, message: 'Klien dibuat.', clientId: 'c1' });
  assert.deepEqual(s.calls, [{ p_id: 'l1', p_status: 'new', p_name: 'Budi', p_business: 'Klinik Sehat', p_whatsapp: '6281234567890', p_email: '', p_client: null }]);
});

test('a foreign number stays the number the visitor typed', async () => {
  for (const [kontak, number] of [['+852 9123 4567', '85291234567'], ['+86 138 1234 5678', '8613812345678'], ['+65 9123 4567', '6591234567']]) {
    const s = setup({ row: { kontak } });
    assert.ok((await convertLead(s.db, 'l1', 'new', { whatsapp: '' })).ok);
    assert.equal(s.calls[0].p_whatsapp, number);
  }
});

test('an email lead needs a WhatsApp number first', async () => {
  const s = setup({ row: { kontak: 'budi@example.test' } });
  for (const whatsapp of ['', 'abc']) {
    const r = await convertLead(s.db, 'l1', 'new', { whatsapp });
    assert.ok(!r.ok && r.errors.whatsapp);
  }
  assert.equal(s.calls.length, 0);
  assert.ok((await convertLead(s.db, 'l1', 'new', { whatsapp: '081200000001' })).ok);
  assert.deepEqual([s.calls[0].p_whatsapp, s.calls[0].p_email], ['6281200000001', 'budi@example.test']);
  // The form accepts some addresses the client rules refuse: the client is made without it.
  const odd = setup({ row: { kontak: 'a,b@c.co' } });
  assert.ok((await convertLead(odd.db, 'l1', 'new', { whatsapp: '081200000001' })).ok);
  assert.equal(odd.calls[0].p_email, '');
});

test('each answer of the database', async () => {
  const run = (rpc) => convertLead(setup({ rpc }).db, 'l1', 'new', { whatsapp: '' });
  for (const result of ['linked', 'already']) {
    const r = await run({ result, client_id: 'c1', name: 'Budi' });
    assert.deepEqual([r.ok, r.clientId], [true, 'c1'], result);
  }
  const exists = await run({ result: 'exists', client_id: 'c9', name: 'Ani' });
  assert.deepEqual(exists, { ok: false, message: 'Nomor ini sudah dipakai klien Ani.', existing: { id: 'c9', name: 'Ani' } });
  const stale = await run({ result: 'stale', client_id: null, name: null });
  assert.ok(!stale.ok && !stale.clientId && /Muat ulang/.test(stale.message));
  assert.match((await convertLead(setup().db, 'nope', 'new', { whatsapp: '' })).message, /Muat ulang/);
  const linked = setup({ rpc: { result: 'linked', client_id: 'c9', name: 'Ani' } });
  await convertLead(linked.db, 'l1', 'new', { whatsapp: '', clientId: 'c9' });
  assert.equal(linked.calls[0].p_client, 'c9');
});

test('without migration 0009 the owner is told which one to run', async () => {
  for (const code of ['PGRST202', '42703', 'PGRST204']) {
    const { db } = setup({ fails: fail(code) });
    for (const r of [await convertLead(db, 'l1', 'new', { whatsapp: '' }), await convertChat(db, '6281200000001', 'Sari'), await saveLeadNotes(db, 'l1', 'x')]) {
      assert.ok(!r.ok && /0009_leads\.sql/.test(r.message), code);
    }
  }
  assert.match((await convertLead(setup({ fails: fail('XX000') }).db, 'l1', 'new', { whatsapp: '' })).message, /Gagal menyimpan/);
});

test('a chat becomes a client, or opens the one it has', async () => {
  for (const result of ['created', 'exists']) {
    const s = setup({ rpc: { result, client_id: 'c1', name: 'Sari' } });
    assert.equal((await convertChat(s.db, '6281200000001', ' Sari ')).clientId, 'c1');
    assert.deepEqual(s.calls, [{ p_whatsapp: '6281200000001', p_name: 'Sari' }]);
  }
  const s = setup();
  assert.ok((await convertChat(s.db, '6281200000001', ' ')).errors.name);
  for (const waId of ['abc', '0812', '00000000']) assert.ok(!(await convertChat(s.db, waId, 'Sari')).ok);
  assert.equal(s.calls.length, 0);
});

test('unlinking needs the client the owner saw', async () => {
  const s = setup({ row: { status: 'closed', client_id: 'c1' } });
  assert.match((await unlinkLead(s.db, 'l1', 'c2')).message, /Muat ulang/);
  assert.equal(s.tables.leads[0].client_id, 'c1');
  assert.ok((await unlinkLead(s.db, 'l1', 'c1')).ok);
  assert.deepEqual([s.tables.leads[0].status, s.tables.leads[0].client_id], ['contacted', null]);
});

test('notes are saved, and too long notes are refused', async () => {
  const s = setup();
  assert.ok((await saveLeadNotes(s.db, 'l1', 'a\r\nb')).ok);
  assert.equal(s.tables.leads[0].notes, 'a\nb');
  assert.ok((await saveLeadNotes(s.db, 'l1', 'x'.repeat(2001))).errors.notes);
  assert.ok(!(await saveLeadNotes(s.db, 'nope', 'x')).ok);
});
