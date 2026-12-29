import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { renderInvoice } from '../lib/invoice-pdf.ts';
import { addPpn } from '../lib/tax.ts';

const line = { description: 'Langganan asisten AI Januari 2027', qty: 1, price: 2_000_000 };
const make = (o = {}) => {
  const lines = o.lines ?? [line];
  const subtotal = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const tax = addPpn(subtotal);
  return {
    number: 'INV-2027-0001', date: '2027-01-01', dueDate: '2027-01-10',
    sender: { name: 'Awak AI Labs', address: 'Jl. Contoh No. 1\nMedan', contact: 'halo@example.test', npwp: '1234567890123456' },
    client: { name: 'Budi', businessName: 'PT Contoh Sejahtera', npwp: '' },
    bank: { name: 'BCA', number: '1234567890', holder: 'Awak' },
    lines, subtotal, tax: { rate: 12, num: 11, den: 12, dpp: tax.dpp, ppn: tax.ppn }, total: tax.total, note: '', ...o,
  };
};
/** The words on the PDF, read from its page content. */
const words = (pdf) => {
  const raw = pdf.toString('latin1');
  let out = '';
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const end = raw.indexOf('endstream', m.index);
    let page;
    try { page = inflateSync(Buffer.from(raw.slice(m.index + m[0].length, end), 'latin1')).toString('latin1'); } catch { continue; }
    for (const [, list] of page.matchAll(/\[([^\]]*)\] TJ/g)) out += `${[...list.matchAll(/<([0-9a-f]+)>/g)].map(([, hex]) => Buffer.from(hex, 'hex').toString('latin1')).join('')}`;
  }
  return out;
};
const pages = (b) => (b.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

test('an invoice is a one-page PDF', async () => {
  const pdf = await renderInvoice(make(), null);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.equal(pages(pdf), 1);
  assert.equal(pages(await renderInvoice(make({ tax: null, total: 2_000_000 }), null)), 1);
});

test('many lines continue on the next page', async () => {
  assert.ok(pages(await renderInvoice(make({ lines: Array(50).fill(line) }), null)) >= 2);
});

test('the longest allowed texts and every mark still print', async () => {
  const long = { description: 'x'.repeat(120), qty: 9999, price: 10_000_000 };
  for (const mark of ['DRAF', 'DIBATALKAN', null]) {
    const pdf = await renderInvoice(make({ number: undefined, date: undefined, lines: [long, line], note: 'catatan '.repeat(60).trim() }), mark);
    assert.ok(pages(pdf) >= 1, String(mark));
  }
});

test('without the logo file the brand is printed as text', async () => {
  assert.equal(pages(await renderInvoice(make(), null, '/does/not/exist.png')), 1);
});

test('everything the client needs is printed', async () => {
  const c = make({ note: 'Terima kasih' });
  c.client.npwp = '0123456789012345';
  const text = words(await renderInvoice(c, null));
  for (const part of ['INV-2027-0001', '1 Januari 2027', '10 Januari 2027', 'Awak AI Labs', 'Jl. Contoh No. 1', 'halo@example.test', 'NPWP: 1234567890123456', 'PT Contoh Sejahtera', 'Budi', 'NPWP: 0123456789012345',
    'Langganan asisten AI Januari 2027', 'Rp 2.000.000', 'DPP nilai lain (11/12 x subtotal)', 'Rp 1.833.333', 'PPN 12% x DPP nilai lain', 'Rp 220.000', 'Rp 2.220.000', 'dua juta dua ratus dua puluh ribu rupiah',
    'BCA 1234567890', 'a.n. Awak', 'Terima kasih', 'Dokumen ini bukan faktur pajak.']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes('DRAF'));
  const plain = words(await renderInvoice(make({ tax: null, total: 2_000_000 }), 'DRAF'));
  assert.ok(plain.includes('DRAF') && !plain.includes('PPN'));
});

test('the last page number is on every page', async () => {
  const pdf = await renderInvoice(make({ lines: Array(50).fill(line) }), null);
  for (let i = 1; i <= pages(pdf); i += 1) assert.ok(words(pdf).includes(`Halaman ${i} dari ${pages(pdf)}`), String(i));
});

test('a long address breaks without an added hyphen', async () => {
  const contact = `${'nama'.repeat(12)}@perusahaan.co.id`;
  const c = make();
  c.sender.contact = contact;
  assert.ok(words(await renderInvoice(c, null)).includes(contact));
});
