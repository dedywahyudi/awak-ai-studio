import test from 'node:test';
import assert from 'node:assert/strict';
import { AREA, layoutSlide, WIDTH } from '../lib/slide-layout.ts';

const measure = (text, _font, size) => text.length * size * 0.5;
const words = (n) => 'kata '.repeat(n).trim();
const check = (slide) => {
  const l = layoutSlide(slide, measure);
  for (const [font, b] of [['title', l.title], ['body', l.body]]) for (const line of b.lines) assert.ok(measure(line, font, b.size) <= WIDTH, `${font} line fits`);
  assert.ok(l.title.y >= AREA.top);
  if (l.fits) {
    assert.ok(l.title.y + l.title.lines.length * l.title.lineHeight <= l.body.y, 'title above text');
    assert.ok(l.body.y + l.body.lines.length * l.body.lineHeight <= AREA.bottom, 'above logo and page number');
  }
  return l;
};

test('short text uses the largest size', () => {
  const l = check({ title: 'Balas lebih cepat', body: 'Isi singkat' });
  assert.deepEqual([l.fits, l.title.size, l.body.size, l.title.lines, l.body.lines], [true, 88, 44, ['Balas lebih cepat'], ['Isi singkat']]);
});

test('the longest allowed texts fit', () => {
  assert.ok(check({ title: words(16), body: words(48) }).fits);
  assert.ok(check({ title: 'x'.repeat(80), body: 'y'.repeat(240) }).fits);
});

test('a long word makes the text smaller before it is broken', () => {
  const l = check({ title: 'Mempertanggungjawabkannya', body: '' }); // 25 letters: 1100 wide at 88, 900 at 72
  assert.deepEqual([l.title.lines, l.title.size], [['Mempertanggungjawabkannya'], 72]);
  const broken = check({ title: 'x'.repeat(50), body: '' });
  assert.ok(broken.fits && broken.title.lines.length === 3 && broken.title.lines.join('') === 'x'.repeat(50));
});

test('line breaks are kept, and too many do not fit', () => {
  assert.deepEqual(check({ title: 'A', body: 'satu\ndua' }).body.lines, ['satu', 'dua']);
  assert.equal(check({ title: 'A', body: 'x\n'.repeat(100) }).fits, false);
});

test('an empty text takes no space', () => {
  const l = check({ title: 'A', body: ' ' });
  assert.deepEqual([l.body.lines, l.fits], [[], true]);
});
