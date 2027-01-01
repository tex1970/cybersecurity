import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromDocuments, toDocuments } from '../artifact.mjs';

test('i documenti dell’artifact si ricompongono senza perdere nulla', () => {
  const data = {
    news: { items: Array.from({ length: 5 }, (_, i) => ({ url: `https://example.org/${i}` })) },
    kev: { total: 1882, items: Array.from({ length: 7 }, (_, i) => ({ cve: `CVE-2026-${i}` })) },
    status: { checked: '2027-01-01T00:00:00.000Z', sources: { a: { ok: true } } },
  };
  const docs = toDocuments(data);
  assert.deepEqual(Object.keys(docs).sort(), ['kev-1', 'kev-2', 'kev-3', 'news-1', 'news-2', 'stato']);
  const text = Object.entries(docs).map(([id, doc], i) => JSON.stringify({ notice: 'dati', id, data: doc, version: i + 1 })).join('\n');
  const { versions, ...back } = fromDocuments(text);
  assert.deepEqual(back, data);
  assert.equal(versions.stato, 1);
});

test('un documento troppo grande è un errore', () => {
  assert.throws(() => toDocuments({ news: { items: [{ excerpt: 'x'.repeat(300_000) }] }, kev: { total: 0, items: [] }, status: {} }), /aumenta le parti/);
});
