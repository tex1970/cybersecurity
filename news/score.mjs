// Filtro tecnico: assegna un punteggio a ogni articolo e scarta comunicati,
// podcast, riepiloghi e notizie di prodotto. Le regole sono volutamente leggibili:
// la pagina "Fonti e metodo" le descrive ai lettori.
import { htmlToText } from './feed.mjs';

export const THRESHOLD = 4;

const TERMS = [
  'use[- ]after[- ]free', 'heap', 'buffer overflow', 'out[- ]of[- ]bounds', 'type confusion', 'race condition',
  'memory corruption', 'root cause', 'proof[- ]of[- ]concept', 'poc', 'exploit(?:s|ed|ation|ing)?', 'pre[- ]auth\\w*',
  'authentication bypass', 'patch (?:diff\\w*|bypass)', 'rce', 'remote code execution', 'privilege escalation',
  'sandbox escape', 'deseriali[sz]ation', 'ssrf', 'xss', 'csp', 'sql injection', 'command injection', 'path traversal',
  'header injection', 'request smuggling', 'prototype pollution', 'fuzz(?:er|ing|ed)', 'shellcode', 'rop', 'kernel',
  'syscalls?', 'driver', 'firmware', 'hypervisor', 'reverse engineer\\w*', 'decompil\\w+', 'disassembl\\w+', 'debugger',
  'obfuscat\\w+', 'loader', 'dropper', 'payload', 'malware', 'python rat', 'botnet', 'backdoor', 'rootkit', 'infostealer', 'stealer', 'c2',
  'command[- ]and[- ]control', 'persistence', 'lateral movement', 'exfiltrat\\w+', 'credential dumping', 'lsass',
  'kerberos', 'active directory', 'dll side[- ]?loading', 'process injection', 'yara', 'sigma', 'indicators? of compromise',
  'iocs?', 'honeypot', 'telemetry', 'packet', 'tcp', 'dns', 'tls', 'oauth', 'jwt', 'saml', 'iam', 'kubernetes',
  'container', 'prompt injection', 'jailbreak', 'post[- ]quantum', 'cryptanalysis', 'side[- ]channel', 'elliptic curve',
  'static analysis', 'binary', 'parser', 'compiler', 'bluetooth',
  'offuscat\\w+', 'esfiltrazion\\w+', 'catena di infezione', 'kit di phishing', 'indicatori di compromissione',
];
const TERM_PATTERNS = TERMS.map((term) => new RegExp(`(?<![\\w-])${term}(?![\\w-])`, 'i'));

// Titoli che annunciano altro rispetto a un'analisi.
const NOT_ANALYSIS = [
  /\b(webinar|podcast|stormcast|livestream|replay|keynote|newsletter)\b/i,
  /\b(press release|award|recogni[sz]ed as|named a leader|leader in the|gartner|forrester|magic quadrant)\b/i,
  /\b(hiring|internships?|job offers?|we(?:'|’)re growing|(?:ten|\d+) years of \w+$|anniversary|wrapped|year in review)\b/i,
  /\b(threat intelligence report|weekly|week in|sintesi riepilogativa|round-?up|recap)\b/i,
  /\b(threat landscape|state of (?:ransomware|phishing)|named an? \w+ leader)\b|\bQ[1-4] 20\d\d\b/i,
  /\b(predictions|trends for 20\d\d|buyer'?s guide|customer story|case study with)\b/i,
];
// Rubriche che il feed stesso dichiara con un'etichetta.
const NOT_ANALYSIS_TAG = /\b(newsletter|podcast|webinar|press release|company news)\b/i;
const PRODUCT_NEWS = /^(introducing|announcing|meet|now available|what(?:'|’)s new|new in)\b|\b(general availability|generally available)\b/i;

const CATEGORY_PATTERNS = {
  ai: /\b(intelligenza artificiale|agentic[io]|LLMs?|AI agents?|agentic|prompt injection|jailbreak\w*|machine learning|language models?|MCP|copilot|AI)\b/g,
  crittografia: /\b(cryptograph\w+|cryptanalysis|post-quantum|elliptic curve|signature scheme|RSA|AES|zero-knowledge|TLS certificate|crittografi\w+)\b/gi,
  web: /\b(XSS|CSRF|SSRF|SQL injection|header injection|request smuggling|prototype pollution|web applications?|browser|JavaScript|HTTP|CSP|OAuth|GraphQL|WordPress)\b/gi,
  cloud: /\b(AWS|Azure|GCP|Kubernetes|cloud|IAM|Entra|container|serverless|DDoS|BGP|identity|Microsoft Graph)\b/gi,
  malware: /\b(malware|loaders?|(?:info)?stealers?|trojans?|backdoors?|botnets?|RATs?|droppers?|rootkits?|bootkits?|worms?|obfuscat\w+|reverse engineer\w*|phishing|smishing)\b/gi,
  incidenti: /\b(ransomware|intrusion|incident response|lateral movement|threat actors?|campaign|espionage|APT\d*|exfiltrat\w+|honeypot|threat hunting|initial access)\b/gi,
  vulnerabilita: /\b(CVE-\d{4}-\d+|vulnerabilit\w+|exploit\w*|use-after-free|overflow|RCE|zero-day|0-day|patch\w*|kernel|fuzz\w+|sandbox|bypass)\b/gi,
};

const count = (text, pattern) => (text.match(pattern) ?? []).length;
const unique = (values) => [...new Set(values)];

export function extractSignals(title, html) {
  const text = `${title} ${htmlToText(html)}`;
  const body = text.slice(0, 200_000);
  return {
    text: body,
    words: body.split(' ').length,
    // Una CVE citata di sfuggita non fa un'analisi: conta quante volte se ne parla.
    cveMentions: count(body, /\bCVE-\d{4}-\d{4,7}\b/gi),
    cves: unique((body.match(/\bCVE-\d{4}-\d{4,7}\b/gi) ?? []).map((id) => id.toUpperCase())),
    // Le tecniche ATT&CK si contano solo se il testo cita MITRE o ATT&CK: "T1200" da solo può essere un modello.
    techniques: /MITRE|ATT&CK/i.test(body) ? unique(body.match(/\bT1\d{3}(?:\.\d{3})?\b/g) ?? []) : [],
    codeBlocks: count(html, /<pre\b/gi),
    iocs:
      count(body, /\b[a-f0-9]{64}\b/gi) +
      count(body, /\b[a-f0-9]{40}\b/gi) +
      count(body, /\b(?:hxxps?:|\w[\w.-]*\[\.\]\w+)/gi),
    terms: TERM_PATTERNS.filter((pattern) => pattern.test(body)).length,
  };
}

export function scoreEntry(source, title, signals, tags = []) {
  // Prove concrete: ciò che un comunicato non contiene.
  let evidence = 0;
  if (signals.techniques.length) evidence += 2;
  if (signals.codeBlocks) evidence += signals.codeBlocks >= 3 ? 2 : 1;
  if (signals.iocs >= 3) evidence += 2;
  if (signals.cveMentions >= 3) evidence += 1;

  let score = source.base + evidence;
  if (signals.cves.length) score += 1;
  score += Math.min(4, Math.floor(signals.terms / 2) + (signals.terms ? 1 : 0));
  if (signals.words > 1500) score += 1;
  if (source.base < 2 && !evidence && signals.terms < 10) score = Math.min(score, THRESHOLD - 1);
  if (PRODUCT_NEWS.test(title) || source.products?.test(title)) score -= 6;
  if (NOT_ANALYSIS.some((pattern) => pattern.test(title)) || tags.some((tag) => NOT_ANALYSIS_TAG.test(tag))) score -= 12;
  return score;
}

/** Il titolo pesa molto più del testo, che cita spesso temi di contorno. */
export function categorize(source, title, text) {
  const start = text.slice(0, 6000);
  let best = source.category;
  let bestPoints = 0;
  for (const [category, pattern] of Object.entries(CATEGORY_PATTERNS)) {
    const points =
      count(title, pattern) * 6 +
      Math.min(8, count(start, pattern)) +
      (category === source.category ? 3 : 0);
    if (points > bestPoints) [best, bestPoints] = [category, points];
  }
  return best;
}
