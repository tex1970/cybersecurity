// Aggiorna le news e il catalogo KEV. Si usa in due modi:
//   - dal server, che lo richiama a intervalli regolari (server.mjs);
//   - da riga di comando: node news/update.mjs --out data/seed
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { htmlToText, parseFeed } from './feed.mjs';
import { categorize, extractSignals, scoreEntry, THRESHOLD } from './score.mjs';
import { KEV_URL, sources as allSources } from './sources.mjs';

const DAY = 86_400_000;
const KEEP_DAYS = 180;
const MAX_ITEMS = 500;
const MAX_BYTES = 25_000_000;
const TIMEOUT = 30_000;

async function download(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (compatible; technical-news-aggregator/1.0)',
      accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5',
    },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('risposta troppo grande');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function excerpt(entry) {
  const summary = htmlToText(entry.summaryHtml);
  // Un riassunto di poche parole di solito è una nota redazionale: meglio l'inizio dell'articolo.
  const text = (summary.length < 100 ? htmlToText(entry.contentHtml).replace(/^\[[^\]]*\]\s*/, '') || summary : summary)
    .replace(/\s*(The post .{0,300} appeared first on .*|Read more\W*|Continue reading.*|\[?(?:…|\.\.\.|&hellip;)\]?)$/i, '')
    .trim();
  if (text.length <= 320) return text;
  return `${text.slice(0, 320).replace(/\s+\S*$/, '').replace(/[\s,;:.–-]+$/, '')}…`;
}

// Alcuni feed ripetono la data in coda al titolo.
const cleanTitle = (title) => title.replace(/,?\s*\((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \w{3} \d+\w{2}\)$/, '');

export function toItem(source, entry) {
  const signals = extractSignals(entry.title, entry.contentHtml);
  const score = scoreEntry(source, entry.title, signals, entry.tags);
  if (score < THRESHOLD) return null;
  // Alcuni feed pubblicano solo l'estratto: in quel caso il tempo di lettura non si può stimare.
  const hasFullText = entry.contentHtml !== entry.summaryHtml || signals.words > 600;
  return {
    url: entry.url,
    title: cleanTitle(entry.title),
    excerpt: excerpt(entry),
    source: source.id,
    category: categorize(source, entry.title, signals.text),
    published: entry.date.toISOString(),
    score,
    // Oltre un'ora non è lettura: sono tabelle di dati.
    minutes: hasFullText && signals.words < 13_000 ? Math.max(1, Math.round(signals.words / 220)) : null,
    cves: signals.cves.slice(0, 12),
    techniques: signals.techniques.slice(0, 20),
    code: signals.codeBlocks > 0,
    iocs: signals.iocs >= 3,
  };
}

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function writeJson(file, value) {
  // Scrittura atomica: chi legge non vede mai un file a metà.
  await writeFile(`${file}.tmp`, `${JSON.stringify(value, null, 1)}\n`);
  await rename(`${file}.tmp`, file);
}

export function mergeItems(previous, fresh, now) {
  const byUrl = new Map(previous.map((item) => [item.url, item]));
  for (const item of fresh) byUrl.set(item.url, item);
  return [...byUrl.values()]
    .filter((item) => {
      const age = now - Date.parse(item.published);
      return age < KEEP_DAYS * DAY && age > -DAY;
    })
    .sort((a, b) => b.published.localeCompare(a.published) || a.url.localeCompare(b.url))
    .slice(0, MAX_ITEMS);
}

export function trimKev(catalog, now) {
  const since = new Date(now - 366 * DAY).toISOString().slice(0, 10);
  return {
    version: catalog.catalogVersion,
    total: catalog.count,
    items: catalog.vulnerabilities
      .filter((v) => v.dateAdded >= since)
      .map((v) => ({
        cve: v.cveID,
        vendor: v.vendorProject,
        product: v.product,
        name: v.vulnerabilityName,
        description: v.shortDescription,
        added: v.dateAdded,
        due: v.dueDate,
        cwes: v.cwes ?? [],
        ransomware: v.knownRansomwareCampaignUse === 'Known',
        triage: v.forensicTriage === 'Yes',
      }))
      .sort((a, b) => b.added.localeCompare(a.added) || a.cve.localeCompare(b.cve)),
  };
}

/** seed: cartella con i dati iniziali, usata finché dir è vuota. */
export async function update({ dir, seed, sources = allSources, fetchImpl = fetch, now = Date.now(), log = console.log }) {
  await mkdir(dir, { recursive: true });
  const file = (name) => path.join(dir, name);
  const checked = new Date(now).toISOString();
  const initial = seed ? await readJson(path.join(seed, 'news.json'), { items: [] }) : { items: [] };
  const previous = await readJson(file('news.json'), initial);
  const status = await readJson(file('status.json'), { sources: {} });

  const results = await Promise.all(
    sources.map(async (source) => {
      try {
        const entries = parseFeed(await download(source.feed, fetchImpl));
        const items = entries.map((entry) => toItem(source, entry)).filter(Boolean);
        log(`${source.id}: ${items.length} articoli tecnici su ${entries.length}`);
        status.sources[source.id] = { ok: true, checked, lastOk: checked, read: entries.length, kept: items.length };
        return items;
      } catch (error) {
        const reason = error.cause?.code ?? error.message;
        log(`${source.id}: non letta (${reason})`);
        status.sources[source.id] = { ...status.sources[source.id], ok: false, checked, error: String(reason) };
        return [];
      }
    }),
  );

  const known = new Set(allSources.map((source) => source.id));
  const items = mergeItems(previous.items.filter((item) => known.has(item.source)), results.flat(), now);
  await writeJson(file('news.json'), { items });

  try {
    await writeJson(file('kev.json'), trimKev(JSON.parse(await download(KEV_URL, fetchImpl)), now));
    status.kev = { ok: true, checked, lastOk: checked };
  } catch (error) {
    log(`KEV: non letto (${error.message})`);
    status.kev = { ...status.kev, ok: false, checked, error: error.message };
  }

  status.checked = checked;
  await writeJson(file('status.json'), status);
  const failed = sources.filter((source) => !status.sources[source.id].ok).map((source) => source.id);
  log(`Totale: ${items.length} articoli, ${failed.length} fonti non lette su ${sources.length}`);
  return { items: items.length, failed };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const out = process.argv.indexOf('--out');
  const dir = out > 0 ? process.argv[out + 1] : (process.env.DATA_DIR ?? '.dati');
  const { failed } = await update({ dir });
  // Una fonte irraggiungibile capita; più di metà indica un problema nostro.
  if (failed.length > allSources.length / 2) process.exitCode = 1;
}
