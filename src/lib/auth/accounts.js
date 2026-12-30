// Account, sessioni e inviti. Nel database non finiscono mai segreti utilizzabili:
// le password sono derivate con scrypt, i token di sessione e i codici sono salvati come hash.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const MINUTE = 60_000;
const DAY = 86_400_000;
// Parametri consigliati da OWASP per scrypt: 128 MB di memoria per ogni verifica.
const COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
const SESSION_IDLE = 7 * DAY;
const SESSION_MAX = 30 * DAY;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
export const normalizeEmail = (email) => email.trim().toLowerCase();

// Ogni verifica occupa molta memoria: oltre due insieme si aspetta il proprio turno.
let active = 0;
const queue = [];
async function limited(task) {
  if (active >= 2) await new Promise((resolve) => queue.push(resolve));
  else active += 1;
  try {
    return await task();
  } finally {
    const next = queue.shift();
    if (next) next();
    else active -= 1;
  }
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await limited(() => derive(password.normalize('NFKC'), salt, 32, COST));
  return `scrypt$${COST.N}$${COST.r}$${COST.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [, N, r, p, salt, key] = stored.split('$');
  const expected = Buffer.from(key, 'base64');
  const actual = await limited(() =>
    derive(password.normalize('NFKC'), Buffer.from(salt, 'base64'), expected.length, { N: +N, r: +r, p: +p, maxmem: COST.maxmem }),
  );
  return timingSafeEqual(actual, expected);
}

export function checkPassword(password, email) {
  if (password.length < PASSWORD_MIN) return `La password deve avere almeno ${PASSWORD_MIN} caratteri.`;
  if (password.length > PASSWORD_MAX) return `La password può avere al massimo ${PASSWORD_MAX} caratteri.`;
  if (new Set(password).size < 5) return 'La password ripete troppo gli stessi caratteri.';
  const local = email.split('@')[0];
  if (local.length > 3 && password.toLowerCase().includes(local)) return 'La password non deve contenere il tuo indirizzo email.';
  return null;
}

// --- Limite ai tentativi -------------------------------------------------------------

/** Registra un tentativo e dice se il limite è superato. */
export function tooMany(db, key, max, windowMs, now = Date.now()) {
  db.prepare('DELETE FROM attempts WHERE at < ?').run(now - DAY);
  const { n } = db.prepare('SELECT count(*) AS n FROM attempts WHERE key = ? AND at > ?').get(key, now - windowMs);
  if (n >= max) return true;
  db.prepare('INSERT INTO attempts (key, at) VALUES (?, ?)').run(key, now);
  return false;
}

// --- Accesso -------------------------------------------------------------------------

let decoy;

/**
 * Restituisce { user } oppure { error }. Il messaggio e il tempo di risposta sono gli stessi
 * per account inesistente e password sbagliata, così non si scopre chi è iscritto.
 */
export async function login(db, email, password, ip, now = Date.now()) {
  const address = normalizeEmail(email);
  if (tooMany(db, `ip:${ip}`, 30, 15 * MINUTE, now) || tooMany(db, `login:${ip}:${sha256(address)}`, 8, 15 * MINUTE, now)) {
    return { error: 'Troppi tentativi. Riprova fra 15 minuti.' };
  }
  decoy ??= await hashPassword(newToken());
  const user = db.prepare('SELECT id, name, password FROM users WHERE email = ?').get(address);
  const valid = password.length <= PASSWORD_MAX && (await verifyPassword(password, user?.password ?? decoy));
  if (!user || !valid) return { error: 'Email o password non corrette.' };
  db.prepare('DELETE FROM attempts WHERE key = ?').run(`login:${ip}:${sha256(address)}`);
  return { user: { id: user.id, name: user.name } };
}

export function createSession(db, userId, now = Date.now()) {
  const token = newToken();
  db.prepare('DELETE FROM sessions WHERE seen < ? OR created < ?').run(now - SESSION_IDLE, now - SESSION_MAX);
  db.prepare('INSERT INTO sessions (token, user_id, created, seen) VALUES (?, ?, ?, ?)').run(sha256(token), userId, now, now);
  return token;
}

export function readSession(db, token, now = Date.now()) {
  if (!token) return null;
  const row = db
    .prepare(`SELECT s.token, s.seen, u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id
              WHERE s.token = ? AND s.seen > ? AND s.created > ?`)
    .get(sha256(token), now - SESSION_IDLE, now - SESSION_MAX);
  if (!row) return null;
  if (now - row.seen > 10 * MINUTE) db.prepare('UPDATE sessions SET seen = ? WHERE token = ?').run(now, row.token);
  return { id: row.id, name: row.name };
}

export const endSession = (db, token) => db.prepare('DELETE FROM sessions WHERE token = ?').run(sha256(token));

// --- Inviti e reimpostazione della password ------------------------------------------

export function createCode(db, kind, { userId = null, days = 7 } = {}, now = Date.now()) {
  const code = newToken();
  db.prepare('INSERT INTO codes (code, kind, user_id, expires) VALUES (?, ?, ?, ?)').run(sha256(code), kind, userId, now + days * DAY);
  return code;
}

export const findCode = (db, kind, code, now = Date.now()) =>
  db.prepare('SELECT user_id FROM codes WHERE code = ? AND kind = ? AND expires > ?').get(sha256(code), kind, now) ?? null;

/** Usa il codice una volta sola: la cancellazione e la modifica avvengono insieme o per niente. */
function consume(db, kind, code, now, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('DELETE FROM codes WHERE code = ? AND kind = ? AND expires > ? RETURNING user_id').get(sha256(code), kind, now);
    if (!row) {
      db.exec('ROLLBACK');
      return { error: 'Il link non è valido o è scaduto. Chiedine uno nuovo.' };
    }
    const result = action(row);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    if (String(error.message).includes('UNIQUE')) return { error: 'Non è stato possibile creare l’account con questi dati.' };
    throw error;
  }
}

export async function register(db, { code, email, name, password }, now = Date.now()) {
  const address = normalizeEmail(email);
  const fullName = name.trim().replace(/\s+/g, ' ');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) return { error: 'Controlla l’indirizzo email.' };
  if (!fullName || fullName.length > 80) return { error: 'Scrivi il tuo nome, al massimo 80 caratteri.' };
  const problem = checkPassword(password, address);
  if (problem) return { error: problem };
  if (!findCode(db, 'invite', code, now)) return { error: 'Il link non è valido o è scaduto. Chiedine uno nuovo.' };
  const hash = await hashPassword(password);
  return consume(db, 'invite', code, now, () => {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO users (email, name, password, created) VALUES (?, ?, ?, ?)')
      .run(address, fullName, hash, now);
    return { user: { id: Number(lastInsertRowid), name: fullName } };
  });
}

export async function resetPassword(db, { code, password }, now = Date.now()) {
  const found = findCode(db, 'reset', code, now);
  if (!found) return { error: 'Il link non è valido o è scaduto. Chiedine uno nuovo.' };
  const { email } = db.prepare('SELECT email FROM users WHERE id = ?').get(found.user_id);
  const problem = checkPassword(password, email);
  if (problem) return { error: problem };
  const hash = await hashPassword(password);
  return consume(db, 'reset', code, now, ({ user_id }) => {
    db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, user_id);
    // Chi avesse rubato una sessione la perde insieme alla vecchia password.
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user_id);
    return { ok: true };
  });
}

// --- Avanzamento nei corsi -----------------------------------------------------------

export const setDone = (db, userId, lesson, item, now = Date.now()) =>
  db.prepare('INSERT OR IGNORE INTO progress (user_id, lesson, item, done) VALUES (?, ?, ?, ?)').run(userId, lesson, item, now);

export const getDone = (db, userId) =>
  new Set(db.prepare('SELECT lesson, item FROM progress WHERE user_id = ?').all(userId).map((row) => `${row.lesson}#${row.item}`));
