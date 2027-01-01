// Aggiorna le news della versione artifact. Il database dell'artifact lo legge e lo scrive Claude con i suoi strumenti:
//   node news/artifact.mjs CARTELLA [LETTURA]
// LETTURA è il file con i documenti attuali della raccolta "dati"; senza, parte dai dati iniziali del repository.
// Scrive in CARTELLA un file per documento e stampa l'elenco da passare a db_write_files.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { update } from './update.mjs';

// Numero fisso di parti: nessun documento supera il limite di 256 KiB e nessuno va mai cancellato.
const PARTS = { news: 2, kev: 3 };
const LIMIT = 240 * 1024;

/** Divide news, catalogo e stato nei documenti dell'artifact. */
export function toDocuments({ news, kev, status }) {
  const docs = { stato: { ...status, totaleKev: kev.total } };
  for (const [name, items] of Object.entries({ news: news.items, kev: kev.items })) {
    const size = Math.ceil(items.length / PARTS[name]);
    for (let i = 0; i < PARTS[name]; i += 1) docs[`${name}-${i + 1}`] = { items: items.slice(i * size, (i + 1) * size) };
  }
  for (const [id, doc] of Object.entries(docs)) {
    const bytes = Buffer.byteLength(JSON.stringify(doc));
    if (bytes > LIMIT) throw new Error(`dati/${id} è di ${bytes} byte: aumenta le parti in news/artifact.mjs`);
  }
  return docs;
}

/** Ricompone news, catalogo e stato dai documenti letti, con le loro versioni. */
export function fromDocuments(text) {
  // Un documento per riga: id, data, version.
  const docs = text.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line)).filter((d) => d.id && d.data);
  const join = (name) => docs.filter((d) => d.id.startsWith(`${name}-`)).sort((a, b) => a.id.localeCompare(b.id)).flatMap((d) => d.data.items);
  const { totaleKev: total = 0, ...status } = docs.find((d) => d.id === 'stato')?.data ?? {};
  return { news: { items: join('news') }, kev: { total, items: join('kev') }, status, versions: Object.fromEntries(docs.map((d) => [d.id, d.version])) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [dir, reading] = process.argv.slice(2);
  if (!dir) throw new Error('Uso: node news/artifact.mjs CARTELLA [LETTURA]');
  await mkdir(dir, { recursive: true });
  const write = (name, value) => writeFile(path.join(dir, name), JSON.stringify(value));
  let versions = {};
  if (reading) {
    const before = fromDocuments(await readFile(reading, 'utf8'));
    if (!before.news.items.length) throw new Error(`Nessuna news in ${reading}: controlla la lettura del database`);
    versions = before.versions;
    await Promise.all([write('news.json', before.news), write('kev.json', before.kev), write('status.json', { sources: {}, ...before.status })]);
  }
  const log = [];
  const { failed } = await update({ dir, seed: 'data/seed', log: (line) => log.push(line) });
  // Senza rete non si scrive nulla: l'artifact tiene i dati che ha.
  if (failed.length > 10) throw new Error(`${failed.length} fonti non lette, non aggiorno:\n${log.join('\n')}`);
  const read = async (name) => JSON.parse(await readFile(path.join(dir, name), 'utf8'));
  const docs = toDocuments({ news: await read('news.json'), kev: await read('kev.json'), status: await read('status.json') });
  const files = await Promise.all(Object.entries(docs).map(async ([id, doc]) => {
    await write(`doc-${id}.json`, doc);
    return { op: 'set', path: `dati/${id}`, file_path: path.resolve(dir, `doc-${id}.json`), ...(versions[id] && { ifVersion: versions[id] }) };
  }));
  console.log(log.at(-1), failed.length ? `(non lette: ${failed.join(', ')})` : '');
  console.log(JSON.stringify(files));
}
