import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertSchema, leadContact, leadState, notesSchema, replyLink, splitAddress } from '../lib/leads.ts';

test('the state shown for each lead', () => {
  assert.equal(leadState({ status: 'new' }), 'baru');
  assert.equal(leadState({ status: 'contacted', client_id: null }), 'dihubungi');
  assert.equal(leadState({ status: 'closed', client_id: 'c1' }), 'klien');
  assert.equal(leadState({ status: 'closed', client_id: null }), 'batal');
  assert.equal(leadState({ status: 'closed' }), 'batal');
});

test('the contact field is a WhatsApp number or an email', () => {
  for (const k of ['0812 3456 7890', '+62 812-3456-7890']) assert.deepEqual(leadContact(k), { kind: 'whatsapp', number: '6281234567890' });
  assert.deepEqual(leadContact(' a@b.co '), { kind: 'email', email: 'a@b.co' });
  assert.deepEqual(leadContact('08123456789@b.co'), { kind: 'email', email: '08123456789@b.co' });
  assert.deepEqual(leadContact('+852 9123 4567'), { kind: 'whatsapp', number: '85291234567' });
  assert.deepEqual(leadContact('0062 812 3456 7890'), { kind: 'whatsapp', number: '6281234567890' });
  // The form accepts these, but nobody has such a number.
  for (const k of ['0000 0000 00', '00000000', '+62 0000 0000']) assert.deepEqual(leadContact(k), { kind: 'other' }, k);
});

test('the address is shown apart from the message', () => {
  assert.deepEqual(splitAddress('[Alamat: Jl. A [blok 2], Medan] Butuh bot'), { address: 'Jl. A [blok 2], Medan', text: 'Butuh bot' });
  assert.deepEqual(splitAddress('[Alamat: Medan] Butuh [penting] bot'), { address: 'Medan', text: 'Butuh [penting] bot' });
  for (const whole of ['Butuh bot', '[Alamat: Medan', 'x [Alamat: Medan] y']) assert.deepEqual(splitAddress(whole), { address: '', text: whole });
});

test('reply links carry exactly the text', () => {
  const text = 'a & b #1?\n%0A "x" <b>';
  const wa = new URL(replyLink({ kind: 'whatsapp', number: '6281234567890' }, text));
  assert.deepEqual([wa.protocol, wa.host, wa.pathname, wa.hash], ['https:', 'wa.me', '/6281234567890', '']);
  assert.deepEqual([...wa.searchParams], [['text', text]]);
  assert.equal(replyLink({ kind: 'whatsapp', number: '6281234567890' }, '  '), 'https://wa.me/6281234567890');
  const mail = new URL(replyLink({ kind: 'email', email: 'a&cc=x?bcc=y@b.co' }, text));
  assert.equal(mail.protocol, 'mailto:');
  assert.equal(decodeURIComponent(mail.pathname), 'a&cc=x?bcc=y@b.co');
  const params = Object.fromEntries(mail.search.slice(1).split('&').map((p) => p.split('=').map(decodeURIComponent)));
  assert.deepEqual(Object.keys(params), ['subject', 'body']);
  assert.equal(params.body, text.replace('\n', '\r\n'));
  assert.equal(replyLink({ kind: 'other' }, text), null);
});

test('client details from a lead follow the client rules', () => {
  const ok = { name: ' Budi \n S ', business: 'Klinik\nSehat', whatsapp: '0812 3456 7890', email: '' };
  assert.deepEqual(convertSchema.parse(ok), { name: 'Budi S', business: 'Klinik Sehat', whatsapp: '6281234567890', email: '' });
  for (const bad of [{ name: 'B' }, { whatsapp: 'abc' }, { email: 'a,b@c.co' }]) assert.ok(!convertSchema.safeParse({ ...ok, ...bad }).success);
});

test('notes', () => {
  assert.ok(notesSchema.safeParse('x'.repeat(2000)).success);
  assert.ok(!notesSchema.safeParse('x'.repeat(2001)).success);
  assert.equal(notesSchema.parse('a\r\nb'), 'a\nb');
});
