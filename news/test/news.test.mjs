import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { cleanUrl, htmlToText, parseFeed } from '../feed.mjs';
import { categorize, extractSignals, scoreEntry, THRESHOLD } from '../score.mjs';
import { mergeItems, toItem, trimKev, update } from '../update.mjs';

const lab = { id: 'project-zero', category: 'vulnerabilita', base: 3 };
const vendor = { id: 'talos', category: 'malware', base: 0 };
const rss = (items) => `<?xml version="1.0"?><rss version="2.0" xmlns:content="c"><channel><title>t</title>${items}</channel></rss>`;

test('legge RSS con CDATA, entità e content:encoded', () => {
  const [entry] = parseFeed(rss(`<item><title>Heap &amp; stack</title><link>http://example.org/a?utm_source=x&amp;id=1#top</link>
    <pubDate>Tue, 22 Dec 2026 12:00:00 GMT</pubDate><description>&lt;p&gt;Breve&lt;/p&gt;</description>
    <content:encoded><![CDATA[<p>Testo</p><pre>int x;</pre>]]></content:encoded></item>`));
  assert.equal(entry.title, 'Heap & stack');
  assert.equal(entry.url, 'https://example.org/a?id=1');
  assert.equal(entry.date.toISOString(), '2026-12-22T12:00:00.000Z');
  assert.equal(htmlToText(entry.summaryHtml), 'Breve');
  assert.match(entry.contentHtml, /<pre>int x;<\/pre>/);
});

test('legge Atom e sceglie il link alternate', () => {
  const [entry] = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">A &lt;b&gt;B&lt;/b&gt;</title>
    <link rel="self" href="https://example.org/self"/><link rel="alternate" href="https://example.org/post"/>
    <published>2026-12-18T00:00:00-08:00</published><summary type="html"><![CDATA[<p>S</p>]]></summary></entry></feed>`);
  assert.equal(entry.title, 'A B');
  assert.equal(entry.url, 'https://example.org/post');
});

test('scarta voci senza data e risposte che non sono feed', () => {
  assert.deepEqual(parseFeed(rss('<item><title>x</title><link>https://a.b/</link><pubDate/></item>')), []);
  assert.throws(() => parseFeed('<html><body>403</body></html>'), /non è un feed/);
});

test('accetta solo indirizzi web', () => {
  assert.equal(cleanUrl('javascript:alert(1)'), null);
  assert.equal(cleanUrl('https://user:pw@example.org/'), null);
  assert.equal(cleanUrl('http://example.org/a'), 'https://example.org/a');
});

test('dal testo spariscono script e markup', () => {
  assert.equal(htmlToText('<script>alert(1)</script><p>a</p><p>b&nbsp;&lt;c&gt;</p>'), 'a b <c>');
});

test('il filtro tiene le analisi e scarta il resto', () => {
  const analysis = `<p>CVE-2026-1234 is a heap use-after-free in the kernel. Root cause and exploit.</p><pre>a</pre><pre>b</pre><pre>c</pre>`;
  const score = (source, title, html) => scoreEntry(source, title, extractSignals(title, html));
  assert.ok(score(vendor, 'Exploiting a kernel bug', analysis) >= THRESHOLD);
  assert.ok(score(vendor, 'Our culture and values', '<p>We care about people.</p>') < THRESHOLD);
  assert.ok(score(lab, 'ISC Stormcast For Tuesday', analysis) < THRESHOLD);
  assert.ok(score(lab, 'Internship Offers for the 2026-2027 Season', analysis) < THRESHOLD);
  assert.ok(score(vendor, 'Introducing Autonomous WAF', '<p>exploit payload dns tls</p>') < THRESHOLD);
});

test('una fonte mista deve portare prove, non solo parole', () => {
  const words = '<p>exploit payload malware backdoor kernel dns tls oauth</p>';
  const score = (html, title = 'Un titolo', tags = []) => scoreEntry(vendor, title, extractSignals(title, html), tags);
  assert.ok(score(words) < THRESHOLD);
  assert.ok(score(`${words}<pre>x</pre>`) >= THRESHOLD);
  assert.ok(score(`${words}<pre>x</pre>`, 'Un titolo', ['Threat Source newsletter']) < THRESHOLD);
  const own = { ...vendor, products: /\bAcme WAF\b/ };
  const title = 'How Acme WAF stops it';
  assert.ok(scoreEntry(own, title, extractSignals(title, `${words}<pre>x</pre>`)) < THRESHOLD);
});

test('estrae CVE, tecniche ATT&CK e indicatori', () => {
  const s = extractSignals('t', `<p>cve-2026-1111 CVE-2026-1111 MITRE T1059.001 T1190 evil[.]com hxxps://x ${'a'.repeat(64)}</p>`);
  assert.deepEqual(s.cves, ['CVE-2026-1111']);
  assert.deepEqual(s.techniques, ['T1059.001', 'T1190']);
  assert.ok(s.iocs >= 3);
  assert.deepEqual(extractSignals('t', 'Lenovo T1200').techniques, []);
});

test('la categoria segue il titolo', () => {
  assert.equal(categorize(lab, 'XSS golfing in the browser', 'XSS'), 'web');
  assert.equal(categorize(lab, 'Un titolo neutro', ''), 'vulnerabilita');
});

test('unione: aggiorna, ordina e lascia cadere il vecchio', () => {
  const now = Date.parse('2026-12-30T00:00:00Z');
  const item = (url, published, title = url) => ({ url, published, title });
  const merged = mergeItems(
    [item('a', '2026-12-01T00:00:00Z', 'vecchio'), item('b', '2026-01-01T00:00:00Z')],
    [item('a', '2026-12-01T00:00:00Z', 'nuovo'), item('c', '2026-12-20T00:00:00Z'), item('d', '2027-06-01T00:00:00Z')],
    now,
  );
  assert.deepEqual(merged.map((i) => [i.url, i.title]), [['c', 'c'], ['a', 'nuovo']]);
});

test('una fonte che cade non cancella gli articoli già raccolti', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'news-'));
  const now = Date.parse('2026-12-30T00:00:00Z');
  const sources = [{ ...lab, feed: 'https://uno.test/' }, { ...vendor, feed: 'https://due.test/' }];
  const feed = (n) => rss(`<item><title>Kernel exploit ${n}</title><link>https://example.org/${n}</link>
    <pubDate>Tue, 22 Dec 2026 12:00:00 GMT</pubDate><description>CVE-2026-1234 heap kernel exploit payload &lt;pre&gt;x&lt;/pre&gt;</description></item>`);
  const kev = JSON.stringify({ catalogVersion: 'v', count: 1, vulnerabilities: [] });
  const online = async (url) => new Response(url.includes('uno') ? feed(1) : url.includes('due') ? feed(2) : kev);
  const offline = async (url) => {
    if (url.includes('uno')) throw new Error('timeout');
    return new Response(url.includes('due') ? feed(2) : 'x', { status: url.includes('due') ? 200 : 503 });
  };
  const options = { dir, sources, now, log: () => {} };
  assert.equal((await update({ ...options, fetchImpl: online })).items, 2);
  assert.deepEqual(await update({ ...options, fetchImpl: offline }), { items: 2, failed: ['project-zero'] });
  const status = JSON.parse(await readFile(path.join(dir, 'status.json')));
  assert.equal(status.sources['project-zero'].ok, false);
  assert.ok(status.sources['project-zero'].lastOk);
  assert.equal(status.kev.ok, false);
  await rm(dir, { recursive: true });
});

test('al primo avvio senza rete restano i dati iniziali', async () => {
  const [dir, seed] = await Promise.all(['news-', 'seed-'].map((p) => mkdtemp(path.join(tmpdir(), p))));
  const item = { url: 'https://example.org/', title: 't', source: 'project-zero', published: '2026-12-20T00:00:00Z' };
  await writeFile(path.join(seed, 'news.json'), JSON.stringify({ items: [item] }));
  const fetchImpl = async () => { throw new Error('offline'); };
  const result = await update({ dir, seed, sources: [{ ...lab, feed: 'https://uno.test/' }], fetchImpl, now: Date.parse('2026-12-30'), log: () => {} });
  assert.equal(result.items, 1);
  await Promise.all([dir, seed].map((d) => rm(d, { recursive: true })));
});

test('KEV: solo l’ultimo anno, campi essenziali', () => {
  const v = (id, added) => ({ cveID: id, vendorProject: 'V', product: 'P', vulnerabilityName: 'N', shortDescription: 'D', dateAdded: added, dueDate: added, knownRansomwareCampaignUse: 'Known', forensicTriage: 'Yes' });
  const kev = trimKev({ catalogVersion: '1', count: 2, vulnerabilities: [v('CVE-1', '2020-01-01'), v('CVE-2', '2026-12-01')] }, Date.parse('2026-12-30'));
  assert.deepEqual(kev.items.map((i) => i.cve), ['CVE-2']);
  assert.equal(kev.items[0].ransomware, true);
  assert.deepEqual(kev.items[0].cwes, []);
});

test('l’estratto è breve e senza coda "appeared first on"', () => {
  const item = toItem(lab, {
    title: 'Kernel exploit', url: 'https://e.org/', date: new Date('2026-12-01'),
    summaryHtml: `<p>${'parola '.repeat(80)}</p><p>The post X appeared first on Y.</p>`, contentHtml: 'exploit kernel heap',
  });
  assert.ok(item.excerpt.length <= 321);
  assert.doesNotMatch(item.excerpt, /appeared first/);
});
