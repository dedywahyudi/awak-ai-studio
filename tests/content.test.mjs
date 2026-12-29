import test from 'node:test';
import assert from 'node:assert/strict';
import { articleDraftSchema, carouselDraftSchema, carouselErrors, hasMark, ideasSchema, slidesSchema, tiktokDraftSchema, tiktokState, topicSchema, unsupportedNumbers, withHashtags } from '../lib/content.ts';

const NOW = Date.parse('2027-01-10T03:00:00Z');
const slides = (n, over = {}) => Array.from({ length: n }, (_, i) => ({ title: `Judul ${'abcdefghijkl'[i]}`, body: 'Isi singkat', ...over }));

test('numbers that are not in the sources are listed once', () => {
  const src = 'Buka 24 jam. Rp1.500.000 per bulan. 3 langkah.';
  assert.deepEqual(unsupportedNumbers('Hemat 40% dalam 24 jam, 40% lebih', src), ['40%']);
  assert.deepEqual(unsupportedNumbers('Mulai Rp1,5 juta', src), []);
  assert.deepEqual(unsupportedNumbers('Mulai Rp 2 juta', src), ['Rp 2 juta']);
  assert.deepEqual(unsupportedNumbers('24% lebih cepat', src), ['24%']); // 24 hours does not support 24 percent
  assert.deepEqual(unsupportedNumbers('Tanpa angka', src), []);
  assert.deepEqual(unsupportedNumbers('3x lebih cepat, 3 kali lipat', src), ['3x']);
  assert.deepEqual(unsupportedNumbers('1,5 juta pelanggan dan 1.500.000 rupiah', src), ['1,5 juta']);
  assert.deepEqual(unsupportedNumbers('Hemat 40 persen. Buka 24 jam.', 'Hemat 40%, 24 jam'), []);
  assert.deepEqual(unsupportedNumbers('Memakai n8n', src), []);
  assert.deepEqual(unsupportedNumbers('Omzet naik 24 milyar, hemat 3 jutaan, naik 24× lipat, 3 prosen', src), ['24 milyar', '3 jutaan', '24×', '3 prosen']);
  assert.deepEqual(unsupportedNumbers('Langkah 3\nKali ini mudah', src), []); // the next line is another sentence
  assert.deepEqual(unsupportedNumbers('Mulai Rp50.000', 'mulai 50 ribu'), []);
  assert.deepEqual(unsupportedNumbers('Hanya Rp 24', src), ['Rp 24']);
  assert.deepEqual(unsupportedNumbers('Dibalas dalam 5menit, 24/7.', src), ['5', '7']);
});

test('verification marks are found in any spelling the AI may use', () => {
  assert.ok(hasMark('x [PERLU DIVERIFIKASI: sumber]'));
  assert.ok(hasMark('a', '[perlu diverifikasi]'));
  assert.ok(hasMark('**[ Perlu  Diverifikasi : x]**'));
  assert.ok(!hasMark('Data sudah diverifikasi', ''));
});

test('what a carousel needs before approval', () => {
  const ok = { slides: slides(5), caption: 'Halo', channels: ['instagram'], imageCount: 5, scheduledAt: new Date(NOW + 3600_000), sources: '24 jam', checked: [] };
  const errors = (over) => Object.keys(carouselErrors({ ...ok, ...over }, NOW));
  assert.deepEqual(errors({}), []);
  assert.deepEqual(errors({ slides: slides(1), imageCount: 1 }), ['slides']);
  assert.deepEqual(errors({ slides: slides(11), imageCount: 11 }), ['slides']);
  assert.deepEqual(errors({ slides: slides(5, { title: ' ' }) }), ['slides']);
  assert.deepEqual(errors({ slides: slides(5, { title: 'x'.repeat(81) }) }), ['slides']);
  assert.deepEqual(errors({ slides: slides(5, { body: 'x'.repeat(241) }) }), ['slides']);
  assert.deepEqual(errors({ slides: slides(5, { body: '' }) }), []);
  assert.deepEqual(errors({ slides: slides(5, { body: '[PERLU DIVERIFIKASI: x]' }) }), ['slides']);
  assert.deepEqual(errors({ caption: '[PERLU DIVERIFIKASI: x]' }), ['caption']);
  assert.deepEqual(errors({ caption: 'x'.repeat(2201) }), ['caption']);
  assert.deepEqual(errors({ caption: ' ' }), ['caption']);
  assert.deepEqual(errors({ imageCount: 4 }), ['images']);
  assert.deepEqual(errors({ scheduledAt: new Date(NOW - 3600_000) }), ['scheduledAt']);
  assert.deepEqual(errors({ scheduledAt: null }), ['scheduledAt']);
  assert.deepEqual(errors({ channels: [] }), ['channels']);
  // checking covers exactly the numbers that were on the screen
  assert.deepEqual(errors({ caption: 'Hemat 40%' }), ['numbers']);
  assert.deepEqual(errors({ caption: 'Hemat 40%', checked: ['40%'] }), []);
  assert.deepEqual(errors({ caption: 'Hemat 40% dan 50%', checked: ['40%'] }), ['numbers']);
  assert.deepEqual(errors({ slides: slides(5, { body: 'Hemat 40%' }) }), ['numbers']);
});

test('AI answers in the wrong shape are refused', () => {
  const carousel = { slides: slides(5), caption: 'Halo', hashtags: ['#AI'] };
  assert.ok(carouselDraftSchema.safeParse(carousel).success);
  for (const bad of [{ slides: slides(4) }, { slides: slides(8) }, { caption: undefined }, { slides: slides(5, { title: '' }) }, { slides: slides(5, { body: 'x'.repeat(241) }) }])
    assert.ok(!carouselDraftSchema.safeParse({ ...carousel, ...bad }).success, JSON.stringify(bad).slice(0, 60));
  assert.ok(!tiktokDraftSchema.safeParse({ script: '', caption: 'x' }).success);
  const article = { title: 'Judul baik', slug: 'judul-baik', excerpt: 'Ringkas', category: 'Tips Digital', content: 'x'.repeat(60) };
  assert.ok(articleDraftSchema.safeParse(article).success);
  for (const bad of [{ slug: 'Judul Baik' }, { category: 'Lain' }, { content: 'pendek' }]) assert.ok(!articleDraftSchema.safeParse({ ...article, ...bad }).success);
  assert.ok(ideasSchema.safeParse({ ideas: ['Ide satu', 'Ide dua', 'Ide tiga', 'Ide empat', 'Ide lima'] }).success);
  assert.ok(!ideasSchema.safeParse({ ideas: ['Ide satu'] }).success);
});

test('input rules, hashtags and TikTok state', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const input = { id, topic: '  Balas chat ', note: '', parts: ['tiktok', 'instagram', 'tiktok'], topicId: '' };
  assert.deepEqual(topicSchema.parse(input), { id, topic: 'Balas chat', note: '', parts: ['tiktok', 'instagram'], topicId: null });
  for (const bad of [{ parts: [] }, { parts: ['x'] }, { topic: 'ab' }, { topic: 'x'.repeat(201) }, { note: 'x'.repeat(2001) }, { id: '1' }]) assert.ok(!topicSchema.safeParse({ ...input, ...bad }).success);
  assert.ok(slidesSchema.safeParse([{ title: '', body: '' }]).success); // a draft may be unfinished
  assert.ok(!slidesSchema.safeParse(slides(11)).success);
  assert.equal(withHashtags('Halo', ['#AI', 'WhatsApp Bisnis', '#AI', '##']), 'Halo\n\n#AI #WhatsAppBisnis');
  assert.equal(withHashtags('Halo', []), 'Halo');
  assert.ok(withHashtags('x'.repeat(2199), ['#AI']).length <= 2200);
  assert.equal(tiktokState({ planned_at: null, posted_at: null }), 'draft');
  const planned = { planned_at: '2027-01-09T04:00:00Z', posted_at: null, reminded_at: null };
  assert.equal(tiktokState(planned, NOW), 'planned');
  assert.equal(tiktokState({ ...planned, planned_at: '2027-01-09T02:00:00Z' }, NOW), 'missed'); // the job stops trying after a day
  assert.equal(tiktokState({ ...planned, planned_at: '2027-01-09T02:00:00Z', reminded_at: 'x' }, NOW), 'planned');
  assert.equal(tiktokState({ ...planned, posted_at: 'y' }, NOW), 'posted');
});
