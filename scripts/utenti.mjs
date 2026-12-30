// Gestione degli iscritti da riga di comando.
//   node scripts/utenti.mjs invito            crea un link di iscrizione valido 7 giorni
//   node scripts/utenti.mjs reimposta EMAIL   crea un link per scegliere una nuova password (1 giorno)
//   node scripts/utenti.mjs elenco            mostra gli iscritti
//   node scripts/utenti.mjs elimina EMAIL     elimina un account e i suoi progressi
import { createCode, normalizeEmail } from '../src/lib/auth/accounts.js';
import { getDb } from '../src/lib/auth/db.js';

const [command, email = ''] = process.argv.slice(2);
const base = (process.env.INDIRIZZO_PUBBLICO ?? 'http://localhost:4321').replace(/\/$/, '');
const db = getDb();
const find = () => {
  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(normalizeEmail(email));
  if (!user) {
    console.error('Nessun iscritto con questo indirizzo.');
    process.exit(1);
  }
  return user;
};

switch (command) {
  case 'invito':
    // Il codice sta dopo il cancelletto: il browser non lo invia al server e non finisce nei log.
    console.log(`${base}/registrati/#${createCode(db, 'invite')}`);
    break;
  case 'reimposta':
    console.log(`${base}/nuova-password/#${createCode(db, 'reset', { userId: find().id, days: 1 })}`);
    break;
  case 'elenco':
    for (const user of db.prepare('SELECT email, name, created FROM users ORDER BY created').all()) {
      console.log(`${new Date(user.created).toISOString().slice(0, 10)}  ${user.email}  ${user.name}`);
    }
    break;
  case 'elimina':
    db.prepare('DELETE FROM users WHERE id = ?').run(find().id);
    console.log('Account eliminato.');
    break;
  default:
    console.log('Comandi: invito | reimposta EMAIL | elenco | elimina EMAIL');
    process.exitCode = 1;
}
