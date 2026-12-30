// Il piano dei corsi. Le certificazioni servono a scegliere i temi: i contenuti sono originali.
// Pesi e nomi dei domini verificati il 30 dicembre 2026 sui siti di ISACA e GIAC;
// per CompTIA su guide pubbliche alle nuove versioni degli esami.
export interface Percorso {
  corso?: string;
  titolo: string;
  sommario: string;
  esami: { nome: string; temi: string }[];
}

export const percorsi: Percorso[] = [
  {
    corso: 'fondamenti',
    titolo: 'Fondamenti di cybersecurity',
    sommario: 'Minacce, architetture sicure, crittografia, sistemi e operazioni di base.',
    esami: [
      { nome: 'CompTIA Security+ (SY0-801)', temi: 'concetti generali 16%, minacce e attacchi 24%, architettura 19%, operazioni 27%, gestione del programma 14%' },
      { nome: 'GIAC GSEC (SANS SEC401)', temi: 'accessi e password, crittografia, reti, Linux, Windows, log e SIEM' },
    ],
  },
  {
    titolo: 'Analisi e risposta agli incidenti',
    sommario: 'Lavorare in un SOC: rilevare, indagare, contenere e raccontare un incidente.',
    esami: [
      { nome: 'CompTIA CySA+ (CS0-004)', temi: 'operazioni 34%, gestione delle vulnerabilità 26%, risposta agli incidenti 24%, comunicazione 16%' },
      { nome: 'GIAC GCIH (SANS SEC504)', temi: 'indagini su rete e log, tecniche di attacco, malware, credenziali nel cloud' },
    ],
  },
  {
    titolo: 'Penetration test',
    sommario: 'Dall’incarico al rapporto finale, su applicazioni web, reti e Active Directory.',
    esami: [
      { nome: 'CompTIA PenTest+ (PT0-003)', temi: 'gestione dell’incarico, ricognizione, analisi delle vulnerabilità, attacchi, attività successive' },
      { nome: 'GIAC GPEN (SANS SEC560)', temi: 'test di intrusione su reti e ambienti aziendali' },
    ],
  },
  {
    titolo: 'Governo del rischio e audit',
    sommario: 'Per chi guida la sicurezza o la verifica: rischio, controlli, norme e continuità.',
    esami: [
      { nome: 'ISACA CISM', temi: 'governo 18%, rischio 20%, programma di sicurezza 33%, incidenti 29%' },
      { nome: 'ISACA CISA', temi: 'audit 18%, governo IT 18%, acquisizione e sviluppo 12%, esercizio e resilienza 26%, protezione delle informazioni 26%' },
    ],
  },
];
