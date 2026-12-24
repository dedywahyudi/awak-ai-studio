import test from 'node:test';
import assert from 'node:assert/strict';
import { auditHref, needFromQuery } from '../lib/lead-options.ts';

test('each service link preselects its own option on the audit form', () => {
  const expected = { custom: 'Aplikasi Custom', otomatisasi: 'Otomatisasi Admin', 'ai-chat': 'Asisten AI' };
  for (const [service, need] of Object.entries(expected)) {
    const url = new URL(auditHref(service), 'https://example.test');
    assert.equal(url.pathname, '/audit-gratis');
    assert.equal(needFromQuery(url.searchParams.get('kebutuhan')), need);
  }
});

test('missing, unknown or repeated values fall back to the general audit', () => {
  for (const value of [undefined, '', 'audit', 'constructor', ['custom', 'ai-chat']]) {
    assert.equal(needFromQuery(value), 'Audit Kebutuhan Gratis');
  }
});
