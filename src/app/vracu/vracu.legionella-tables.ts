import type { AnalyticalBandId, AnalyticalTableId } from './vracu.types';

/**
 * Tabelle di intervento delle «Linee guida per la prevenzione ed il controllo della legionellosi»
 * (Accordo Stato-Regioni del 7 maggio 2015), riportate nella relazione come riferimento normativo.
 * Il testo segue la fonte (Tab. 6 pag. 36, Tab. 7 pag. 37, Tab. 8 pag. 39, Tab. 11 pag. 47),
 * con i soli refusi tipografici corretti.
 */
export interface LegionellaReferenceTable {
  title: string;
  rows: { band: AnalyticalBandId; range: string; action: string }[];
}

const REVIEW = 'una revisione della valutazione del rischio, per identificare le necessarie ulteriori misure correttive';
const PRACTICES = 'dopo aver verificato che le correnti pratiche di controllo del rischio siano correttamente applicate';
const SAME_TAPS = 'almeno dagli stessi erogatori risultati positivi';

const BAND_1001_10000 = (threshold: number, extra = '', resampleAfterFix = true) => [
  'In assenza di casi:',
  `· se meno del ${threshold}% dei campioni prelevati risulta positivo, l’impianto idrico deve essere ricampionato, ${SAME_TAPS}, ${PRACTICES}. Se il risultato viene confermato, si deve effettuare ${REVIEW}.${resampleAfterFix ? ' L’impianto idrico deve essere ricampionato dopo l’applicazione delle misure correttive.' : ''}`.replace(/\.$/, ';'),
  `· se oltre il ${threshold}% dei campioni prelevati risulta positivo, è necessaria la disinfezione dell’impianto e deve essere effettuata ${REVIEW}. L’impianto idrico deve essere ricampionato, ${SAME_TAPS}.`,
  ...(extra ? [extra] : []),
  'In presenza di casi:',
  `a prescindere dal numero di campioni positivi, è necessario effettuare la disinfezione dell’impianto e ${REVIEW}. L’impianto idrico deve essere ricampionato dopo la disinfezione, ${SAME_TAPS}.`
].join('\n');

const OVER_10000 = `Sia in presenza che in assenza di casi, l’impianto deve essere sottoposto a una disinfezione (sostituendo i terminali positivi) e a ${REVIEW}. L’impianto idrico deve essere ricampionato, ${SAME_TAPS}.`;

export const LEGIONELLA_REFERENCE_TABLES: Partial<Record<AnalyticalTableId, LegionellaReferenceTable>> = {
  TABELLA_6: {
    title: 'Linee guida 2015 · Tabella 6 · Tipi di intervento indicati per concentrazione di Legionella (UFC/L) negli impianti idrici a rischio legionellosi esercitati in tutti i siti',
    rows: [
      { band: 'SINO_100', range: 'Sino a 100', action: 'Verificare che le correnti pratiche di controllo del rischio siano correttamente applicate.' },
      { band: 'TRA_101_1000', range: 'Tra 101 e 1.000', action: [
        'In assenza di casi:',
        'verificare che la struttura abbia effettuato una valutazione del rischio e che le misure di controllo elencate nelle Linee guida siano correttamente applicate.',
        'In presenza di casi:',
        'verificare che siano in atto le misure di controllo elencate nelle Linee guida, sottoporre a revisione la specifica valutazione del rischio ed effettuare una disinfezione dell’impianto.'
      ].join('\n') },
      { band: 'TRA_1001_10000', range: 'Tra 1.001 e 10.000', action: BAND_1001_10000(20) },
      { band: 'OLTRE_10000', range: 'Superiore a 10.000', action: OVER_10000 }
    ]
  },
  TABELLA_7: {
    title: 'Linee guida 2015 · Tabella 7 · Tipi di intervento indicati per concentrazioni di Legionella (UFC/L) negli impianti di raffreddamento a torri evaporative o a condensatori evaporativi',
    rows: [
      { band: 'SINO_1000', range: 'Sino a 1.000', action: 'Verificare che le correnti pratiche di controllo del rischio siano correttamente applicate.' },
      { band: 'TRA_1001_10000', range: 'Tra 1.001 e 10.000', action: `L’impianto idrico deve essere ricampionato, ${PRACTICES} e dopo aver incrementato il dosaggio di un biocida appropriato. Se il risultato viene confermato, si deve effettuare una revisione della valutazione del rischio per identificare le necessarie ulteriori misure correttive.` },
      { band: 'TRA_10001_100000', range: 'Tra 10.000 e 100.000', action: 'Effettuare una disinfezione con un biocida appropriato e la revisione della valutazione del rischio, per identificare le necessarie ulteriori misure correttive, quale l’eventuale pulizia meccanica del bacino dell’impianto a supporto della disinfezione.' },
      { band: 'OLTRE_100000', range: 'Maggiore di 100.000', action: 'Fermare l’impianto, effettuare una disinfezione con un biocida appropriato e la revisione della valutazione del rischio, per identificare le necessarie ulteriori misure correttive, quale l’eventuale pulizia meccanica del bacino dell’impianto a supporto della disinfezione. Riavviare l’impianto quando l’esito del campionamento dopo disinfezione torna a livelli < 1.000 UFC/L.' }
    ]
  },
  TABELLA_8: {
    title: 'Linee guida 2015 · Tabella 8 · Tipi di intervento indicati per concentrazioni di Legionella (UFC/L) nelle vasche per idromassaggio',
    rows: [
      { band: 'SINO_100', range: 'Sino a 100', action: 'Verificare che le correnti pratiche di controllo del rischio siano correttamente applicate.' },
      { band: 'TRA_101_1000', range: 'Oltre 100 fino a 1.000', action: `L’impianto idrico deve essere ricampionato, ${PRACTICES}. Drenare l’acqua e riempire di nuovo la vasca. Ripetere il test il giorno successivo e 1-4 settimane più tardi. Se il risultato viene confermato, si deve effettuare una revisione della valutazione del rischio per identificare le necessarie ulteriori misure correttive.` },
      { band: 'OLTRE_1000', range: 'Maggiore di 1.000', action: [
        'Chiudere immediatamente la vasca ed escludere il pubblico dall’area circostante.',
        'Effettuare una clorazione shock con 50 mg/L di cloro per un’ora facendo circolare l’acqua e assicurando che tutte le parti dell’impianto siano disinfettate.',
        'Svuotare, pulire e disinfettare di nuovo con le stesse modalità.',
        'Rivedere la valutazione e il controllo del rischio ed effettuare tutte le misure correttive individuate.',
        'Riempire la vasca e ripetere il campionamento il giorno successivo e 1-4 settimane più tardi.',
        'Tenere chiuso l’impianto fino a che la concentrazione di Legionella torni ad essere < 100 UFC/L e la valutazione del rischio non sia soddisfacente.'
      ].join('\n') }
    ]
  },
  TABELLA_11: {
    title: 'Linee guida 2015 · Tabella 11 · Tipi di intervento indicati per concentrazione di Legionella (UFC/L) negli impianti idrici a rischio legionellosi esercitati in strutture nosocomiali/sanitarie',
    rows: [
      { band: 'SINO_100', range: 'Sino a 100', action: 'Nessuno.' },
      { band: 'TRA_101_1000', range: 'Tra 101 e 1.000', action: [
        'In assenza di casi:',
        `· se meno del 30% dei campioni prelevati risulta positivo, l’impianto idrico deve essere ricampionato, ${SAME_TAPS}, ${PRACTICES}. Se il risultato viene confermato, si deve effettuare ${REVIEW};`,
        `· se oltre il 30% dei campioni prelevati risulta positivo, l’impianto idrico deve essere ricampionato, ${SAME_TAPS}, ${PRACTICES}. Se il risultato viene confermato, si deve effettuare una disinfezione e ${REVIEW}.`,
        'In presenza di casi:',
        'a prescindere dal numero di campioni positivi, effettuare una revisione della valutazione del rischio ed effettuare una disinfezione dell’impianto.'
      ].join('\n') },
      { band: 'TRA_1001_10000', range: 'Tra 1.001 e 10.000', action: BAND_1001_10000(20,
        'Si raccomanda un’aumentata sorveglianza clinica, in particolare per i pazienti a rischio. Evitare l’uso dell’acqua dell’impianto idrico per docce o abluzioni che possano provocare la formazione di aerosol.', false) },
      { band: 'OLTRE_10000', range: 'Superiore a 10.000', action: OVER_10000 }
    ]
  }
};
