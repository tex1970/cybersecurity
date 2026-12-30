# Portale cybersecurity

Portale in italiano con news tecniche, vulnerabilità sfruttate, approfondimenti e un’area corsi con login.

| Sezione | Indirizzo | Accesso |
| --- | --- | --- |
| News tecniche da laboratori di ricerca e CERT | `/news/` | aperto |
| Vulnerabilità sfruttate (catalogo KEV di CISA) | `/vulnerabilita/` | aperto |
| Approfondimenti originali | `/approfondimenti/` | aperto |
| Risorse, fonti e metodo | `/risorse/`, `/fonti/` | aperto |
| Corsi: lezioni, video, presentazioni, laboratori | `/corsi/` | programma aperto, contenuti con account |

## Metterlo online

Servono un server con Docker, un dominio che punta al server e le porte 80 e 443 libere.

```sh
cp .env.example .env        # scrivi il tuo dominio in DOMINIO
docker compose up -d --build
docker compose exec portale node scripts/utenti.mjs invito
```

L’ultimo comando stampa un link di iscrizione: vale una volta sola e per 7 giorni. Caddy ottiene e rinnova da solo il certificato HTTPS.

Per aggiornare: `git pull && docker compose up -d --build`.

## Provarlo sul proprio computer

Serve Node 22.23.4 o successivo.

```sh
npm ci
npm run build
npm start                   # http://localhost:4321
npm run utenti -- invito
```

`npm run dev` ricarica le pagine a ogni modifica, ma non aggiorna le news: per farlo una volta usa `npm run news`.

## Iscritti

L’iscrizione è solo su invito. I comandi, da usare con `docker compose exec portale` davanti:

```sh
node scripts/utenti.mjs invito             # link di iscrizione
node scripts/utenti.mjs reimposta EMAIL    # link per scegliere una nuova password, vale un giorno
node scripts/utenti.mjs elenco
node scripts/utenti.mjs elimina EMAIL
```

Il portale non invia email: i link li mandi tu.

## News

Il server legge le fonti all’avvio e poi ogni 6 ore (`NEWS_OGNI_ORE`, 0 per disattivare).

- Fonti e temi: `news/sources.mjs`.
- Regole del filtro tecnico: `news/score.mjs`.
- Il workflow **Fonti news** prova ogni settimana tutte le fonti e aggiorna `data/seed`, i dati con cui parte una nuova installazione.

Se una fonte non risponde, gli articoli già raccolti restano e la pagina `/fonti/` lo segnala.

## Aggiungere contenuti

**Approfondimento:** un file Markdown in `src/content/approfondimenti/`.

**Lezione:** in `src/content/corsi/CORSO/` crea `nome.md` e aggiungi `nome` a `corso.yaml`. Accanto puoi mettere:

- `nome.slide.yaml`, la presentazione. Ogni `note` è il testo per chi presenta e la voce del video.
- `nome.lab.yaml`, il laboratorio, con i file `.log` da analizzare. In `verifica` scrivi il comando che porta alla risposta: i test controllano che sia vero.
- `media/CORSO/nome.mp4` e `nome.vtt`, il video e i sottotitoli. Puoi registrarli tu, oppure generarli dalla presentazione con `node scripts/corsi/genera-video.mjs CORSO/nome` (voce sintetica).

Il piano dei corsi è in `src/percorsi.ts`. Nome del sito e menu sono in `src/site.ts`.

## Dati e sicurezza

- Tutto ciò che va salvato nel backup sta nel volume `dati`: `portale.db` contiene iscritti e progressi.
- Password con scrypt (128 MB per verifica), sessioni e inviti salvati solo come hash, 8 tentativi di accesso ogni 15 minuti per indirizzo e account.
- La CSP vieta script e stili scritti nelle pagine. Dai feed arriva solo testo, mai HTML.
- Video e file dei laboratori passano dal controllo di accesso. **Finché il repository è pubblico, però, chiunque può leggerli da GitHub**, risposte dei laboratori comprese.

## Test

```sh
npm test          # raccolta news, account, laboratori
npm run check     # tipi
```
