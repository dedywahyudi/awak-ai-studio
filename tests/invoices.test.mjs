import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPpn } from '../lib/tax.ts';
import { billPrice, buildContent, defaultLines, draftSchema, invoiceParams, invoiceProblems, invoiceTemplate, needsInvoice, terbilang } from '../lib/invoices.ts';

const bill = { id: 'b1', client_id: 'c1', description: 'Langganan Januari', kind: 'langganan', price: 2_000_000, ppn: true, amount: 2_220_000, due_date: '2027-01-10', recurrence: 'monthly', anchor_day: 10, status: 'open', paid_at: null, follow_up_alerted_at: null };
const old = { ...bill, price: null, ppn: false, amount: 500_000 };
const client = { id: 'c1', name: 'Budi', business_name: 'PT Contoh', whatsapp: '6281234567890', wa_opt_in_at: 'x', reminders_paused: false, notes: '', email: '', npwp: '0123456789012345' };
const settings = { bank_name: 'BCA', account_number: '123', account_holder: 'Awak', sender_name: 'Awak AI Labs', sender_address: 'Medan', sender_contact: 'halo@example.test', npwp: '1234567890123456' };
const content = (o = {}) => buildContent(o.bill ?? bill, o.client ?? client, 'settings' in o ? o.settings : settings, o.lines ?? defaultLines(o.bill ?? bill), o.note ?? '');

test('PPN: 12% of 11/12, each amount rounded half up', () => {
  assert.deepEqual(addPpn(2_000_000), { dpp: 1_833_333, ppn: 220_000, total: 2_220_000 });
  assert.deepEqual(addPpn(1_801_802), { dpp: 1_651_652, ppn: 198_198, total: 2_000_000 });
  assert.deepEqual(addPpn(6), { dpp: 6, ppn: 1, total: 7 });
  assert.equal(addPpn(100_000_000_000).total, 111_000_000_000);
});

test('terbilang', () => {
  const cases = {
    0: 'nol', 7: 'tujuh', 10: 'sepuluh', 11: 'sebelas', 19: 'sembilan belas', 20: 'dua puluh', 100: 'seratus', 115: 'seratus lima belas',
    999: 'sembilan ratus sembilan puluh sembilan', 1_000: 'seribu', 1_001: 'seribu satu', 11_111: 'sebelas ribu seratus sebelas', 21_000: 'dua puluh satu ribu',
    101_000: 'seratus satu ribu', 1_000_000: 'satu juta', 2_220_000: 'dua juta dua ratus dua puluh ribu', 1_001_000_100: 'satu miliar satu juta seratus',
    111_000_000_000: 'seratus sebelas miliar',
  };
  for (const [n, words] of Object.entries(cases)) assert.equal(terbilang(Number(n)), `${words} rupiah`);
});

test('content comes from the bill, with and without PPN', () => {
  const c = content();
  assert.deepEqual([c.subtotal, c.tax.dpp, c.tax.ppn, c.total], [2_000_000, 1_833_333, 220_000, 2_220_000]);
  assert.equal(c.lines[0].description, 'Langganan Januari');
  assert.equal(billPrice(old), 500_000);
  const o = content({ bill: old });
  assert.equal(o.tax, null);
  assert.equal(o.total, 500_000);
  assert.deepEqual(invoiceProblems(o, old), []);
  assert.deepEqual(invoiceProblems(c, bill), []);
});

test('approval is blocked until everything on the invoice is there', () => {
  const problems = (o) => invoiceProblems(content(o), o.bill ?? bill).join(' ');
  for (const [key, word] of [['sender_name', 'Nama pengirim'], ['sender_address', 'Alamat'], ['sender_contact', 'Kontak'], ['npwp', 'NPWP'], ['bank_name', 'Rekening']]) {
    assert.match(problems({ settings: { ...settings, [key]: '' } }), new RegExp(word), key);
  }
  assert.equal(problems({ bill: old, settings: { ...settings, npwp: '' } }), '', 'NPWP only with PPN');
  assert.equal(invoiceProblems(content({ settings: null }), bill).length, 5);
  const wrong = problems({ lines: [{ description: 'Kurang', qty: 1, price: 1_500_000 }] });
  assert.match(wrong, /Rp 1\.500\.000.*Rp 2\.000\.000/);
  assert.match(problems({ bill: { ...bill, amount: 2_240_000 } }), /simpan ulang tagihan/i);
});

test('text the PDF cannot print is named', () => {
  const problems = (o) => invoiceProblems(content(o), bill).join(' ');
  assert.equal(problems({ client: { ...client, name: 'Café “Budi” – 1' }, note: 'baris 1\nbaris 2' }), '');
  assert.match(problems({ client: { ...client, name: 'Łukasz' } }), /Łukasz/);
  assert.match(problems({ client: { ...client, business_name: '東京' } }), /東京/);
  assert.match(problems({ note: 'Terima kasih 😊' }), /😊/);
  assert.match(problems({ lines: [{ description: 'Tab\there', qty: 1, price: 2_000_000 }] }), /tidak bisa dicetak/);
});

test('every text on the invoice is checked for printing', () => {
  const clean = content({ note: 'ok' });
  const spots = [['sender', 'name'], ['sender', 'address'], ['sender', 'contact'], ['client', 'name'], ['client', 'businessName'], ['bank', 'name'], ['bank', 'number'], ['bank', 'holder']];
  for (const [part, key] of spots) assert.match(invoiceProblems({ ...clean, [part]: { ...clean[part], [key]: 'Ł' } }, bill).join(), /tidak bisa dicetak/, `${part}.${key}`);
});

test('line breaks from a browser form are ordinary line breaks', () => {
  const c = content({ settings: { ...settings, sender_address: 'Jl. Contoh 1\r\nMedan' }, note: 'a\r\nb' });
  assert.equal(c.sender.address, 'Jl. Contoh 1\nMedan');
  assert.equal(c.note, 'a\nb');
  assert.deepEqual(invoiceProblems(c, bill), []);
});

test('draft input', () => {
  const line = { description: 'Jasa', qty: 1, price: 1000 };
  const ok = (v) => draftSchema.safeParse({ lines: [line], note: '', ...v }).success;
  assert.ok(ok({}));
  assert.ok(ok({ lines: Array(50).fill(line) }));
  assert.ok(!ok({ lines: [] }));
  assert.ok(!ok({ lines: Array(51).fill(line) }));
  for (const bad of [{ qty: 0 }, { qty: 1.5 }, { qty: 10_000 }, { price: -1 }, { price: 1.5 }, { price: null }, { description: '  ' }, { description: 'x'.repeat(121) }]) {
    assert.ok(!ok({ lines: [{ ...line, ...bad }] }), JSON.stringify(bad));
  }
  assert.ok(!ok({ note: 'x'.repeat(501) }));
  assert.ok(ok({ note: Array(15).fill('a').join('\n') }));
  assert.ok(!ok({ note: Array(16).fill('a').join('\n') }));
  assert.ok(!ok({ lines: 'x' }));
});

test('bills that still need an invoice', () => {
  const today = '2027-01-01';
  const due = (due_date, invoices = [], o = {}) => needsInvoice({ ...bill, ...o, due_date }, invoices, today);
  assert.ok(due('2027-01-15'));
  assert.ok(!due('2027-01-16'));
  assert.ok(due('2026-12-01'));
  assert.ok(due('2027-01-15', [{ bill_id: 'b1', status: 'draft' }, { bill_id: 'b1', status: 'cancelled' }]));
  assert.ok(due('2027-01-15', [{ bill_id: 'other', status: 'approved' }]));
  assert.ok(!due('2027-01-15', [{ bill_id: 'b1', status: 'approved' }]));
  assert.ok(!due('2027-01-15', [], { status: 'paid' }));
});

test('WhatsApp template and its values', () => {
  const c = { ...content({ client: { ...client, name: 'Budi\n Santoso' } }), number: 'INV-2027-0001' };
  assert.deepEqual(invoiceParams(c, 'Langganan  Januari'), ['Budi Santoso', 'INV-2027-0001', 'Langganan Januari', 'Rp 2.220.000 (termasuk PPN)', '10 Januari 2027']);
  assert.equal(invoiceParams({ ...content({ bill: old }), number: 'x' }, 'a')[3], 'Rp 500.000');
  assert.equal(
    invoiceTemplate('Merek'),
    'Halo {{1}}, berikut invoice {{2}} dari Merek untuk {{3}} sebesar {{4}}, jatuh tempo {{5}}. Dokumennya terlampir. Balas pesan ini bila ada pertanyaan. Terima kasih.',
  );
});
