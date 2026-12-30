import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as accounts from '../accounts.js';
import { openDb } from '../db.js';

const DAY = 86_400_000;
const good = { email: 'Ada@Example.org ', name: ' Ada  L. ', password: 'cavallo batteria graffetta' };
async function withUser() {
  const db = openDb(':memory:');
  const { user } = await accounts.register(db, { ...good, code: accounts.createCode(db, 'invite') });
  return { db, user };
}

test('un invito vale una volta sola', async () => {
  const db = openDb(':memory:');
  const code = accounts.createCode(db, 'invite');
  assert.deepEqual((await accounts.register(db, { ...good, code })).user.name, 'Ada L.');
  assert.match((await accounts.register(db, { ...good, email: 'altro@example.org', code })).error, /non è valido/);
});

test('due iscrizioni contemporanee con lo stesso invito: ne passa una', async () => {
  const db = openDb(':memory:');
  const code = accounts.createCode(db, 'invite');
  const results = await Promise.all(['a@example.org', 'b@example.org'].map((email) => accounts.register(db, { ...good, email, code })));
  assert.equal(results.filter((r) => r.user).length, 1);
});

test('un’email già usata non consuma l’invito', async () => {
  const { db } = await withUser();
  const code = accounts.createCode(db, 'invite');
  assert.ok((await accounts.register(db, { ...good, code })).error);
  assert.ok(accounts.findCode(db, 'invite', code));
});

test('inviti scaduti, falsi o di altro tipo sono rifiutati', async () => {
  const { db, user } = await withUser();
  const old = accounts.createCode(db, 'invite', {}, Date.now() - 8 * DAY);
  const reset = accounts.createCode(db, 'reset', { userId: user.id });
  for (const code of [old, reset, '', 'x']) {
    assert.ok((await accounts.register(db, { ...good, email: 'n@example.org', code })).error);
  }
});

test('accesso: giusto, sbagliato e inesistente', async () => {
  const { db } = await withUser();
  assert.ok((await accounts.login(db, 'ADA@example.org', good.password, '1')).user);
  const wrong = await accounts.login(db, 'ada@example.org', 'sbagliata sbagliata', '1');
  const missing = await accounts.login(db, 'nessuno@example.org', 'sbagliata sbagliata', '1');
  assert.deepEqual(wrong, missing);
});

test('dopo otto errori l’accesso si ferma anche con la password giusta, poi riprende', async () => {
  const { db } = await withUser();
  const now = Date.now();
  // Riempie il contatore senza ripetere otto derivazioni costose.
  const key = (await import('node:crypto')).createHash('sha256').update('ada@example.org').digest('hex');
  for (let i = 0; i < 8; i += 1) accounts.tooMany(db, `login:9:${key}`, 8, 900_000, now);
  assert.match((await accounts.login(db, good.email, good.password, '9', now)).error, /Troppi tentativi/);
  assert.ok((await accounts.login(db, good.email, good.password, '8', now)).user, 'un altro indirizzo non è bloccato');
  assert.ok((await accounts.login(db, good.email, good.password, '9', now + 16 * 60_000)).user);
});

test('sessione: valida, chiusa, inattiva e scaduta', async () => {
  const { db, user } = await withUser();
  const now = Date.now();
  const token = accounts.createSession(db, user.id, now);
  assert.equal(accounts.readSession(db, token, now).id, user.id);
  assert.equal(accounts.readSession(db, `${token}x`, now), null);
  assert.equal(accounts.readSession(db, token, now + 8 * DAY), null, 'inattiva da più di 7 giorni');
  let t = now;
  for (let day = 0; day < 29; day += 5) assert.ok(accounts.readSession(db, token, (t = now + day * DAY)));
  assert.equal(accounts.readSession(db, token, now + 31 * DAY), null, 'oltre 30 giorni anche se usata');
  const other = accounts.createSession(db, user.id, t);
  accounts.endSession(db, other);
  assert.equal(accounts.readSession(db, other, t), null);
});

test('nel database non ci sono password, token o codici in chiaro', async () => {
  const { db, user } = await withUser();
  const token = accounts.createSession(db, user.id);
  const code = accounts.createCode(db, 'invite');
  const dump = JSON.stringify(['users', 'sessions', 'codes'].map((t) => db.prepare(`SELECT * FROM ${t}`).all()));
  for (const secret of [good.password, token, code]) assert.ok(!dump.includes(secret));
});

test('la nuova password chiude tutte le sessioni', async () => {
  const { db, user } = await withUser();
  const token = accounts.createSession(db, user.id);
  const code = accounts.createCode(db, 'reset', { userId: user.id, days: 1 });
  assert.deepEqual(await accounts.resetPassword(db, { code, password: 'una frase del tutto nuova' }), { ok: true });
  assert.equal(accounts.readSession(db, token), null);
  assert.ok((await accounts.login(db, good.email, 'una frase del tutto nuova', '1')).user);
  assert.ok((await accounts.resetPassword(db, { code, password: 'terza frase ancora diversa' })).error);
});

test('regole per la password', () => {
  assert.ok(accounts.checkPassword('corta', 'ada@example.org'));
  assert.ok(accounts.checkPassword('aaaaaaaaaaaaaaaa', 'ada@example.org'));
  assert.ok(accounts.checkPassword('stefania-2026-ok', 'stefania@example.org'));
  assert.equal(accounts.checkPassword(good.password, 'ada@example.org'), null);
});
