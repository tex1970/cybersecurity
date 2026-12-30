// Fonti della sezione news: solo laboratori di ricerca, team di risposta agli incidenti
// e CERT che pubblicano analisi tecniche. Per aggiungerne una basta una riga.
//
// category: categoria usata quando il testo non ne indica una con chiarezza.
// base: punti di partenza nel filtro tecnico (vedi score.mjs).
//   3 = pubblica quasi solo ricerca tecnica, 0 = mescola ricerca e notizie di prodotto.
export const sources = [
  { id: 'project-zero', name: 'Google Project Zero', site: 'https://projectzero.google/', feed: 'https://projectzero.google/feed.xml', category: 'vulnerabilita', base: 3 },
  { id: 'watchtowr', name: 'watchTowr Labs', site: 'https://labs.watchtowr.com/', feed: 'https://labs.watchtowr.com/rss/', category: 'vulnerabilita', base: 3 },
  { id: 'zdi', name: 'Zero Day Initiative', site: 'https://www.thezdi.com/blog', feed: 'https://www.thezdi.com/blog?format=rss', category: 'vulnerabilita', base: 2 },
  { id: 'github-security-lab', name: 'GitHub Security Lab', site: 'https://github.blog/tag/github-security-lab/', feed: 'https://github.blog/tag/github-security-lab/feed/', category: 'vulnerabilita', base: 1 },
  { id: 'quarkslab', name: 'Quarkslab', site: 'https://blog.quarkslab.com/', feed: 'https://blog.quarkslab.com/feeds/all.rss.xml', category: 'vulnerabilita', base: 3 },
  { id: 'doyensec', name: 'Doyensec', site: 'https://blog.doyensec.com/', feed: 'https://blog.doyensec.com/atom.xml', category: 'web', base: 3 },
  { id: 'portswigger', name: 'PortSwigger Research', site: 'https://portswigger.net/research', feed: 'https://portswigger.net/research/rss', category: 'web', base: 3 },
  { id: 'trail-of-bits', name: 'Trail of Bits', site: 'https://blog.trailofbits.com/', feed: 'https://blog.trailofbits.com/feed/', category: 'web', base: 2 },
  { id: 'dfir-report', name: 'The DFIR Report', site: 'https://thedfirreport.com/', feed: 'https://thedfirreport.com/feed/', category: 'incidenti', base: 3 },
  { id: 'google-threat-intelligence', name: 'Google Threat Intelligence', site: 'https://cloud.google.com/blog/topics/threat-intelligence', feed: 'https://feeds.feedburner.com/threatintelligence/pvexyqv7v0v', category: 'incidenti', base: 2 },
  { id: 'volexity', name: 'Volexity', site: 'https://www.volexity.com/blog/', feed: 'https://www.volexity.com/feed/', category: 'incidenti', base: 2 },
  { id: 'unit42', name: 'Unit 42', site: 'https://unit42.paloaltonetworks.com/', feed: 'https://unit42.paloaltonetworks.com/feed/', category: 'incidenti', base: 1 },
  { id: 'microsoft-security', name: 'Microsoft Security Blog', site: 'https://www.microsoft.com/en-us/security/blog/', feed: 'https://www.microsoft.com/en-us/security/blog/feed/', category: 'incidenti', base: 0 },
  { id: 'sans-isc', name: 'SANS Internet Storm Center', site: 'https://isc.sans.edu/', feed: 'https://isc.sans.edu/rssfeed_full.xml', category: 'incidenti', base: 1 },
  { id: 'cert-agid', name: 'CERT-AGID', site: 'https://cert-agid.gov.it/', feed: 'https://cert-agid.gov.it/feed/', category: 'malware', base: 2 },
  { id: 'securelist', name: 'Kaspersky Securelist', site: 'https://securelist.com/', feed: 'https://securelist.com/feed/', category: 'malware', base: 1 },
  { id: 'talos', name: 'Cisco Talos', site: 'https://blog.talosintelligence.com/', feed: 'https://blog.talosintelligence.com/rss/', category: 'malware', base: 0 },
  { id: 'checkpoint-research', name: 'Check Point Research', site: 'https://research.checkpoint.com/', feed: 'https://research.checkpoint.com/feed/', category: 'malware', base: 1 },
  { id: 'sentinellabs', name: 'SentinelLabs', site: 'https://www.sentinelone.com/labs/', feed: 'https://www.sentinelone.com/labs/feed/', category: 'malware', base: 1 },
  { id: 'elastic-security-labs', name: 'Elastic Security Labs', site: 'https://www.elastic.co/security-labs', feed: 'https://www.elastic.co/security-labs/rss/feed.xml', category: 'malware', base: 1 },
  { id: 'cloudflare', name: 'Cloudflare', site: 'https://blog.cloudflare.com/tag/security/', feed: 'https://blog.cloudflare.com/tag/security/rss/', category: 'cloud', base: 0 },
];

export const categories = {
  vulnerabilita: 'Vulnerabilità ed exploit',
  malware: 'Malware e reverse engineering',
  incidenti: 'Intrusioni e risposta',
  web: 'Web e applicazioni',
  cloud: 'Cloud, identità e rete',
  ai: 'Sicurezza dell’AI',
  crittografia: 'Crittografia',
};

export const KEV_URL =
  'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json';
