// Trasforma le presentazioni in video: ogni nota diventa una frase parlata e fa comparire un punto.
//   node scripts/corsi/genera-video.mjs [corso/lezione ...]
// Servono: npm run build già eseguito, Playwright con Chromium, ffmpeg e pico2wave (libttspico-utils).
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import YAML from 'yaml';

const exec = promisify(execFile);
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = 'src/content/corsi';
const PAUSE = 0.55;
const FPS = 12;

// La voce italiana legge male i termini inglesi: qui si scrive come vanno pronunciati.
const SPOKEN = [
  [/password spraying/gi, 'pàssuord sprèing'], [/spraying/gi, 'sprèing'],
  [/credential stuffing/gi, 'credènscial stàffing'], [/stuffing/gi, 'stàffing'],
  [/failed password/gi, 'fèild pàssuord'], [/passkey/gi, 'pàsschi'], [/password/gi, 'pàssuord'],
  [/invalid user/gi, 'invàlid iùser'], [/new user/gi, 'niù iùser'], [/\baccepted\b/gi, 'accèpted'],
  [/\bphishing\b/gi, 'fìscing'], [/\bbcrypt\b/gi, 'bi cript'], [/\bscrypt\b/gi, 'es cript'],
  [/\bArgon2id\b/gi, 'argon due i di'], [/\bMD5\b/g, 'emme di cinque'], [/\bSHA 256\b/g, 'scià duecentocinquantasei'],
  [/\broot\b/gi, 'rut'], [/\buniq\b/gi, 'iunìc'], [/\bsort\b/gi, 'sort'], [/\bsudo\b/gi, 'sùdo'],
  [/\bserver\b/gi, 'sèrver'], [/\bLinux\b/g, 'lìnux'], [/\bemail\b/gi, 'imèil'], [/\baccount\b/gi, 'accàunt'], [/\bonline\b/gi, 'onlàin'],
];
const spoken = (text) => SPOKEN.reduce((t, [from, to]) => t.replace(from, to), text);

const clock = (seconds) => {
  const ms = Math.round(seconds * 1000);
  const two = (n) => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, '0')}`;
};

/** Divide una nota in sottotitoli di una o due righe, con durata proporzionale al testo. */
function captions(text, start, duration) {
  const parts = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g).flatMap((sentence) => {
    const clean = sentence.trim();
    if (clean.length <= 84) return [clean];
    const middle = [...clean.matchAll(/,? /g)].map((m) => m.index + m[0].length);
    const cut = middle.reduce((best, i) => (Math.abs(i - clean.length / 2) < Math.abs(best - clean.length / 2) ? i : best), middle[0]);
    return [clean.slice(0, cut).trim(), clean.slice(cut).trim()];
  }).filter(Boolean);
  const total = parts.reduce((n, p) => n + p.length, 0);
  let t = start;
  return parts.map((part) => {
    const from = t;
    t += (duration * part.length) / total;
    return `${clock(from)} --> ${clock(t)}\n${part}\n`;
  });
}

async function render(page, id, url) {
  const deck = YAML.parse(await readFile(path.join(ROOT, `${id}.slide.yaml`), 'utf8'));
  const work = await mkdtemp(path.join(tmpdir(), 'video-'));
  await page.goto(`${url}/corsi/${id}/presentazione/`);
  await page.evaluate(() => document.fonts.ready);
  // In video si vede solo la slide, a tutto schermo.
  await page.evaluate(() => {
    for (const selector of ['.top', '.piede', '.comandi', '.deck > p', '.note', '.salta']) {
      for (const node of document.querySelectorAll(selector)) node.remove();
    }
    document.querySelector('[data-deck]').classList.remove('attiva-js');
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('.band{padding:0!important}.band>*{max-width:none!important}.palco{gap:0}.palco section{display:none}.palco section.ora{display:block}');
    document.adoptedStyleSheets = [sheet];
  });

  const steps = deck.slide.flatMap((slide, s) => slide.note.map((note, n) => ({ s, n, note, last: n === slide.note.length - 1 })));
  for (const [i, step] of steps.entries()) {
    await page.evaluate(({ s, n, last }) => {
      document.querySelectorAll('[data-slide]').forEach((slide, index) => {
        slide.classList.toggle('ora', index === s);
        slide.querySelectorAll('[data-passo]').forEach((item) =>
          item.classList.toggle('nascosto', !last && Number(item.dataset.passo) > n));
      });
    }, step);
    step.image = path.join(work, `${i}.png`);
    await page.screenshot({ path: step.image });
  }

  let time = 0;
  const vtt = [];
  await Promise.all(steps.map(async (step, i) => {
    step.audio = path.join(work, `${i}.wav`);
    await exec('pico2wave', ['-l', 'it-IT', '-w', step.audio, spoken(step.note)]);
    const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', step.audio]);
    step.duration = Number(stdout);
  }));
  for (const step of steps) {
    vtt.push(...captions(step.note, time, step.duration));
    step.length = Math.ceil((step.duration + (step.last ? PAUSE * 2 : PAUSE)) * FPS) / FPS;
    time += step.length;
  }

  // Un solo passaggio di ffmpeg: immagini e voce restano allineate anche nei video lunghi.
  const inputs = steps.flatMap((step) => ['-loop', '1', '-framerate', String(FPS), '-t', String(step.length), '-i', step.image, '-i', step.audio]);
  const filters = steps.map((step, i) =>
    `[${i * 2}:v]format=yuv420p,setsar=1[v${i}];[${i * 2 + 1}:a]aresample=44100,apad,atrim=0:${step.length},asetpts=N/SR/TB[a${i}]`);
  const joined = `${steps.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${steps.length}:v=1:a=1[v][raw];[raw]highpass=f=80,loudnorm=I=-16:TP=-1.5[a]`;
  const out = path.join('media', `${id}.mp4`);
  await mkdir(path.dirname(out), { recursive: true });
  await exec('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', [...filters, joined].join(';'), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'slow', '-tune', 'stillimage', '-crf', '24', '-g', String(FPS * 10), '-c:a', 'aac', '-b:a', '96k', '-ar', '44100', '-movflags', '+faststart', out],
  { maxBuffer: 1e7 });
  await writeFile(path.join('media', `${id}.vtt`), `WEBVTT\n\n${vtt.join('\n')}`);
  await rm(work, { recursive: true });
  console.log(`${out}: ${Math.floor(time / 60)}:${String(Math.round(time % 60)).padStart(2, '0')}`);
}

// Avvia il portale con un database temporaneo: le presentazioni richiedono l'accesso anche qui.
const data = await mkdtemp(path.join(tmpdir(), 'dati-'));
Object.assign(process.env, { DATA_DIR: data, PORT: '4399', HOST: '127.0.0.1', NEWS_OGNI_ORE: '0' });
await import('../../server.mjs');
const { getDb } = await import('../../src/lib/auth/db.js');
const { createCode, createSession, register } = await import('../../src/lib/auth/accounts.js');
const db = getDb();
const { user } = await register(db, { code: createCode(db, 'invite'), email: 'regia@localhost.test', name: 'Video', password: 'solo per generare i video' });

let ids = process.argv.slice(2);
if (!ids.length) {
  const files = await readdir(ROOT, { recursive: true });
  ids = files.filter((f) => f.endsWith('.slide.yaml')).map((f) => f.slice(0, -'.slide.yaml'.length));
}
const browser = await chromium.launch();
const url = 'http://localhost:4399';
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
  await context.addCookies([{ name: '__Host-sessione', value: createSession(db, user.id), url: 'https://localhost:4399', secure: true, httpOnly: true }]);
  await Promise.all(ids.map(async (id) => render(await context.newPage(), id, url)));
} finally {
  await browser.close();
  await rm(data, { recursive: true });
}
process.exit(0);
