---
titolo: Nel 2026 la scadenza normale per una falla sfruttata è diventata tre giorni
sommario: Dopo la direttiva BOD 26-04 di giugno, otto vulnerabilità KEV su dieci vanno corrette entro tre giorni. Abbiamo contato tutte le voci dell’anno per capire quali e perché.
data: 2026-12-30
---

Il catalogo KEV (Known Exploited Vulnerabilities) di CISA elenca le vulnerabilità per cui esistono prove di sfruttamento. Dal 1° gennaio al 30 dicembre 2026 ne sono entrate 398. Per 245 di queste, il 62%, la scadenza era di tre giorni o meno.

La media dell’anno nasconde però un salto netto.

| Periodo | Voci aggiunte | Con scadenza entro 3 giorni |
| --- | --- | --- |
| 1° gennaio – 9 giugno | 133 | 33 (25%) |
| 10 giugno – 30 dicembre | 265 | 212 (80%) |

## Che cosa è cambiato a giugno

Il 10 giugno 2026 CISA ha pubblicato la direttiva BOD 26-04, che sostituisce la BOD 19-02 e la BOD 22-01. Obbliga solo le agenzie civili federali degli Stati Uniti, ma il catalogo è usato come riferimento anche altrove.

Secondo le analisi di [Tenable](https://www.tenable.com/blog/cisa-bod-26-04-FAQ-vulnerability-remediation-impact) e [Rapid7](https://rapid7.com/blog/post/it-racing-the-three-day-clock-cisa-bod-26-04), la priorità dipende ora da quattro domande con risposta sì o no:

1. Il sistema è raggiungibile da Internet?
2. La vulnerabilità è nel catalogo KEV?
3. Lo sfruttamento si può automatizzare?
4. L’attaccante ottiene il controllo totale del sistema?

Una falla presente nel KEV che dà il controllo totale va corretta in tre giorni, e nello stesso tempo bisogna verificare se il sistema è già stato compromesso. Gran parte delle altre voci del KEV ha 14 giorni. Le falle che non rispondono a nessuno dei criteri possono aspettare il normale aggiornamento.

## Correggere non basta più

La novità più utile per chi difende è la verifica di compromissione, che nel catalogo compare nel campo `forensicTriage`. Dal 25 giugno, quando il campo compare con valore positivo per la prima volta, sono entrate 255 voci: 172 richiedono la verifica, cioè due su tre. Tutte e 172 hanno la scadenza di tre giorni.

Il ragionamento è semplice. Se una falla è sfruttata e dà il controllo della macchina, l’aggiornamento chiude la porta ma non dice chi è già entrato. Prima di aggiornare conviene quindi:

- conservare i log del servizio esposto e copiarli fuori dalla macchina;
- cercare account, chiavi SSH, attività pianificate e file web creati di recente;
- controllare le connessioni in uscita del servizio, soprattutto verso indirizzi mai visti;
- cambiare le credenziali che il servizio custodiva, se resta un dubbio.

## Che tipo di falle sono

Raggruppando le debolezze CWE delle 398 voci emergono due famiglie. Le iniezioni di comandi, codice o SQL e la deserializzazione di dati non fidati (CWE-77, 78, 89, 94 e 502) riguardano 86 voci. I difetti di autenticazione e autorizzazione (CWE-287, 288, 290, 306, 862, 863 e 1390) ne riguardano 68. Le corruzioni di memoria più comuni si fermano a 48.

In pratica, molte delle falle sfruttate non richiedono exploit sofisticati: basta raggiungere il servizio. Togliere da Internet le console di amministrazione resta una delle difese più efficaci. Con la nuova direttiva può anche allungare i tempi concessi, ma non per le voci del KEV che danno il controllo totale.

C’è infine il debito vecchio: 62 voci del 2026 riguardano CVE assegnate nel 2024 o prima, alcune del 2008.

## Come usare questi dati

- Tieni un inventario di ciò che è esposto su Internet: senza, la prima delle quattro domande non ha risposta.
- Confronta ogni giorno le nuove voci KEV con l’inventario. La pagina [Vulnerabilità sfruttate](/vulnerabilita/) si può filtrare per produttore.
- Prepara prima la procedura di verifica: in tre giorni non c’è tempo per scriverla.

## Metodo e limiti

I conteggi vengono dal [file JSON del catalogo](https://github.com/cisagov/kev-data), versione 2026.12.30. La scadenza è la differenza in giorni tra `dueDate` e `dateAdded`. Una voce può avere più CWE, quindi le famiglie possono sovrapporsi. Il testo della direttiva è descritto attraverso le due analisi citate, non attraverso l’originale. Un numero maggiore di voci non prova da solo un aumento degli attacchi: può dipendere anche da come CISA raccoglie le segnalazioni.
