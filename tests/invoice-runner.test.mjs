import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { applyInvoiceStatus, approveInvoice, invoicePdf, sendInvoice } from '../lib/invoice-runner.ts';
import { buildContent, defaultLines, fingerprint } from '../lib/invoices.ts';
import { MetaError, sendWhatsAppDocument } from '../lib/meta.ts';
import { sendClientEmail } from '../lib/email.ts';
import { fakeDb } from './fake-db.mjs';

const NOW = new Date('2027-01-01T03:00:00Z');
const bytes = (s) => new TextEncoder().encode(s);
const str = (b) => new TextDecoder().decode(b);

function setup({ invoice = {}, bill = {}, client = {}, settings = {}, sends = [], ...over } = {}) {
  const b = { id: 'b1', client_id: 'c1', description: 'Langganan', price: 2_000_000, ppn: true, amount: 2_220_000, due_date: '2027-01-10', status: 'open', ...bill };
  const c = { id: 'c1', name: 'Budi', business_name: '', whatsapp: '6281', wa_opt_in_at: 'x', email: 'budi@example.test', npwp: '', ...client };
  const st = { id: 1, bank_name: 'BCA', account_number: '1', account_holder: 'A', sender_name: 'Awak', sender_address: 'Medan', sender_contact: 'x@y.z', npwp: '1234567890123456', ...settings };
  const frozen = { ...buildContent(b, c, st, defaultLines(b), ''), number: 'INV-2027-0001', date: '2027-01-01' };
  const i = { id: 'i1', bill_id: 'b1', status: 'approved', version: 1, lines: defaultLines(b), note: '', number: 'INV-2027-0001', content: frozen, pdf_path: null, ...invoice };
  const tables = { invoices: [i], bills: [b], clients: [c], billing_settings: [st], invoice_sends: sends };
  const log = { wa: [], email: [], notes: [], rpc: [], files: new Map(), rendered: 0 };
  const deps = {
    db: fakeDb(tables, { invoice_sends: [['client_key', 'channel'], ['invoice_id', 'channel', { status: 'sending' }], ['wa_message_id']] }, {
      approve_invoice: (args) => {
        log.rpc.push(args);
        if (args.p_version !== i.version || i.status !== 'draft') return null;
        Object.assign(i, { status: 'approved', number: 'INV-2027-0001', content: args.p_content });
        return i.number;
      },
    }),
    brand: 'Awak AI Labs',
    render: async (content, mark) => { log.rendered += 1; return bytes(`${mark}|${content.sender.name}`); },
    store: { get: async (p) => log.files.get(p) ?? null, put: async (p, v) => (log.files.has(p) ? false : (log.files.set(p, v), true)) },
    sendWhatsApp: async (...a) => { log.wa.push(a); return `wamid.${log.wa.length}`; },
    sendEmail: async (m) => { log.email.push(m); },
    whatsappReady: true,
    emailReady: true,
    notify: async (...a) => { log.notes.push(a); return true; },
    now: () => NOW,
    ...over,
  };
  return { deps, tables, log, i };
}
const seenIn = ({ tables: t, i }) => fingerprint(buildContent(t.bills[0], t.clients[0], t.billing_settings[0], i.lines, i.note));
const draft = { status: 'draft', number: null, content: null };

test('approval passes the version the owner saw and the full content', async () => {
  const s = setup({ invoice: draft });
  const { deps, log } = s;
  const seen = seenIn(s);
  assert.deepEqual(await approveInvoice(deps, 'i1', 1, seen), { ok: true, message: 'INV-2027-0001 disetujui.' });
  assert.equal(log.rpc[0].p_content.total, 2_220_000);
  assert.deepEqual(await approveInvoice(deps, 'i1', 1, seen), { ok: false, message: 'Invoice ini sudah disetujui.' });
  assert.equal(log.rpc.length, 1);
});

test('approval is refused when something is missing or changed', async () => {
  let s = setup({ invoice: draft, settings: { npwp: '' } });
  let r = await approveInvoice(s.deps, 'i1', 1, seenIn(s));
  assert.ok(!r.ok && /NPWP/.test(r.message));
  assert.equal(s.log.rpc.length, 0);
  s = setup({ invoice: { ...draft, version: 2 } });
  r = await approveInvoice(s.deps, 'i1', 1, seenIn(s));
  assert.deepEqual(r, { ok: false, message: 'Draf atau tagihan berubah. Muat ulang dan periksa lagi.' });
  s = setup({ invoice: draft, bill: { status: 'paid' } });
  assert.ok(!(await approveInvoice(s.deps, 'i1', 1, seenIn(s))).ok);
  assert.ok(!(await approveInvoice(s.deps, 'nope', 1, '')).ok);
});

test('approval is refused when the bill, client or settings changed after the page was opened', async () => {
  for (const [table, change] of [['bills', { price: 1_000_000, amount: 1_110_000 }], ['bills', { due_date: '2027-02-01' }], ['clients', { name: 'Ani' }], ['billing_settings', { account_number: '999' }]]) {
    const s = setup({ invoice: draft });
    const seen = seenIn(s);
    Object.assign(s.tables[table][0], change);
    if (change.price) s.i.lines[0].price = change.price;
    const r = await approveInvoice(s.deps, 'i1', 1, seen);
    assert.ok(!r.ok && /Muat ulang/.test(r.message), JSON.stringify(change));
    assert.equal(s.log.rpc.length, 0);
  }
  // Postgres returns the keys of a line in another order: that is not a change.
  const s = setup({ invoice: draft });
  const seen = seenIn(s);
  s.i.lines = s.i.lines.map(({ description, qty, price }) => ({ qty, price, description }));
  assert.ok((await approveInvoice(s.deps, 'i1', 1, seen)).ok);
});

test('an invoice only goes to the number or address the owner saw', async () => {
  const s = setup();
  for (const [channel, to] of [['whatsapp', '6299'], ['email', 'old@example.test']]) {
    const r = await sendInvoice(s.deps, 'i1', channel, to, 'k1');
    assert.ok(!r.ok && /berubah/.test(r.message));
  }
  assert.equal(s.tables.invoice_sends.length + s.log.wa.length + s.log.email.length, 0);
});

test('the PDF is stored once and does not follow later settings', async () => {
  const { deps, tables, log, i } = setup();
  const first = str(await invoicePdf(deps, i));
  assert.equal(first, 'null|Awak');
  assert.equal(tables.invoices[0].pdf_path, 'i1.pdf');
  tables.billing_settings[0].sender_name = 'Baru';
  assert.equal(str(await invoicePdf(deps, tables.invoices[0])), first);
  assert.equal(log.rendered, 1);
});

test('without storage the PDF is made from the frozen content', async () => {
  const s = setup({ store: { get: async () => null, put: async () => false } });
  assert.equal(str(await invoicePdf(s.deps, s.i)), 'null|Awak');
  assert.equal(s.tables.invoices[0].pdf_path, null);
  // The path is known but the file is gone.
  assert.equal(str(await invoicePdf(s.deps, { ...s.i, pdf_path: 'i1.pdf' })), 'null|Awak');
});

test('a cancelled invoice is marked and the stored file is kept', async () => {
  const s = setup({ invoice: { status: 'cancelled', pdf_path: 'i1.pdf' } });
  s.log.files.set('i1.pdf', bytes('asli'));
  assert.equal(str(await invoicePdf(s.deps, s.i)), 'DIBATALKAN|Awak');
  assert.equal(str(s.log.files.get('i1.pdf')), 'asli');
});

test('WhatsApp gets the template with the PDF', async () => {
  const { deps, tables, log } = setup();
  assert.deepEqual(await sendInvoice(deps, 'i1', 'whatsapp', '6281', 'k1'), { ok: true, message: 'WhatsApp terkirim.' });
  const [to, template, params, file] = log.wa[0];
  assert.deepEqual([to, template, file.filename], ['6281', 'invoice_baru', 'INV-2027-0001.pdf']);
  assert.deepEqual(params, ['Budi', 'INV-2027-0001', 'Langganan', 'Rp 2.220.000 (termasuk PPN)', '10 Januari 2027']);
  assert.deepEqual([tables.invoice_sends[0].status, tables.invoice_sends[0].wa_message_id, tables.invoice_sends[0].recipient], ['sent', 'wamid.1', '6281']);
});

test('email carries the same wording, the contact and a key against duplicates', async () => {
  const { deps, tables, log } = setup();
  assert.equal((await sendInvoice(deps, 'i1', 'email', 'budi@example.test', 'k1')).message, 'Email terkirim.');
  const m = log.email[0];
  assert.deepEqual([m.to, m.subject, m.file.filename, m.key], ['budi@example.test', 'Invoice INV-2027-0001 dari Awak AI Labs', 'INV-2027-0001.pdf', tables.invoice_sends[0].id]);
  assert.match(m.text, /^Halo Budi, berikut invoice INV-2027-0001.*x@y\.z/s);
});

test('one press sends once', async () => {
  const { deps, log, tables } = setup();
  const results = await Promise.all([1, 2, 3].map(() => sendInvoice(deps, 'i1', 'whatsapp', '6281', 'k1')));
  assert.equal(log.wa.length, 1);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await sendInvoice(deps, 'i1', 'whatsapp', '6281', 'k1')).ok, false);
  assert.equal(log.wa.length, 1);
  // A new press is a new message.
  assert.ok((await sendInvoice(deps, 'i1', 'whatsapp', '6281', 'k2')).ok);
  assert.equal(tables.invoice_sends.length, 2);
});

test('nothing is sent while another send is still running; a dead one becomes uncertain', async () => {
  const row = { id: 's0', invoice_id: 'i1', channel: 'whatsapp', status: 'sending', client_key: 'k0' };
  let s = setup({ sends: [{ ...row, updated_at: new Date(NOW - 60_000).toISOString() }] });
  assert.deepEqual(await sendInvoice(s.deps, 'i1', 'whatsapp', '6281', 'k1'), { ok: false, message: 'Pengiriman ini sudah diproses. Muat ulang untuk melihat statusnya.' });
  assert.equal(s.log.wa.length, 0);
  s = setup({ sends: [{ ...row, updated_at: new Date(NOW - 11 * 60_000).toISOString() }] });
  assert.ok((await sendInvoice(s.deps, 'i1', 'whatsapp', '6281', 'k1')).ok);
  assert.equal(s.tables.invoice_sends[0].status, 'uncertain');
});

test('sending is refused with a reason, and without a trace', async () => {
  const cases = [
    [{ invoice: draft }, 'whatsapp', /belum disetujui/],
    [{ invoice: { status: 'cancelled' } }, 'whatsapp', /dibatalkan/],
    [{ bill: { status: 'paid' } }, 'whatsapp', /tidak aktif/],
    [{ client: { wa_opt_in_at: null } }, 'whatsapp', /menyetujui/],
    [{ whatsappReady: false }, 'whatsapp', /WhatsApp belum terhubung/],
    [{ client: { email: '' } }, 'email', /email klien/i],
    [{ emailReady: false }, 'email', /Email belum terhubung/],
  ];
  for (const [o, channel, reason] of cases) {
    const s = setup(o);
    const r = await sendInvoice(s.deps, 'i1', channel, channel === 'email' ? s.tables.clients[0].email : '6281', 'k1');
    assert.ok(!r.ok && reason.test(r.message), r.message);
    assert.equal(s.tables.invoice_sends.length + s.log.wa.length + s.log.email.length, 0);
  }
  // Consent is only about WhatsApp.
  assert.ok((await sendInvoice(setup({ client: { wa_opt_in_at: null } }).deps, 'i1', 'email', 'budi@example.test', 'k1')).ok);
});

test('a missing answer is uncertain, a refusal is a failure, and channels are separate', async () => {
  const s = setup({ sendWhatsApp: async () => { throw new MetaError('Tidak ada jawaban dari Meta.', true); } });
  const r = await sendInvoice(s.deps, 'i1', 'whatsapp', '6281', 'k1');
  assert.ok(!r.ok && /tidak pasti/i.test(r.message));
  assert.ok((await sendInvoice(s.deps, 'i1', 'email', 'budi@example.test', 'k1')).ok);
  assert.deepEqual(s.tables.invoice_sends.map((x) => x.status), ['uncertain', 'sent']);
  const f = setup({ sendEmail: async () => { throw new Error('alamat ditolak'); } });
  assert.match((await sendInvoice(f.deps, 'i1', 'email', 'budi@example.test', 'k1')).message, /alamat ditolak/);
  assert.equal(f.tables.invoice_sends[0].status, 'failed');
});

test('delivery status only moves forward, and a late failure reaches the owner once', async () => {
  const row = { id: 's1', invoice_id: 'i1', channel: 'whatsapp', status: 'sent', wa_message_id: 'w1' };
  let s = setup({ sends: [{ ...row }] });
  assert.equal(await applyInvoiceStatus(s.deps, 'w1', 'read', null), 'done');
  assert.equal(await applyInvoiceStatus(s.deps, 'w1', 'delivered', null), 'done');
  assert.equal(s.tables.invoice_sends[0].status, 'read');
  assert.equal(await applyInvoiceStatus(s.deps, 'other', 'read', null), 'unknown');
  assert.equal(await applyInvoiceStatus(s.deps, 'other', 'failed', 'x'), 'unknown');
  s = setup({ sends: [{ ...row }] });
  assert.equal(await applyInvoiceStatus(s.deps, 'w1', 'failed', 'nomor salah'), 'done');
  assert.equal(await applyInvoiceStatus(s.deps, 'w1', 'failed', 'nomor salah'), 'done');
  assert.deepEqual([s.tables.invoice_sends[0].status, s.tables.invoice_sends[0].error, s.log.notes.length], ['failed', 'nomor salah', 1]);
  const sending = (minutes) => setup({ sends: [{ ...row, status: 'sending', wa_message_id: null, updated_at: new Date(NOW - minutes * 60_000).toISOString() }] });
  assert.equal(await applyInvoiceStatus(sending(1).deps, 'w9', 'failed', 'x'), 'retry');
  assert.equal(await applyInvoiceStatus(sending(11).deps, 'w9', 'failed', 'x'), 'unknown', 'a dead send must not hold up other messages');
});

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('the PDF is uploaded to Meta, then sent as the template header', async () => {
  process.env.WA_PHONE_ID = '99'; process.env.WA_TOKEN = 't';
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push([url, init]); return json(url.endsWith('/media') ? { id: 'm1' } : { messages: [{ id: 'w1' }] }); };
  const file = { bytes: bytes('%PDF'), filename: 'INV-1.pdf' };
  assert.equal(await sendWhatsAppDocument('62', 'invoice_baru', ['a', 'b'], file), 'w1');
  const form = calls[0][1].body;
  assert.match(calls[0][0], /\/99\/media$/);
  assert.deepEqual([form.get('messaging_product'), form.get('file').type, form.get('file').name, await form.get('file').text()], ['whatsapp', 'application/pdf', 'INV-1.pdf', '%PDF']);
  assert.equal(calls[0][1].headers['content-type'], undefined);
  const { template } = JSON.parse(calls[1][1].body);
  assert.deepEqual(template.components[0], { type: 'header', parameters: [{ type: 'document', document: { id: 'm1', filename: 'INV-1.pdf' } }] });
  assert.equal(template.components[1].parameters.length, 2);

  // No message exists yet when the upload fails, so it is always safe to try again.
  globalThis.fetch = async () => { throw new Error('timeout'); };
  await assert.rejects(sendWhatsAppDocument('62', 'x', [], file), (e) => e.uncertain === false);
  globalThis.fetch = async (url) => { if (url.endsWith('/media')) return json({ id: 'm1' }); throw new Error('timeout'); };
  await assert.rejects(sendWhatsAppDocument('62', 'x', [], file), (e) => e.uncertain === true);
});

test('Resend: only a missing answer is uncertain', async () => {
  process.env.RESEND_API_KEY = 're_x'; process.env.RESEND_FROM = 'Awak <a@b.co>';
  const mail = { to: 'c@d.co', subject: 's', text: 't', file: { bytes: bytes('%PDF'), filename: 'INV-1.pdf' }, key: 'k', replyTo: '' };
  let sent;
  globalThis.fetch = async (_, init) => { sent = init; return json({ id: 'e1' }); };
  await sendClientEmail(mail);
  const body = JSON.parse(sent.body);
  assert.equal(new Headers(sent.headers).get('idempotency-key'), 'k');
  assert.deepEqual([body.to, body.attachments[0].filename, Buffer.from(body.attachments[0].content, 'base64').toString(), body.reply_to], ['c@d.co', 'INV-1.pdf', '%PDF', undefined]);
  globalThis.fetch = async () => json({ name: 'validation_error', message: 'domain not verified' }, 403);
  await assert.rejects(sendClientEmail(mail), (e) => !e.uncertain && /not verified/.test(e.message));
  globalThis.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(sendClientEmail(mail), (e) => e.uncertain === true);
});
