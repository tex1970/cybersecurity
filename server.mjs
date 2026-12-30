// Avvio in produzione: intestazioni di sicurezza, sito e aggiornamento periodico delle news.
import http from 'node:http';
import { update } from './news/update.mjs';

process.env.ASTRO_NODE_AUTOSTART = 'disabled';
process.env.DATA_DIR ??= '.dati';
const { handler } = await import('./dist/server/entry.mjs');

const port = Number(process.env.PORT ?? 4321);
const host = process.env.HOST ?? '127.0.0.1';
const trustProxy = process.env.TRUST_PROXY === '1';
const newsHours = Number(process.env.NEWS_OGNI_ORE ?? 6);

const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    "media-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
if (trustProxy) HEADERS['Strict-Transport-Security'] = 'max-age=31536000';

const server = http.createServer((req, res) => {
  for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
  // L'indirizzo del visitatore serve a limitare i tentativi di accesso: si sovrascrive sempre,
  // e l'intestazione del proxy conta solo se è stato dichiarato un proxy davanti al server.
  const forwarded = trustProxy ? req.headers['x-forwarded-for']?.split(',').at(-1)?.trim() : undefined;
  req.headers['x-client-ip'] = forwarded || req.socket.remoteAddress || 'sconosciuto';
  handler(req, res);
});
server.requestTimeout = 30_000;
server.listen(port, host, () => console.log(`Portale in ascolto su http://${host}:${port}`));

let running = false;
async function refreshNews() {
  if (running) return;
  running = true;
  try {
    await update({ dir: process.env.DATA_DIR, seed: 'data/seed' });
  } catch (error) {
    console.error('Aggiornamento delle news non riuscito:', error);
  } finally {
    running = false;
  }
}
if (newsHours > 0) {
  void refreshNews();
  setInterval(refreshNews, newsHours * 3_600_000).unref();
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5_000).unref();
  });
}
