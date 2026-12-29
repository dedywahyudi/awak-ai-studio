import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { askAssistant } from '../lib/claude.ts';
import { inboxPrompt } from '../lib/inbox-prompt.ts';
import { MetaError, sendWhatsAppText } from '../lib/meta.ts';
import { applyDeliveryStatus, processInbound, sendOwnerReply, storeInbound, sweepInbox } from '../lib/inbox-runner.ts';
import { fakeDb } from './fake-db.mjs';
import { aiIntro, autoSendBlock, messageText, replyTextBlock, windowOpen } from '../lib/inbox.ts';

test('reply text: amounts, percentages, promises and unknown links wait for the owner', () => {
  const links = ['https://awak.example'];
  for (const bad of ['Mulai Rp 10 juta', 'Sekitar 500rb', 'Diskon 10%', 'Selesai dalam 3 hari', 'Selesai dua minggu', 'Kami kirim besok', 'Siap hari Senin',
    'Lihat https://lain.com', 'Buka lain.com/promo', 'Buka https://awak.example.lain.com', 'Buka https://awak.example@lain.com', 'Hubungi 081234567890',
    'Sekitar sepuluh juta', 'lima ratus ribu', 'sejuta', '5 jutaan', '750 ribuan', 'USD 50', '$50', 'separuh harga', 'rekening 123 456 789',
    'Selesai seminggu', 'sebulan', 'dua belas hari', '2 pekan', '14 harian', 'minggu ini', 'bulan ini', 'akhir bulan', 'jam 9 pagi', 'pukul 10.00',
    'nanti sore', '12 Januari', 'hari Minggu', "Jum'at", 'Kami beri gratis selamanya', 'Kami setuju, kontrak dibatalkan', 'Kami jamin berhasil'])
    assert.ok(replyTextBlock(bad, links), bad);
  for (const good of ['Ya, asisten bisa dipasang di website Anda.', 'Lihat https://awak.example/layanan.', 'Hingga 5 alur kerja.', 'Audit awal gratis.', 'Membantu pekerjaan sehari-hari.', 'Jawaban disusun dari data yang Anda setujui.'])
    assert.equal(replyTextBlock(good, links), null, good);
});

test('auto send needs every rule', () => {
  const ai = { reply: 'Bisa.', covered: true, handoff: false, topic: 'umum', reason: '' };
  const ok = { mode: 'auto', kind: 'text', question: 'Apa itu?', isClient: false, takenOver: false, recentAuto: 9, ai, allowedLinks: [] };
  assert.equal(autoSendBlock(ok), null);
  for (const over of [{ mode: 'draft' }, { mode: 'off' }, { kind: 'image' }, { question: 'pemilik' }, { question: 'Tolong Pemilik saja' }, { isClient: true }, { takenOver: true }, { recentAuto: 10 },
    { ai: { ...ai, covered: false } }, { ai: { ...ai, handoff: true } }, { ai: { ...ai, topic: 'harga' } }, { ai: { ...ai, reply: ' ' } },
    { ai: { ...ai, reply: 'Rp 5 juta' } }])
    assert.ok(autoSendBlock({ ...ok, ...over }), JSON.stringify(over));
});

test('window closes 24 hours after the last customer message', () => {
  const now = new Date('2027-01-10T03:00:00Z');
  assert.equal(windowOpen('2027-01-09T03:00:01Z', now), true);
  assert.equal(windowOpen('2027-01-09T03:00:00Z', now), false);
  assert.equal(windowOpen(null, now), false);
});

test('message text', () => {
  assert.deepEqual(messageText({ type: 'text', text: { body: 'Halo' } }), { kind: 'text', body: 'Halo' });
  assert.deepEqual(messageText({ type: 'image' }), { kind: 'image', body: 'Pesan foto' });
  assert.deepEqual(messageText({ type: 'baru' }), { kind: 'baru', body: 'Pesan jenis lain' });
  assert.equal(messageText({ type: 'reaction' }), null);
  assert.deepEqual(messageText({ type: 'image', image: { caption: 'Berapa ini?' } }), { kind: 'image', body: 'Pesan foto: Berapa ini?' });
  assert.deepEqual(messageText({ type: 'button', button: { text: 'Ya' } }), { kind: 'button', body: 'Tombol: Ya' });
  assert.deepEqual(messageText({ type: 'interactive', interactive: { list_reply: { title: 'Dua' } } }), { kind: 'interactive', body: 'Pilihan: Dua' });
});

/** Local stand-in for Claude or Meta: answers each request with the next [status, body]. */
async function withServer(env, answers, run) {
  const seen = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      seen.push({ url: req.url, headers: req.headers, body: JSON.parse(raw) });
      const [status, body] = answers.shift();
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const vars = Object.fromEntries(Object.entries(env).map(([k, v]) => [k, v === 'BASE' ? base : v]));
  const old = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  try {
    return await run(seen);
  } finally {
    for (const [k, v] of Object.entries(old)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    server.close();
  }
}

const good = { reply: 'Bisa.', covered: true, handoff: false, topic: 'umum', reason: '' };
const claudeEnv = { ANTHROPIC_BASE: 'BASE', ANTHROPIC_API_KEY: 'k' };
const answer = (text, stop_reason = 'end_turn') => ({ stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });

test('Claude: reads the text after thinking, asks for a schema, gives no tools', () =>
  withServer(claudeEnv, [[200, answer(JSON.stringify(good))]], async (seen) => {
    assert.deepEqual(await askAssistant('sistem', [{ role: 'user', content: 'Halo' }]), good);
    const { body, headers, url } = seen[0];
    assert.equal(url, '/v1/messages');
    assert.equal(headers['x-api-key'], 'k');
    assert.equal(body.tools, undefined);
    assert.equal(body.output_config.format.type, 'json_schema');
    assert.equal(body.system, 'sistem');
  }));

test('Claude: anything but a complete, valid answer is an error', () =>
  withServer(
    claudeEnv,
    [[200, answer(JSON.stringify(good), 'max_tokens')], [200, answer(JSON.stringify(good), 'refusal')], [200, answer('bukan json')],
      [200, answer(JSON.stringify({ ...good, topic: 'aneh' }))], [500, { error: { message: 'x' } }]],
    async (seen) => {
      for (let i = 0; i < 5; i += 1) await assert.rejects(askAssistant('s', [{ role: 'user', content: 'Halo' }]), `case ${i}`);
      assert.equal(seen.length, 5); // no silent retries
    },
  ));

test('WhatsApp text: request shape; 5xx is uncertain', () =>
  withServer({ META_GRAPH_BASE: 'BASE', WA_PHONE_ID: '99', WA_TOKEN: 't' }, [[200, { messages: [{ id: 'wamid.1' }] }], [503, {}]], async (seen) => {
    assert.equal(await sendWhatsAppText('628111', 'Halo'), 'wamid.1');
    assert.equal(seen[0].url, '/99/messages');
    assert.equal(seen[0].body.type, 'text');
    assert.equal(seen[0].body.text.body, 'Halo');
    await assert.rejects(sendWhatsAppText('628111', 'Halo'), (e) => e.uncertain === true);
  }));

test('prompt carries the brand and the knowledge', () => {
  const p = inboxPrompt('Awak', 'FAKTA-1');
  assert.match(p, /Awak/);
  assert.match(p, /FAKTA-1/);
});

const NOW = new Date('2027-01-10T03:00:00Z');
const WA = '628111';
const setup = (over = {}) => {
  const tables = {
    wa_messages: [], wa_conversations: [], clients: over.clients ?? [], inbox_settings: [{ id: 1, mode: over.mode ?? 'auto' }],
  };
  const sent = [], mails = [], asked = [];
  const deps = {
    db: fakeDb(tables, { wa_messages: [['wa_message_id'], ['reply_to'], ['client_key']], wa_conversations: ['wa_id'] }),
    brand: 'Awak', knowledge: () => 'KB', allowedLinks: [], aiReady: over.aiReady ?? true, now: () => NOW, wait: over.wait ?? (async () => {}),
    ask: async (system, messages) => (asked.push(messages), over.ask ? over.ask(s) : good),
    send: async (...a) => { sent.push(a); if (over.send) return over.send(s); return `out.${sent.length}`; },
    notify: async (...a) => (mails.push(a), true),
  };
  let n = 0;
  const s = {
    tables, sent, mails, asked, deps,
    chat: () => tables.wa_conversations[0],
    store: (body = 'Apa itu asisten AI?', m = {}) =>
      storeInbound(deps, { waId: WA, messageId: `in.${++n}`, name: 'Budi', at: new Date(NOW.getTime() - 60_000 + n * 1000), kind: 'text', body, ...m }),
    receive: async (body, m) => {
      const id = await s.store(body, m);
      return id === null ? 'duplicate' : processInbound(deps, WA, id);
    },
  };
  return s;
};

test('auto: a safe answer is sent once; only the first one introduces the AI', async () => {
  const s = setup();
  assert.equal(await s.receive(), 'sent');
  assert.deepEqual(s.sent[0], [WA, `${aiIntro('Awak')}\n\nBisa.`]);
  assert.equal(s.chat().state, 'ai_answered');
  assert.equal(s.mails.length, 0);
  assert.equal(await s.receive('Untuk klinik?'), 'sent');
  assert.equal(s.sent[1][1], 'Bisa.');
  assert.deepEqual(s.asked[1].map((m) => m.role), ['user', 'assistant', 'user']);
});

test('the same message twice is stored and answered once, also when both arrive together', async () => {
  const s = setup();
  await Promise.all([s.receive('Halo', { messageId: 'x' }), s.receive('Halo', { messageId: 'x' })]);
  await s.receive('Halo', { messageId: 'x' });
  assert.equal(s.tables.wa_messages.filter((m) => m.author === 'customer').length, 1);
  assert.equal(s.sent.length, 1);
});

test('a resend finishes a message whose chat was never saved', async () => {
  const s = setup();
  s.tables.wa_messages.push({ id: 900, wa_id: WA, author: 'customer', kind: 'text', body: 'Halo', wa_message_id: 'x', created_at: NOW.toISOString() });
  assert.equal(await s.receive('Halo', { messageId: 'x' }), 'sent');
});

test('three quick messages get one answer', async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const s = setup({ wait: () => gate });
  const ids = [await s.store('a'), await s.store('b'), await s.store('c')];
  const runs = ids.map((id) => processInbound(s.deps, WA, id));
  release();
  assert.deepEqual(await Promise.all(runs), ['skipped', 'skipped', 'sent']);
  assert.equal(s.asked.length, 1);
  assert.equal(s.asked[0][0].content, 'a\nb\nc');
});

test('a late, older message never becomes the newest', async () => {
  const s = setup();
  await s.receive('baru');
  const before = { ...s.chat() };
  assert.equal(await s.receive('lama', { at: new Date('2027-01-09T00:00:00Z') }), 'skipped');
  assert.equal(s.chat().last_in_id, before.last_in_id);
  assert.equal(s.chat().last_customer_at, before.last_customer_at);
});

test('waits for the owner: draft mode, clients, AI failure', async () => {
  const cases = [
    [{ mode: 'draft' }, 'Bisa.'],
    [{ clients: [{ id: 'c1', name: 'Budi', whatsapp: WA }] }, 'Bisa.'],
    [{ ask: async () => { throw new Error('x'); } }, null],
    [{ ask: async () => ({ ...good, topic: 'harga' }) }, 'Bisa.'],
  ];
  for (const [over, draft] of cases) {
    const s = setup(over);
    assert.equal(await s.receive('PESAN-RAHASIA'), 'needs_owner');
    assert.equal(s.sent.length, 0);
    assert.equal(s.chat().state, 'needs_owner');
    assert.equal(s.chat().draft, draft);
    assert.ok(s.chat().draft_reason);
    assert.equal(s.mails.length, 1);
    assert.match(s.mails[0].join(' '), /Budi[^]*\/admin\/pesan/);
    assert.doesNotMatch(s.mails[0].join(' '), /RAHASIA|Bisa/);
  }
});

test('AI is not asked when off, without a key, for photos, or in a chat the owner took over', async () => {
  for (const over of [{ mode: 'off' }, { aiReady: false }, { kind: 'image' }, { taken: true }]) {
    const s = setup(over);
    const id = await s.store('Halo', { kind: over.kind ?? 'text' });
    if (over.taken) s.chat().taken_over = true;
    assert.equal(await processInbound(s.deps, WA, id), 'needs_owner');
    assert.equal(s.asked.length, 0, JSON.stringify(over));
    assert.equal(s.sent.length, 0);
  }
});

test('changes while AI is writing: take-over, mode off and newer messages stop the answer', async () => {
  const taken = setup({ ask: async (s) => { s.chat().taken_over = true; return good; } });
  assert.equal(await taken.receive(), 'needs_owner');
  assert.equal(taken.sent.length, 0);
  const off = setup({ ask: async (s) => { s.tables.inbox_settings[0].mode = 'off'; return good; } });
  assert.equal(await off.receive(), 'needs_owner');
  assert.equal(off.sent.length, 0);
  const newer = setup({ ask: async (s) => { await s.store('lagi'); return good; } });
  assert.equal(await newer.receive(), 'skipped');
  assert.equal(newer.sent.length, 0);
  assert.equal(newer.chat().draft ?? null, null);
  assert.equal(newer.mails.length, 0);
});

test('the owner answers while AI is writing: chat stays done, nothing else is sent', async () => {
  const s = setup({ ask: async (x) => { await sendOwnerReply(x.deps, WA, 'Saya bantu.', 'k1', x.chat().last_in_id); return good; } });
  await s.receive();
  assert.deepEqual(s.sent.map((x) => x[1]), ['Saya bantu.']);
  assert.equal(s.chat().state, 'done');
  assert.equal(s.mails.length, 0);
});

test('an unconfirmed automatic answer is never sent again', async () => {
  const s = setup({ send: async () => { throw new MetaError('Timeout', true); } });
  assert.equal(await s.receive(), 'needs_owner');
  assert.equal(s.sent.length, 1);
  assert.equal(s.tables.wa_messages.at(-1).status, 'uncertain');
  assert.equal(s.mails.length, 1);
});

test('a chat already waiting for the owner: new draft, no send, no second email', async () => {
  let reply = { ...good, topic: 'harga', reply: 'Satu' };
  const s = setup({ ask: async () => reply });
  await s.receive();
  reply = { ...good, reply: 'Dua' };
  assert.equal(await s.receive('Lagi'), 'needs_owner');
  assert.equal(s.chat().draft, 'Dua');
  assert.equal(s.sent.length, 0);
  assert.equal(s.mails.length, 1);
});

test('owner reply: takes over first, sends once per key, clears the draft', async () => {
  let takenAtSend;
  const s = setup({ mode: 'draft', send: async (x) => { takenAtSend = x.chat().taken_over; return 'out'; } });
  await s.receive();
  const [a, b] = await Promise.all([sendOwnerReply(s.deps, WA, ' Halo ', 'k1', s.chat().last_in_id), sendOwnerReply(s.deps, WA, 'Halo', 'k1', s.chat().last_in_id)]);
  assert.deepEqual([a.ok, b.ok].sort(), [false, true]);
  assert.deepEqual(s.sent, [[WA, 'Halo']]);
  assert.equal(takenAtSend, true);
  assert.equal(s.chat().state, 'done');
  assert.equal(s.chat().draft, null);
});

test('owner reply: refused when empty, too long, unknown chat or outside 24 hours', async () => {
  const s = setup({ mode: 'draft' });
  await s.receive();
  for (const text of [' ', 'a'.repeat(4097)]) assert.equal((await sendOwnerReply(s.deps, WA, text, 'k', s.chat().last_in_id)).ok, false);
  assert.equal((await sendOwnerReply(s.deps, '628999', 'Halo', 'k', s.chat().last_in_id)).ok, false);
  s.chat().last_customer_at = '2027-01-09T02:00:00Z';
  assert.equal((await sendOwnerReply(s.deps, WA, 'Halo', 'k', s.chat().last_in_id)).ok, false);
  assert.equal(s.sent.length, 0);
});

test('owner reply: failures stay visible; an uncertain one says to check first', async () => {
  for (const [uncertain, status] of [[true, 'uncertain'], [false, 'failed']]) {
    const s = setup({ mode: 'draft', send: async () => { throw new MetaError('Gagal', uncertain); } });
    await s.receive();
    const r = await sendOwnerReply(s.deps, WA, 'Halo', 'k', s.chat().last_in_id);
    assert.equal(r.ok, false);
    assert.equal(/tidak pasti/i.test(r.message), uncertain);
    assert.equal(s.chat().state, 'needs_owner');
    assert.equal(s.tables.wa_messages.at(-1).status, status);
  }
});

test('sweep: stuck chats go to the owner, old messages are deleted', async () => {
  const s = setup();
  const chat = (wa_id, state, updated_at, last_message_at) => ({ wa_id, state, updated_at, last_message_at });
  s.tables.wa_conversations.push(
    chat('1', 'new', '2027-01-10T02:40:00.000Z', '2027-01-10T02:40:00.000Z'), chat('2', 'sending', '2027-01-10T02:40:00.000Z', '2027-01-10T02:40:00.000Z'),
    chat('3', 'new', '2027-01-10T02:59:00.000Z', '2027-01-10T02:59:00.000Z'), chat('4', 'done', '2026-09-01T00:00:00.000Z', '2026-09-01T00:00:00.000Z'),
  );
  s.tables.wa_messages.push(
    { id: 1, author: 'ai', status: 'sending', created_at: '2027-01-10T02:40:00.000Z' }, { id: 2, author: 'ai', status: 'sending', created_at: '2027-01-10T02:59:00.000Z' },
    { id: 3, author: 'customer', status: 'received', created_at: '2026-09-01T00:00:00.000Z' }, { id: 4, author: 'customer', status: 'received', created_at: '2026-10-20T00:00:00.000Z' },
  );
  assert.deepEqual(await sweepInbox(s.deps), { stuck: 2, deleted: 1 });
  assert.deepEqual(s.tables.wa_conversations.map((c) => c.state), ['needs_owner', 'needs_owner', 'new']);
  assert.deepEqual(s.tables.wa_messages.map((m) => m.status), ['uncertain', 'sending', 'received']);
  assert.equal(s.mails.length, 1);
  await sweepInbox(s.deps);
  assert.equal(s.mails.length, 1);
});

test('delivery status only moves forward; a late failure returns the chat to the owner', async () => {
  const s = setup();
  await s.receive();
  const row = () => s.tables.wa_messages.at(-1);
  await applyDeliveryStatus(s.deps, 'out.1', 'read', null);
  await applyDeliveryStatus(s.deps, 'out.1', 'delivered', null);
  assert.equal(row().status, 'read');
  row().status = 'sent';
  await applyDeliveryStatus(s.deps, 'out.1', 'failed', 'Nomor tidak aktif');
  await applyDeliveryStatus(s.deps, 'out.1', 'failed', 'Nomor tidak aktif');
  assert.equal(row().status, 'failed');
  assert.equal(s.chat().state, 'needs_owner');
  assert.equal(s.mails.length, 1);
  await applyDeliveryStatus(s.deps, 'lain', 'failed', 'x');
  await applyDeliveryStatus(s.deps, 'out.1', 'aneh', null);
  assert.equal(s.mails.length, 1);
});

test('a message without a profile name keeps the known name', async () => {
  const s = setup();
  await s.receive();
  await s.receive('Lagi', { name: '' });
  assert.equal(s.chat().profile_name, 'Budi');
});

test('a manual reply never closes a chat with a message the owner had not seen', async () => {
  for (const processed of [true, false]) {
    const s = setup({ mode: 'draft' });
    await s.receive('Satu');
    const seen = s.chat().last_in_id;
    const id = await s.store('Dua');
    if (processed) await processInbound(s.deps, WA, id);
    assert.equal((await sendOwnerReply(s.deps, WA, 'Untuk satu', `k${processed}`, seen)).ok, true);
    if (!processed) await processInbound(s.deps, WA, id);
    assert.equal(s.chat().state, 'needs_owner', String(processed));
    assert.ok(s.chat().draft_reason);
  }
});

test('pressing Kirim again after a lost answer reports the message as sent', async () => {
  const s = setup({ mode: 'draft' });
  await s.receive();
  await sendOwnerReply(s.deps, WA, 'Halo', 'k', s.chat().last_in_id);
  assert.equal((await sendOwnerReply(s.deps, WA, 'Halo', 'k', s.chat().last_in_id)).ok, true);
  assert.equal(s.sent.length, 1);
});

test('a failure reported before the message id is saved is asked for again', async () => {
  let early;
  const s = setup({ send: async (x) => { early = await applyDeliveryStatus(x.deps, 'out.x', 'failed', 'x'); return 'out.x'; } });
  await s.receive();
  assert.equal(early, 'retry');
  assert.equal(await applyDeliveryStatus(s.deps, 'out.x', 'failed', 'x'), 'done');
  assert.equal(s.chat().state, 'needs_owner');
  assert.equal(await applyDeliveryStatus(s.deps, 'lain', 'failed', 'x'), 'done');
});

test('a failure reported while the chat is still closing returns it to the owner', async () => {
  const s = setup();
  const from = s.deps.db.from;
  s.deps.db.from = (name) => {
    const q = from(name);
    if (name === 'wa_conversations') {
      const update = q.update;
      q.update = (b) => {
        const row = s.tables.wa_messages.find((m) => m.author === 'ai');
        if (b.state === 'ai_answered') row.status = 'failed'; // arrives just before the chat closes
        return update(b);
      };
    }
    return q;
  };
  assert.equal(await s.receive(), 'needs_owner');
  assert.equal(s.chat().state, 'needs_owner');
  assert.equal(s.mails.length, 1);
});

test('a failed first answer does not count as the introduction or as something said', async () => {
  let fail = true;
  const s = setup({ send: async () => { if (fail) throw new MetaError('Gagal'); return 'ok'; } });
  await s.receive('Satu');
  fail = false;
  s.chat().state = 'done';
  await s.receive('Dua');
  assert.ok(s.sent[1][1].startsWith(aiIntro('Awak')));
  assert.deepEqual(s.asked[1].map((m) => m.role), ['user']);
});

test('a photo just before the question also waits for the owner', async () => {
  const s = setup();
  await s.store('Pesan foto', { kind: 'image' });
  assert.equal(await s.receive('Bisa seperti ini?'), 'needs_owner');
  assert.equal(s.sent.length, 0);
});
