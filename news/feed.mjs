// Lettura dei feed RSS e Atom. Tutto ciò che arriva da fuori è trattato come testo:
// nessun HTML dei feed raggiunge le pagine del portale.
import { XMLParser } from 'fast-xml-parser';
import { decode } from 'html-entities';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  cdataPropName: '#cdata',
  // Le entità si decodificano dopo e una volta sola: così un feed ostile
  // non può usare l'espansione delle entità per esaurire la memoria.
  processEntities: false,
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => name === 'item' || name === 'entry' || name === 'link',
});

const list = (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

/** Contenuto di un nodo come stringa HTML: il CDATA è già HTML, il testo va decodificato una volta. */
export function nodeHtml(node) {
  if (node === undefined || node === null) return '';
  if (Array.isArray(node)) return nodeHtml(node[0]);
  if (typeof node !== 'object') return decode(String(node));
  const cdata = list(node['#cdata']).join('');
  const text = node['#text'] === undefined ? '' : decode(String(node['#text']));
  return cdata + text;
}

export function htmlToText(html) {
  const bare = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|svg|noscript)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6]|tr|td|th|table|pre|blockquote|section|figure)\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '');
  return decode(bare).replace(/[\u0000-\u001f\u007f\u00a0\u200b-\u200f\u2028-\u202e\ufeff\s]+/g, ' ').trim();
}

/** Accetta solo indirizzi web, li porta a https e toglie i parametri di tracciamento. */
export function cleanUrl(raw) {
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid|gclid|mc_)/i.test(key)) url.searchParams.delete(key);
  }
  url.hash = '';
  return url.href;
}

function entryUrl(entry) {
  const links = list(entry.link);
  const alternate = links.find(
    (l) => typeof l === 'object' && l['@href'] && (!l['@rel'] || l['@rel'] === 'alternate'),
  );
  if (alternate) return cleanUrl(decode(alternate['@href']));
  for (const link of links) {
    const url = cleanUrl(nodeHtml(link));
    if (url) return url;
  }
  return null;
}

function entryDate(entry) {
  for (const key of ['pubDate', 'published', 'dc:date', 'updated']) {
    const value = nodeHtml(entry[key]);
    const date = value ? new Date(value) : null;
    if (date && !Number.isNaN(date.getTime())) return date;
  }
  return null;
}

/** Restituisce le voci di un feed con campi uniformi. Lancia un errore se non è un feed. */
export function parseFeed(xml) {
  const doc = parser.parse(xml);
  const entries = doc.rss?.channel?.item ?? doc.feed?.entry ?? doc['rdf:RDF']?.item;
  if (!entries) {
    if (doc.rss?.channel || doc.feed) return [];
    throw new Error('la risposta non è un feed RSS o Atom');
  }
  return entries.flatMap((entry) => {
    const title = htmlToText(nodeHtml(entry.title));
    const url = entryUrl(entry);
    const date = entryDate(entry);
    if (!title || !url || !date) return [];
    const summaryHtml = nodeHtml(entry.description ?? entry.summary);
    const contentHtml = nodeHtml(entry['content:encoded'] ?? entry.content) || summaryHtml;
    const tags = list(entry.category).map((c) => (typeof c === 'object' && c['@term']) || htmlToText(nodeHtml(c)));
    return [{ title, url, date, summaryHtml, contentHtml, tags }];
  });
}
