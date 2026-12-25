import {
  AlertThresholdsPreferences,
  CorrectiveActionCatalogItem,
  FrPlantConfig,
  InternalNonPriorityClass,
  PriorityClassDef,
  PriorityStructureSubtypeDef,
  Sez7ItemDef,
  Sez9ComponentDef,
  Sez11MatrixRowDef,
  TmvChecklistItemDef
} from './vracu.types';

export const DEFAULT_ALERT_THRESHOLDS: AlertThresholdsPreferences = {
  acsErogazioneMinC: 50,
  acsRicircoloMinC: 50,
  acsAccumuloMinC: 60,
  afsMaxC: 20,
  legionellaOrdinarioUfcL: 1000,
  legionellaCriticoUfcL: 100
};

/**
 * Criteri normativi Piombo (Pb) secondo D.Lgs. 18/2023 (recepimento Direttiva UE 2020/2184),
 * Allegato I, Parte D (sistemi di distribuzione interni, punto d’uso), come integrato e modificato dal D.Lgs. 102/2025.
 * Valore parametrico transitorio: 10 µg/L fino al 12 gennaio 2036.
 * Valore parametrico definitivo: 5 µg/L a decorrere dal 12 gennaio 2036.
 */
export const LEAD_NORMATIVE_CRITERIA = {
  TRANSITIONAL_UNTIL_2036: {
    fonte: 'D.Lgs. 18/2023 (recepimento Direttiva UE 2020/2184), Allegato I, Parte D, integrato dal D.Lgs. 102/2025',
    versione: 'Regime transitorio (fino al 12/01/2036)',
    periodoApplicabilita: 'Valore parametrico transitorio applicabile fino al 12 gennaio 2036; valore definitivo 5 µg/L dal 12 gennaio 2036',
    valoreParametricoUgL: 10,
    valoreTargetFuturoUgL: 5,
    dataFineTransitorioIso: '2036-01-12',
    etichettaLimite: '≤ 10 µg/L (transitorio fino al 12/01/2036)'
  },
  DEFINITIVE_FROM_2036: {
    fonte: 'D.Lgs. 18/2023 (recepimento Direttiva UE 2020/2184), Allegato I, Parte D, integrato dal D.Lgs. 102/2025',
    versione: 'Regime definitivo (dal 12/01/2036)',
    periodoApplicabilita: 'Valore parametrico definitivo applicabile a decorrere dal 12 gennaio 2036',
    valoreParametricoUgL: 5,
    valoreTargetFuturoUgL: 5,
    dataFineTransitorioIso: '2036-01-12',
    etichettaLimite: '≤ 5 µg/L (definitivo dal 12/01/2036)'
  }
} as const;

export const PRIORITY_CLASSES_ALLEGATO_VIII: readonly PriorityClassDef[] = [
  {
    id: 'CLASSE_A',
    shortCode: 'A',
    title: 'Classe A — Strutture sanitarie, socio-sanitarie e socio-assistenziali in regime di ricovero',
    subtext: 'Strutture sanitarie, socio-sanitarie e socio-assistenziali in regime di ricovero.',
    obligation: 'GIDI + PSA del sistema idrico interno + attenzione a piombo e Legionella spp. + team multidisciplinare con Team Leader',
    obblighiApplicabili: [
      'Identificazione del GIDI (Gestore della Distribuzione Idrica Interna).',
      'Piano di Sicurezza dell\'Acqua (PSA) del sistema idrico di distribuzione interno.',
      'Particolare attenzione ai parametri piombo e Legionella spp.',
      'Team multidisciplinare presieduto dal Team Leader.'
    ],
    raccomandazioni: [
      'Integrazione operativa del PSA interno con le procedure di sorveglianza sanitaria e con la valutazione del rischio sito-specifica elaborata dal professionista e dal Team Leader.'
    ],
    riferimentoNormativo: 'D.Lgs. 18/2023, come modificato dal D.Lgs. 102/2025, Allegato VIII — Classe A',
    gidiObbligatorio: true,
    badgeClass: 'bg-red-100 text-red-900 border-red-300'
  },
  {
    id: 'CLASSE_B',
    shortCode: 'B',
    title: 'Classe B — Strutture sanitarie, socio-sanitarie e socio-assistenziali senza regime di ricovero',
    subtext: 'Strutture sanitarie, socio-sanitarie e socio-assistenziali senza regime di ricovero.',
    obligation: 'GIDI + Piano di autocontrollo interno + controllo minimo piombo, Legionella spp. e Legionella pneumophila',
    obblighiApplicabili: [
      'Identificazione del GIDI (Gestore della Distribuzione Idrica Interna).',
      'Piano di autocontrollo degli impianti idrici interni.',
      'Controllo minimo relativo a piombo, Legionella spp. e Legionella pneumophila.'
    ],
    raccomandazioni: [
      'Coordinamento tra GIDI e direzione sanitaria/tecnica per il riesame periodico dei punti di erogazione utilizzati da utenza potenzialmente vulnerabile.'
    ],
    riferimentoNormativo: 'D.Lgs. 18/2023, come modificato dal D.Lgs. 102/2025, Allegato VIII — Classe B',
    gidiObbligatorio: true,
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300'
  },
  {
    id: 'CLASSE_C',
    shortCode: 'C',
    title: 'Classe C — Ricettive alberghiere, campeggi, penitenziari, trasporti, ristorazione e mense',
    subtext: 'Strutture ricettive alberghiere; campeggi; istituti penitenziari; navi; stazioni; aeroporti; ristorazione pubblica e collettiva; mense aziendali pubbliche e private; mense scolastiche.',
    obligation: 'GIDI + Piano di autocontrollo interno + eventuale integrazione DVR/HACCP + controllo minimo piombo, Legionella spp. e Legionella pneumophila',
    obblighiApplicabili: [
      'Identificazione del GIDI (Gestore della Distribuzione Idrica Interna).',
      'Piano di autocontrollo degli impianti idrici interni.',
      'Eventuale integrazione con documenti di valutazione del rischio o HACCP nei casi applicabili.',
      'Controllo minimo relativo a piombo, Legionella spp. e Legionella pneumophila.'
    ],
    raccomandazioni: [
      'Per le strutture stagionali si raccomanda di programmare le verifiche prima della riapertura e di coordinare il piano con gli adempimenti HACCP o DVR applicabili.'
    ],
    riferimentoNormativo: 'D.Lgs. 18/2023, come modificato dal D.Lgs. 102/2025, Allegato VIII — Classe C',
    condizioniParticolari:
      'Gli istituti penitenziari rientrano nella Classe C. La nota dell’Allegato VIII prevede la possibilità di applicare almeno le azioni della Classe D quando quelle della Classe C non risultino sostenibili con mezzi appropriati.',
    gidiObbligatorio: true,
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300'
  },
  {
    id: 'CLASSE_D',
    shortCode: 'D',
    title: 'Classe D — Caserme, istruzione con sport, palestre, benessere/SPA e altre collettive',
    subtext: 'Caserme; istituti di istruzione dotati di strutture sportive; palestre; centri sportivi; centri fitness; centri benessere; SPA e wellness; altre strutture ad uso collettivo, inclusi stabilimenti balneari, grandi parchi acquatici, piscine con giochi e parchi a tema.',
    obligation: 'GIDI + almeno un piano di verifica igienico-sanitaria interno + controllo minimo piombo, Legionella spp. e Legionella pneumophila (autocontrollo come raccomandazione)',
    obblighiApplicabili: [
      'Identificazione del GIDI (Gestore della Distribuzione Idrica Interna).',
      'Almeno un piano di verifica igienico-sanitaria degli impianti idrici interni.',
      'Controllo minimo relativo a piombo, Legionella spp. e Legionella pneumophila.'
    ],
    raccomandazioni: [
      'Piano di autocontrollo degli impianti idrici interni (raccomandazione tecnica, non obbligo generale della Classe D).'
    ],
    riferimentoNormativo: 'D.Lgs. 18/2023, come modificato dal D.Lgs. 102/2025, Allegato VIII — Classe D',
    gidiObbligatorio: true,
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300'
  }
] as const;

export const INTERNAL_NON_PRIORITY_CLASS_DEFS: readonly {
  id: InternalNonPriorityClass;
  title: string;
  subtext: string;
  badgeClass: string;
}[] = [
  {
    id: 'NON_CLASSIFICATO',
    title: 'Stato interno: Non classificato / in attesa di verifica tecnica',
    subtext: 'Stato interno assegnato in attesa di verifica tipologica da parte del professionista (include la migrazione automatica di eventuali sopralluoghi storici con valore legacy non normativo). Non costituisce una classe dell\'Allegato VIII.',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-300'
  },
  {
    id: 'NON_PRIORITARIO',
    title: 'Stato interno: Edificio non prioritario (fuori dalle Classi A–D Allegato VIII)',
    subtext: 'Stato gestionale interno utilizzato quando la tipologia verificata dell\'edificio non rientra nelle classi prioritarie A–D dell\'Allegato VIII. Non costituisce una classe normativa dell\'Allegato VIII.',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300'
  }
] as const;

export const PRIORITY_STRUCTURE_SUBTYPES: readonly PriorityStructureSubtypeDef[] = [
  {
    id: 'sanitaria_con_ricovero',
    label: 'Struttura sanitaria, socio-sanitaria o socio-assistenziale in regime di ricovero (ospedali, cliniche, RSA, hospice)',
    macroTipologiaSuggerita: 'nosocomiale',
    classeProposta: 'CLASSE_A',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe A',
    noteClassificazione: 'La presenza del regime di ricovero colloca la struttura in Classe A, indipendentemente dal numero di posti letto.'
  },
  {
    id: 'sanitaria_senza_ricovero',
    label: 'Struttura sanitaria, socio-sanitaria o socio-assistenziale senza regime di ricovero (poliambulatori, centri diurni, studi)',
    macroTipologiaSuggerita: 'nosocomiale',
    classeProposta: 'CLASSE_B',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe B',
    noteClassificazione: 'Struttura sanitaria/socio-sanitaria priva di degenza/ricovero: inquadramento normativo in Classe B.'
  },
  {
    id: 'ricettiva_alberghiera',
    label: 'Struttura ricettiva alberghiera (hotel, alberghi, residence e strutture ricettive assimilate)',
    macroTipologiaSuggerita: 'recettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'Le strutture ricettive alberghiere rientrano in Classe C (la classe non è determinata dal solo numero di posti letto).'
  },
  {
    id: 'campeggio',
    label: 'Campeggio / villaggio turistico / area ricettiva all\'aperto',
    macroTipologiaSuggerita: 'recettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'I campeggi sono esplicitamente ricompresi nella Classe C dell\'Allegato VIII.'
  },
  {
    id: 'istituto_penitenziario',
    label: 'Istituto penitenziario',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C (con nota applicativa Classe D)',
    noteClassificazione: 'Gli istituti penitenziari sono classificati in Classe C.',
    condizioniParticolari: 'Nota Allegato VIII: per gli istituti penitenziari è contemplata la possibilità di applicare almeno le azioni previste per la Classe D qualora le azioni della Classe C non risultino sostenibili con mezzi appropriati.'
  },
  {
    id: 'nave',
    label: 'Nave / unità navale passeggeri o equipaggio',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'Le navi sono classificate in Classe C ai sensi dell\'Allegato VIII.'
  },
  {
    id: 'stazione',
    label: 'Stazione (ferroviaria, marittima, autostazione ad uso pubblico)',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'Le stazioni sono classificate in Classe C ai sensi dell\'Allegato VIII.'
  },
  {
    id: 'aeroporto',
    label: 'Aeroporto / aerostazione',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'Gli aeroporti sono classificati in Classe C ai sensi dell\'Allegato VIII.'
  },
  {
    id: 'ristorazione_pubblica_collettiva',
    label: 'Ristorazione pubblica e collettiva',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'La ristorazione pubblica e collettiva è classificata in Classe C (con eventuale integrazione DVR/HACCP nei casi applicabili).'
  },
  {
    id: 'mensa_aziendale',
    label: 'Mensa aziendale pubblica o privata',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'Le mense aziendali pubbliche e private rientrano in Classe C (eventuale integrazione DVR/HACCP nei casi applicabili).'
  },
  {
    id: 'mensa_scolastica',
    label: 'Mensa scolastica',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_C',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe C',
    noteClassificazione: 'Le mense scolastiche rientrano in Classe C (eventuale integrazione DVR/HACCP nei casi applicabili).'
  },
  {
    id: 'caserma',
    label: 'Caserma',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_D',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe D',
    noteClassificazione: 'Le caserme rientrano in Classe D ai sensi dell\'Allegato VIII.'
  },
  {
    id: 'istituto_istruzione_sport',
    label: 'Istituto di istruzione dotato di strutture sportive',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_D',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe D',
    noteClassificazione: 'Gli istituti di istruzione dotati di strutture sportive rientrano in Classe D (eventuale mensa scolastica interna va valutata in Classe C).'
  },
  {
    id: 'palestra_centro_sportivo_fitness',
    label: 'Palestra, centro sportivo o centro fitness',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_D',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe D',
    noteClassificazione: 'Palestre, centri sportivi e centri fitness rientrano in Classe D.'
  },
  {
    id: 'centro_benessere_spa',
    label: 'Centro benessere, SPA e wellness / struttura termale collettiva',
    macroTipologiaSuggerita: 'termale',
    classeProposta: 'CLASSE_D',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe D',
    noteClassificazione: 'Centri benessere, SPA e wellness rientrano in Classe D (salvo erogazione di prestazioni sanitarie con o senza ricovero in Classe A/B).'
  },
  {
    id: 'altra_collettiva',
    label: 'Altra struttura ad uso collettivo (incl. stabilimenti balneari, grandi parchi acquatici e piscine con giochi)',
    macroTipologiaSuggerita: 'collettivo',
    classeProposta: 'CLASSE_D',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025, Allegato VIII — Classe D',
    noteClassificazione: 'Altre strutture ad uso collettivo, inclusi stabilimenti balneari, grandi parchi acquatici e piscine con giochi, rientrano in Classe D.'
  },
  {
    id: 'non_prioritario',
    label: 'Edificio / impianto non ricadente nelle tipologie prioritarie dell\'Allegato VIII',
    macroTipologiaSuggerita: 'industriale',
    classeProposta: 'NON_PRIORITARIO',
    riferimentoNormativo: 'D.Lgs. 18/2023 mod. D.Lgs. 102/2025 — Fuori campo Allegato VIII (stato interno)',
    noteClassificazione: 'Edificio non classificabile nelle classi A–D dell\'Allegato VIII (stato gestionale interno NON_PRIORITARIO, non costituisce Classe E).'
  }
] as const;

export const VRACU_SCHEMA = {
  header: {
    title: 'CHECK LIST DI SOPRALLUOGO — VRACU',
    subtitle: 'Raccolta dati per la Valutazione del Rischio per le Acque destinate al Consumo Umano e del rischio legionellosi',
    alignment: 'Impostazione, ordine e codici FR allineati alle Linee Guida Nazionali VRACU',
    references: 'Linee guida per la prevenzione ed il controllo della legionellosi, Accordo Stato-Regioni 7 maggio 2015 e relativo Allegato 12 (rischio Legionella) · Rapporti ISTISAN 22/32, D.Lgs. 23 febbraio 2023 n. 18 e D.Lgs. 19 giugno 2025 n. 102 (sicurezza dell\'acqua destinata al consumo umano, edifici prioritari Allegato VIII e Gestore GIDI). I documenti tecnici si integrano e non si sostituiscono l\'un l\'altro.',
    blocks: [
      {
        title: 'Come si compila',
        text: 'Le sezioni 1-3 raccolgono i dati descrittivi (servono a redigere i capitoli 3 e 5 del VRACU e non concorrono ad alcun punteggio). La sezione 5 contiene i soli fattori di rischio FR dell\'Allegato 12 delle Linee guida 7 maggio 2015: ogni "NO" vale un punto e la somma, calcolata separatamente per ciascun impianto, determina il livello di rischio nella sezione 6. Le sezioni 7 e 8 contengono i rilievi di sopralluogo e le misure di campo: alimentano il capitolo 8 del VRACU — lo stato di fatto di ciascun componente — ma non entrano nel conteggio del livello.'
      },
      {
        title: 'Perché i rilievi non contano nel punteggio',
        text: 'Il livello di rischio si attribuisce con il criterio dell\'Allegato 12, che è tassativo: contarci dentro altre voci renderebbe il risultato non confrontabile con quello di chiunque altro applichi lo stesso allegato. I rilievi delle sezioni 7 e 8 servono a dare al capitolo 8 del VRACU uno stato di fatto verificabile accanto allo stato corretto, e rendere così misurabile la distanza da colmare.'
      },
      {
        title: 'Attenzione alla formulazione in negativo',
        text: 'Diverse domande FR iniziano con "ASSENZA di…". Prima di segnare, rileggere la domanda come "va tutto bene su questo punto?". Se la risposta è sì, è SI. Se i rami morti ci sono, la risposta è NO. La stessa regola vale per i rilievi delle sezioni 7 e 8, tutti formulati in modo che "SI" indichi la condizione conforme.'
      },
      {
        title: 'Le caselle',
        text: 'Ogni ☐ è una casella da barrare; dove compaiono più caselle sulla stessa riga se ne barra una sola, salvo che la voce lo consenta espressamente. Le righe con i trattini sono campi liberi da scrivere. Una casella lasciata in bianco non è una risposta negativa — è una voce non rilevata, e in sede di redazione del VRACU va trattata come tale.'
      },
      {
        title: 'Che cosa significa la colonna "Metodo"',
        text: 'Vista = ispezione a vista diretta. Misura = rilievo strumentale da eseguire in sito (termometro, flussimetro, kit durezza, fotometro per il disinfettante residuo, manometro differenziale). Doc. = verifica documentale, sulla base di registri, schede, rapporti di prova e schemi. Dove il metodo è "Misura", il valore va scritto nella sezione 8: una casella barrata senza il numero non è un rilievo.'
      }
    ]
  },

  priorityClasses: PRIORITY_CLASSES_ALLEGATO_VIII,
  prioritySubtypes: PRIORITY_STRUCTURE_SUBTYPES,
  internalNonPriorityClasses: INTERNAL_NON_PRIORITY_CLASS_DEFS,

  referenceTables: [
    {
      id: 'TABELLA_6',
      title: 'Tabella 6 — Impianti Idrici a Rischio Legionellosi (Siti Civili e Industriali)',
      description: 'LG 2015 pag. 36: fasce ≤ 100, 101–1.000, 1.001–10.000 (<20% / >20% assenza casi), > 10.000 UFC/L. Escluse strutture sanitarie, termali e UTA.'
    },
    {
      id: 'TABELLA_7',
      title: 'Tabella 7 — Torri Evaporative e Condensatori Evaporativi (LG 2015)',
      description: 'LG 2015 pag. 37: fasce ≤ 1.000, 1.001–10.000, > 10.000–100.000, > 100.000 UFC/L (fermo impianto fino a < 1.000 UFC/L; gestione tramite personale qualificato).'
    },
    {
      id: 'TABELLA_8',
      title: 'Tabella 8 — Vasche per Idromassaggio (LG 2015)',
      description: 'LG 2015 pag. 39: fasce ≤ 100, 101–1.000 (svuotamento/ricampionamento), > 1.000 UFC/L (chiusura immediata fino a < 100 UFC/L; gestione qualificata).'
    },
    {
      id: 'TABELLA_11',
      title: 'Tabella 11 — Impianti Idrici in Strutture Nosocomiali / Sanitarie (LG 2015)',
      description: 'LG 2015 pag. 47: fasce ≤ 100, 101–1.000 (soglia 30%), 1.001–10.000 (soglia 20% + divieto aerosol), > 10.000 UFC/L. Esclusi reparti molto critici e parto in acqua.'
    },
    {
      id: 'LIMITE_100_UFCL',
      title: 'Esclusione Tab. 11 — Reparti a Rischio Molto Elevato e Vasche Parto in Acqua',
      description: 'LG 2015 pag. 46: assenza di Legionella inferiore al limite di rilevabilità del metodo analitico normato (< LoD, e comunque sempre < 100 UFC/L).'
    }
  ],

  section4: {
    title: 'SEZIONE 4 · Temperature: valori di riferimento e criteri di rilievo',
    intro: 'Il rilievo delle temperature è la misura più informativa del sopralluogo: da sola alimenta quattro fattori di rischio. I valori si annotano nella sezione 8.1; qui si richiamano il bersaglio e il modo corretto di misurare, perché una temperatura rilevata male produce una risposta FR sbagliata.',
    targets: [
      {
        componente: 'Accumulo ACS (bollitore, boiler)',
        bersaglio: '≥ 60 °C',
        modoRilievo: 'Nel punto più freddo, cioè al fondo, non sulla sonda di regolazione: la stratificazione termica può dare 15 °C di differenza fra la sommità e il fondo. Se non esiste un punto di misura al fondo, dichiararlo: la voce non è verificata.'
      },
      {
        componente: 'Erogatori ACS',
        bersaglio: '≥ 50 °C',
        modoRilievo: 'A regime, dopo scorrimento, annotando il tempo di attesa. Misurare in particolare i punti più distali e più freddi del circuito.'
      },
      {
        componente: 'Base di ogni colonna di ricircolo ACS',
        bersaglio: '≥ 50 °C',
        modoRilievo: 'Sul ritorno, a pompa in funzione. Una colonna sotto soglia individua uno sbilanciamento della rete di ricircolo.'
      },
      {
        componente: 'Erogatori AFS',
        bersaglio: '≤ 20 °C',
        modoRilievo: 'A regime, dopo scorrimento. Da verificare nella stagione calda, non a gennaio: la data del rilievo va scritta accanto al valore.'
      },
      {
        componente: 'Stoccaggio AFS (se presente)',
        bersaglio: '≤ 20 °C',
        modoRilievo: 'Nel serbatoio, cercando il punto più caldo. Verificare anche la coibentazione e l\'esposizione del locale.'
      }
    ],
    closingNote: 'Intervallo critico di proliferazione della Legionella: indicativamente 25-42 °C, con sopravvivenza fra circa 5,7 e 55 °C. Ogni valore che cade nella fascia va annotato come criticità, anche se il singolo fattore FR risultasse formalmente conforme per altri punti.'
  },

  section5: [
    {
      id: 'FR_AF',
      title: 'IMPIANTO DI ACQUA FREDDA SANITARIA',
      shortTitle: 'Acqua fredda sanitaria (FR.AF)',
      maxPoints: 6,
      factors: [
        {
          code: 'FR.AF.1',
          label: 'Se lo svuotamento e la pulizia almeno annuale dei serbatoi non è effettuata, essa è compensata da un\'azione di controllo alternativa?',
          negativeFormulation: false,
          regulatoryTooltip: 'D.Lgs. 18/2023 & Linee Guida 7/5/2015: Accumuli AFS da pulire e disinfettare almeno annualmente per prevenire depositi e biofilm.'
        },
        {
          code: 'FR.AF.2',
          label: 'ASSENZA di rami morti (linee di distribuzione mai utilizzate)',
          negativeFormulation: true,
          regulatoryTooltip: 'Rapporti ISTISAN 22/32: I rami morti favoriscono la stasi idrica e la proliferazione di Legionella.'
        },
        {
          code: 'FR.AF.3',
          label: 'ASSENZA di linee di distribuzione caratterizzate da limitato utilizzo (indicativamente meno di 20 minuti alla settimana) o rallentamento del flusso idrico',
          negativeFormulation: true,
          regulatoryTooltip: 'Linee Guida 2015: Tratti a scarso utilizzo (< 20 min/settimana) causano ristagno e decadimento del disinfettante residuo.'
        },
        {
          code: 'FR.AF.4',
          label: 'ASSENZA di linee di distribuzione esterne o scarsamente / per nulla isolate termicamente',
          negativeFormulation: true,
          regulatoryTooltip: 'D.Lgs. 18/2023: Tubazioni non coibentate rischiano il riscaldamento dell\'acqua fredda sopra i 20°C, favorendo la crescita batterica.'
        },
        {
          code: 'FR.AF.5',
          label: 'Il monitoraggio delle temperature ha evidenziato che tutte le temperature d\'erogazione dell\'acqua fredda sanitaria sono inferiori ai 20 °C?',
          negativeFormulation: false,
          regulatoryTooltip: 'D.Lgs. 18/2023: La temperatura dell\'acqua fredda sanitaria (AFS) ai punti di erogazione deve essere stabilmente < 20°C.'
        },
        {
          code: 'FR.AF.6',
          label: 'Il monitoraggio delle temperature ha evidenziato che la temperatura di stoccaggio dell\'acqua fredda sanitaria è inferiore ai 20 °C?',
          negativeFormulation: false,
          regulatoryTooltip: 'D.Lgs. 18/2023: La temperatura di stoccaggio dell\'acqua fredda deve essere < 20°C per prevenire la moltiplicazione della Legionella.'
        }
      ]
    },
    {
      id: 'FR_AC',
      title: 'IMPIANTO DI ACQUA CALDA SANITARIA',
      shortTitle: 'Acqua calda sanitaria (FR.AC)',
      maxPoints: 7,
      factors: [
        {
          code: 'FR.AC.1',
          label: 'Se presenti bollitori / serbatoi di raccolta dell\'acqua calda sanitaria, è effettuato lo spurgo regolare dalla loro valvola di fondo?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015 § 4.2: Lo spurgo mensile della valvola di fondo dei bollitori ACS elimina fanghi e depositi.'
        },
        {
          code: 'FR.AC.2',
          label: 'Se la disinfezione almeno semestrale dei bollitori / serbatoi non è effettuata, essa è compensata da un\'adeguata azione di controllo alternativa?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015: La disinfezione semestrale dei bollitori ACS è obbligatoria salvo azione di controllo alternativa documentata.'
        },
        {
          code: 'FR.AC.3',
          label: 'ASSENZA di rami morti (linee di distribuzione mai utilizzate)',
          negativeFormulation: true,
          regulatoryTooltip: 'Rapporti ISTISAN 22/32: Assenza di rami morti nella rete ACS per prevenire zone a temperatura < 50°C.'
        },
        {
          code: 'FR.AC.4',
          label: 'ASSENZA di linee di distribuzione caratterizzate da limitato utilizzo (utilizzate meno di 20 minuti a settimana) o rallentamento del flusso idrico',
          negativeFormulation: true,
          regulatoryTooltip: 'Linee Guida 2015: Linee ACS con utilizzo < 20 min/settimana richiedono flussaggi o ricircolo dedicato.'
        },
        {
          code: 'FR.AC.5',
          label: 'ASSENZA di linee di distribuzione esterne o scarsamente / per nulla isolate termicamente',
          negativeFormulation: true,
          regulatoryTooltip: 'Linee Guida 2015: La coibentazione delle tubazioni ACS previene la dispersione termica e il raffreddamento sotto i 50°C.'
        },
        {
          code: 'FR.AC.6',
          label: 'Il monitoraggio delle temperature ha evidenziato che tutte le temperature d\'erogazione dell\'acqua calda sanitaria sono superiori ai 50 °C?',
          negativeFormulation: false,
          regulatoryTooltip: 'D.Lgs. 18/2023 & Linee Guida: La temperatura di erogazione ACS deve essere ≥ 50°C in tutti i terminali.'
        },
        {
          code: 'FR.AC.7',
          label: 'Il monitoraggio delle temperature ha evidenziato che la temperatura di stoccaggio dell\'acqua calda sanitaria è superiore ai 60 °C?',
          negativeFormulation: false,
          regulatoryTooltip: 'D.Lgs. 18/2023 & Linee Guida: La temperatura di stoccaggio ACS nel bollitore (punto più freddo) deve essere ≥ 60°C.'
        }
      ]
    },
    {
      id: 'FR_TC',
      title: 'IMPIANTI DI RAFFREDDAMENTO A TORRI EVAPORATIVE / CONDENSATORI EVAPORATIVI',
      shortTitle: 'Torri evaporative (FR.TC)',
      maxPoints: 3,
      presenceField: 'coolingTowers.presente',
      factors: [
        {
          code: 'FR.TC.1',
          label: 'Se presente torre / condensatore, è applicato un trattamento biocida?',
          negativeFormulation: false,
          subField: {
            type: 'text',
            label: 'Tipologia biocida'
          },
          regulatoryTooltip: 'Linee Guida 2015 Tab. 7 & D.Lgs. 18/2023: Trattamento biocida continuativo o intermittente validato per torri evaporative.'
        },
        {
          code: 'FR.TC.2',
          label: 'Se presente torre / condensatore, è applicato un trattamento contro le corrosioni e le incrostazioni?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015: Trattamento anti-corrosione e antincrostante per preservare gli scambiatori.'
        },
        {
          code: 'FR.TC.3',
          label: 'Se presente torre / condensatore, è effettuato un intervento di pulizia (chimica e/o fisica) e disinfezione biocida shock con frequenza media semestrale?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015: Pulizia chimica/fisica e disinfezione biocida shock almeno semestrale delle torri.'
        }
      ]
    },
    {
      id: 'FR_IA',
      title: 'IMPIANTI AERAULICI',
      shortTitle: 'Impianti aeraulici (FR.IA)',
      maxPoints: 2,
      presenceField: 'aeraulic.presente',
      factors: [
        {
          code: 'FR.IA.1',
          label: 'Se è utilizzato il sistema d\'umidificazione dell\'aria con l\'utilizzo dell\'acqua allo stato liquido, è presente un sistema di disinfezione od una procedura equivalente finalizzata al mantenimento di idonee condizioni d\'igiene di tale acqua d\'umidificazione?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015 § 3.4 & D.Lgs. 18/2023: Umidificazione UTA con acqua liquida richiede disinfezione o trattamento equivalente.'
        },
        {
          code: 'FR.IA.2',
          label: 'È previsto un programma di regolare ispezione, pulizia e sanificazione degli impianti aeraulici?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015: Programma di regolare ispezione, pulizia e sanificazione degli impianti aeraulici (UTA e canali).'
        }
      ]
    },
    {
      id: 'FR_ALTRI',
      title: 'ALTRI IMPIANTI IDRICI — se l\'impianto non è presente barrare N.A.',
      shortTitle: 'Altri impianti idrici',
      maxPoints: 5,
      factors: [
        {
          code: 'FR.RO',
          label: 'Se presenti riuniti odontoiatrici, è applicato ad essi uno specifico piano di manutenzione, che ne preveda un\'adeguata pulizia e disinfezione?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015: Riuniti odontoiatrici con cicli di disinfezione automatica o manuale e spurgo quotidiano.'
        },
        {
          code: 'FR.PI',
          label: 'Se presenti piscine, è applicato ad essi uno specifico piano di manutenzione, che ne preveda un\'adeguata pulizia e disinfezione?',
          negativeFormulation: false,
          subField: {
            type: 'text',
            label: 'Tipologia trattamento piscina'
          },
          regulatoryTooltip: 'Accordo Stato-Regioni Piscine & D.Lgs. 18/2023: Piano di gestione, filtrazione, disinfezione e parametri chimico-fisici.'
        },
        {
          code: 'FR.VI',
          label: 'Se presenti vasche idromassaggio, è applicato ad essi uno specifico piano di manutenzione, che ne preveda un\'adeguata pulizia e disinfezione?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015 Tab. 8: Vasche idromassaggio (Whirlpool/Spa) con disinfezione continua e ricambio frequente.'
        },
        {
          code: 'FR.IR',
          label: 'Se presente impianto d\'irrigazione, esso è esercitato in orari e/o modalità tali da minimizzare l\'esposizione ad aerosol d\'acqua rilasciati dall\'impianto?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015: Impianti di irrigazione a spruzzo da azionare preferibilmente in orario notturno per ridurre l\'aerosol.'
        },
        {
          code: 'FR.FO',
          label: 'Se presenti fontane (interne / esterne), è applicato ad essi uno specifico piano di manutenzione, che ne preveda un\'adeguata pulizia e, se valutato necessario, disinfezione?',
          negativeFormulation: false,
          regulatoryTooltip: 'Linee Guida 2015: Fontane ornamentali con aerosolizzazione da sottoporre a manutenzione e disinfezione periodica.'
        }
      ]
    }
  ] as FrPlantConfig[],

  section5Notes: {
    condizionali: 'Le due domande condizionali. FR.AF.1 e FR.AC.2 non chiedono se la pulizia dei serbatoi o la disinfezione dei bollitori siano state fatte — quella è una voce descrittiva della sezione 3. Chiedono se, non essendo state fatte, esista un\'azione di controllo alternativa documentata che le compensi. Il «NO» scatta quando manca sia l\'operazione sia il suo sostituto.',
    naImpegno: 'Un «N.A.» è anche un impegno per il futuro. Se l\'umidificazione delle UTA oggi è ferma e FR.IA.1 viene dichiarato non applicabile, quella dichiarazione vale finché resta ferma. Alla riaccensione la voce torna applicabile e la valutazione va aggiornata prima, non dopo. Elencare in sezione 10 tutte le voci dichiarate N.A. per stagionalità o disattivazione temporanea.'
  },

  section7: [
    // SEZIONE A
    { cod: 'A1', domanda: 'Il punto di consegna è individuato, accessibile e con contatore leggibile?', metodo: 'Vista', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'D.Lgs. 18/2023: Il punto di consegna deve essere accessibile per controlli e campionamenti.' },
    { cod: 'A2', domanda: 'Sono disponibili gli schemi idraulici aggiornati della rete interna?', metodo: 'Doc.', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'D.Lgs. 18/2023 Art. 9: Obbligo di possedere schemi aggiornati della rete idrica interna.' },
    { cod: 'A3', domanda: 'Il materiale delle condutture è noto e coerente con la documentazione disponibile?', metodo: 'Vista / Doc.', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'D.Lgs. 18/2023 & DM 174/2004: I materiali a contatto con l\'acqua potabile non devono rilasciare sostanze tossiche (es. piombo).' },
    { cod: 'A4', domanda: 'La rete AFS è priva di tratti esterni, esposti al sole o non coibentati?', metodo: 'Vista', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'D.Lgs. 18/2023: Prevenire il riscaldamento dell\'acqua fredda sopra i 20°C per evitare la crescita di Legionella.' },
    { cod: 'A5', domanda: 'Le tubazioni AFS sono separate o coibentate rispetto alle tubazioni calde nei cavedi e nei controsoffitti?', metodo: 'Vista', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Evitare lo scambio termico fra tubazioni calde e fredde nei cavedi.' },
    { cod: 'A6', domanda: 'Sono stati individuati e censiti tutti i rami morti, i tratti dismessi e le linee mai utilizzate?', metodo: 'Vista', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'Rapporti ISTISAN 22/32: I rami morti costituiscono zone critiche di ristagno e proliferazione batterica.' },
    { cod: 'A7', domanda: 'Le derivazioni verso circuiti tecnici, antincendio e irrigazione sono disconnesse (valvole di non ritorno o disconnettori) e verificate?', metodo: 'Vista', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'UNI EN 1717: Prevenzione del reflusso e della contaminazione crociata tra rete potabile e circuiti tecnici.' },
    { cod: 'A8', domanda: 'La portata ai terminali provati è sufficiente (intervallo di riferimento 5-7 l/min), anche con prelievo contemporaneo su più punti?', metodo: 'Misura', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Portata di riferimento 5-7 l/min per garantire il regime fluidodinamico ed evitare ristagni.' },
    { cod: 'A9', domanda: 'Se presenti serbatoi di accumulo AFS: coperture integre e posizionate, sfiati protetti, assenza di depositi visibili?', metodo: 'Vista', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', isAccessibilityGovernor: true, regulatoryTooltip: 'D.Lgs. 18/2023: I serbatoi di accumulo devono essere protetti da ingressi di polvere, insetti e contaminanti.' },
    { cod: 'A10', domanda: 'Se presenti serbatoi di accumulo AFS: esiste evidenza documentale dello svuotamento e della pulizia almeno annuale?', metodo: 'Doc.', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Obbligo di manutenzione, svuotamento e pulizia annuale degli accumuli AFS.' },
    { cod: 'A11', domanda: 'Al punto di consegna dell’acquedotto è installato il disconnettore previsto dal DM 25/2012 e dalle norme UNI EN 1717 e UNI EN 12729? Annotare la posizione del dispositivo rilevato.', metodo: 'Vista', sectionLetter: 'A', sectionTitle: 'SEZIONE A · PUNTO DI CONSEGNA E RETE DI ACQUA FREDDA SANITARIA', regulatoryTooltip: 'DM 25/2012 & UNI EN 1717: Obbligo di disconnettore idraulico a protezione della rete pubblica.' },

    // SEZIONE B
    { cod: 'B1', domanda: 'La modalità di produzione dell\'ACS è nota e documentata per ciascun comparto servito (scambiatore, bollitore, boiler elettrico, pompa di calore, istantanea)?', metodo: 'Vista / Doc.', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'D.Lgs. 18/2023 Art. 9: Censimento completo dei sistemi di produzione e accumulo ACS.' },
    { cod: 'B2', domanda: 'Gli accumuli sono dotati di valvola di fondo accessibile e manovrabile?', metodo: 'Vista', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', isAccessibilityGovernor: true, regulatoryTooltip: 'Linee Guida 2015: La valvola di fondo permette lo spurgo periodico dei fanghi di sedime.' },
    { cod: 'B3', domanda: 'Gli accumuli sono coibentati, con coperture integre e prive di dispersioni?', metodo: 'Vista', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Coibentazione per evitare dispersioni termiche e cali di temperatura sotto i 60°C.' },
    { cod: 'B4', domanda: 'È possibile misurare la temperatura sul fondo dell\'accumulo, cioè nel punto più freddo?', metodo: 'Misura', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', isAccessibilityGovernor: true, regulatoryTooltip: 'Linee Guida 2015: La stratificazione termica impone la misura nel punto più freddo (fondo).' },
    { cod: 'B5', domanda: 'La temperatura di stoccaggio misurata nel punto più freddo è pari o superiore a 60 °C?', metodo: 'Misura', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', dependsOnGovernor: 'B4', regulatoryTooltip: 'D.Lgs. 18/2023 & Linee Guida: Stoccaggio ACS nel punto più freddo ≥ 60°C per prevenire la Legionella.' },
    { cod: 'B6', domanda: 'La temperatura di erogazione è pari o superiore a 50 °C a tutti i terminali provati?', metodo: 'Misura', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'D.Lgs. 18/2023 & Linee Guida: Temperatura di erogazione ACS ai terminali ≥ 50°C.' },
    { cod: 'B7', domanda: 'La rete di ricircolo ACS è presente, bilanciata e con pompe in funzione al momento del sopralluogo?', metodo: 'Vista / Misura', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Il ricircolo continuo garantisce che l\'acqua calda circoli senza raffreddarsi.' },
    { cod: 'B8', domanda: 'La temperatura alla base di ogni colonna di ricircolo è pari o superiore a 50 °C?', metodo: 'Misura', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Temperatura di ritorno alla base delle colonne di ricircolo ACS ≥ 50°C.' },
    { cod: 'B9', domanda: 'Gli scambiatori sono ispezionabili e dotati di disconnessione idraulica a monte?', metodo: 'Vista', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', isAccessibilityGovernor: true, regulatoryTooltip: 'Linee Guida 2015: Gli scambiatori di calore a piastre o fascio tubiero richiedono ispezione e pulizia annuale.' },
    { cod: 'B10', domanda: 'I miscelatori termostatici, se presenti, sono censiti e tarati, con il tratto a valle di lunghezza contenuta?', metodo: 'Vista', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: I miscelatori termostatici evitano ustioni ma riducono la temperatura a valle se installati lontano dai punti d\'uso.' },
    { cod: 'B11', domanda: 'La rete ACS è priva di tratti non ricircolati di lunghezza significativa?', metodo: 'Vista', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Evitare tubazioni terminali cieche o non ricircolate.' },
    { cod: 'B12', domanda: 'Esiste evidenza documentale dello spurgo periodico e della disinfezione almeno semestrale degli accumuli?', metodo: 'Doc.', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Tracciabilità e registro degli interventi di spurgo e disinfezione semestrale.' },
    { cod: 'B13', domanda: 'Gli accumuli sono apribili per l’ispezione interna (boccaporto o flangia di ispezione)? In assenza, la disinfezione si esegue per risciacquo dinamico.', metodo: 'Vista', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Presenza di boccaporto d\'ispezione per la pulizia meccanica interna.' },
    { cod: 'B14', domanda: 'Gli accumuli sono intercettabili con valvole di sezionamento a monte e a valle?', metodo: 'Vista', sectionLetter: 'B', sectionTitle: 'SEZIONE B · PRODUZIONE E DISTRIBUZIONE DELL\'ACQUA CALDA SANITARIA', regulatoryTooltip: 'Linee Guida 2015: Valvole di intercettazione per isolare l\'accumulo durante la manutenzione o disinfezione.' },

    // SEZIONE C
    { cod: 'C1', domanda: 'I filtri sono presenti, ispezionabili e privi di sedimenti visibili?', metodo: 'Vista', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Linee Guida 2015: I filtri a monte trattengono particelle e torbidità che favoriscono la crescita microbica.' },
    { cod: 'C2', domanda: 'Esiste evidenza documentale della pulizia o della sostituzione periodica degli elementi filtranti?', metodo: 'Doc.', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Linee Guida 2015: Manutenzione e sostituzione regolare delle cartucce filtranti.' },
    { cod: 'C3', domanda: 'La perdita di carico a cavallo del filtro rientra nei valori indicati dal costruttore?', metodo: 'Misura', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Linee Guida 2015: Monitoraggio manometrico delle perdite di carico per prevenire l\'intasamento.' },
    { cod: 'C4', domanda: 'L\'addolcitore, se presente, è in funzione con ciclo di rigenerazione e autodisinfezione sodica funzionante?', metodo: 'Vista', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Linee Guida 2015: Gli addolcitori devono avere cicli di disinfezione automatica delle resine per evitare cariche batteriche.' },
    { cod: 'C5', domanda: 'Il catino del sale è pulito, disinfettato periodicamente e con sale in quantità adeguata?', metodo: 'Vista', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Linee Guida 2015: Il tino del sale dell\'addolcitore richiede pulizia periodica per evitare fanghi.' },
    { cod: 'C6', domanda: 'La durezza residua a valle dell\'addolcitore è pari o superiore a 15 °f?', metodo: 'Misura', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'D.Lgs. 18/2023: Durezza residua raccomandata ≥ 15 °f per evitare acque troppo dolci e corrosive.' },
    { cod: 'C7', domanda: 'Se presenti stazioni di dosaggio: i prodotti sono effettivamente in linea, con dosaggio tarato e verificato?', metodo: 'Vista', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Linee Guida 2015: Pompe dosatrici di disinfettanti tarate e verificate con continuità.' },
    { cod: 'C8', domanda: 'I biocidi impiegati sono PT5 o presidi medico-chirurgici con campo d\'impiego riferito alle acque destinate al consumo umano, con scheda di sicurezza disponibile?', metodo: 'Doc.', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Regolamento Biocidi (UE) 528/2012 & D.Lgs. 18/2023: Utilizzo esclusivo di biocidi autorizzati PT5 per potable water.' },
    { cod: 'C9', domanda: 'Il disinfettante residuo è misurabile ai punti distali, in concentrazione che non infici la potabilità?', metodo: 'Misura', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'D.Lgs. 18/2023: Presenza di disinfettante residuo misurabile ai terminali distali nei limiti di legge.' },
    { cod: 'C10', domanda: 'Il circuito sanitario è privo di prodotti a base di polifosfati?', metodo: 'Vista / Doc.', sectionLetter: 'C', sectionTitle: 'SEZIONE C · TRATTAMENTO DELL\'ACQUA: FILTRI, ADDOLCITORI, DOSAGGIO', regulatoryTooltip: 'Linee Guida 2015: I polifosfati fungono da nutriente organico per i batteri e il biofilm; sconsigliati nelle reti sanitarie a rischio.' },

    // SEZIONE D
    { cod: 'D1', domanda: 'I rompigetto sono puliti, privi di incrostazioni e di annerimenti?', metodo: 'Vista', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'Linee Guida 2015: Pulizia e decalcificazione trimestrale dei rompigetto e aeratori terminali.' },
    { cod: 'D2', domanda: 'Soffioni, flessibili e rosette delle docce sono puliti e non calcificati?', metodo: 'Vista', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'Linee Guida 2015: Le docce generano aerosol fine;soffioni e flessibili vanno mantenuti disincrostati.' },
    { cod: 'D3', domanda: 'Esiste evidenza documentale della pulizia trimestrale e della sostituzione semestrale dei rompigetto e delle guarnizioni?', metodo: 'Doc.', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'Linee Guida 2015: Registro di manutenzione trimestrale per aeratori e rompigetto.' },
    { cod: 'D4', domanda: 'I terminali elettronici, se presenti, sono censiti e i loro filtri interni manutenuti, senza riduzione di portata?', metodo: 'Vista', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'Linee Guida 2015: I rubinetti a fotocellula elettronici hanno elettrovalvole e filtri soggetti a ristagno.' },
    { cod: 'D5', domanda: 'Gli erogatori a scarso utilizzo, stagionali o in locali non occupati sono stati censiti?', metodo: 'Vista', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'Linee Guida 2015: Censimento delle utenze stagionali o poco utilizzate per piani di flussaggio.' },
    { cod: 'D6', domanda: 'Esiste una procedura di flussaggio documentata e viene effettivamente applicata e registrata?', metodo: 'Doc.', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'Linee Guida 2015: Flussaggio settimanale documentato per i terminali a ridotto utilizzo.' },
    { cod: 'D7', domanda: 'Beverini, vending machine ed erogatori con filtro o serbatoio interno sono censiti e manutenuti?', metodo: 'Vista / Doc.', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'D.Lgs. 18/2023: Distributori d\'acqua e beverini richiedono manutenzione e sanificazione periodica.' },
    { cod: 'D8', domanda: 'I punti di erogazione dei locali prioritari sono identificati e distinti nel censimento?', metodo: 'Vista', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'D.Lgs. 18/2023 Allegato VIII: Identificazione specifica dei reparti e locali prioritari (es. degenze, RSA).' },
    { cod: 'D9', domanda: 'I terminali sono privi di segni di usura o corrosione che possano determinare cessione di metalli (nichel, cromo, piombo)?', metodo: 'Vista', sectionLetter: 'D', sectionTitle: 'SEZIONE D · TERMINALI E PUNTI DI EROGAZIONE', regulatoryTooltip: 'D.Lgs. 18/2023: Controllo conformità metalli pesanti (piombo, nichel, rame) ai punti di erogazione.' },

    // SEZIONE E
    { cod: 'E1', domanda: 'Le UTA sono prive di sezione di umidificazione ad acqua allo stato liquido, oppure questa è gestita con un sistema di disinfezione o procedura equivalente?', metodo: 'Vista / Doc.', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015 § 3.4: Le UTA con umidificatori a pacco evaporativo o spruzzo d\'acqua richiedono disinfezione.' },
    { cod: 'E2', domanda: 'La linea di carico dell\'umidificazione è disconnessa all\'origine nei mesi di fermo?', metodo: 'Vista', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Disconnessione idraulica stagionale degli umidificatori nei periodi di spegnimento.' },
    { cod: 'E3', domanda: 'La sezione di umidificazione è pulita e priva di biofilm, incrostazioni e ristagni visibili?', metodo: 'Vista', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Ispezione visiva periodica delle sezioni UTA per prevenire colonizzazione microbica.' },
    { cod: 'E4', domanda: 'La vaschetta di raccolta condensa drena correttamente ed è priva di acqua stagnante?', metodo: 'Vista', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Le vaschette di condensa delle UTA non devono presentare ristagni d\'acqua.' },
    { cod: 'E5', domanda: 'Il separatore di gocce, se presente, è integro ed efficiente?', metodo: 'Vista', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Il separatore di gocce evita il trascinamento di goccioline d\'acqua nell\'aria immessa.' },
    { cod: 'E6', domanda: 'Esiste un programma documentato di regolare ispezione, pulizia e sanificazione degli impianti aeraulici?', metodo: 'Doc.', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'UNI EN 15780 & Linee Guida 2015: Programma di manutenzione e sanificazione dei circuiti aeraulici.' },
    { cod: 'E7', domanda: 'Torri evaporative o condensatori evaporativi, se presenti: bacino, ugelli, pacchi di scambio e separatori di gocce sono puliti ed efficienti?', metodo: 'Vista', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015 Tab. 7: Torri evaporative con pulizia e sanificazione semestrale e controllo Legionella.' },
    { cod: 'E8', domanda: 'Torri o condensatori, se presenti: trattamento biocida in continuo e trattamento anticorrosivo e antincrostante attivi e documentati?', metodo: 'Vista / Doc.', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Trattamento chimico e biocida continuativo per torri evaporative.' },
    { cod: 'E9', domanda: 'La posizione di torri, nebulizzatori e sistemi che producono aerosol è stata valutata rispetto alle prese d\'aria e agli ambienti frequentati?', metodo: 'Vista', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Distanza di sicurezza tra scarico torri e prese d\'aria di rinnovo degli edifici.' },
    { cod: 'E10', domanda: 'L\'impianto di irrigazione, se presente, è a goccia oppure a spruzzo con funzionamento in orario notturno?', metodo: 'Vista', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Irrigazione a spruzzo da effettuare in orari notturni per limitare l\'esposizione umana.' },
    { cod: 'E11', domanda: 'Fontane, vasche idromassaggio, riuniti odontoiatrici e piscine, se presenti, sono coperti da uno specifico piano di manutenzione?', metodo: 'Doc.', sectionLetter: 'E', sectionTitle: 'SEZIONE E · IMPIANTI AERAULICI E ALTRI IMPIANTI A RISCHIO', regulatoryTooltip: 'Linee Guida 2015: Piani di autocontrollo dedicati per attrazioni acquatiche e impianti a rischio aerosol.' },

    // SEZIONE F
    { cod: 'F1', domanda: 'Esiste un piano di autocontrollo documentato e viene applicato?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'D.Lgs. 18/2023 Art. 9: Obbligo di redigere e attuare un Piano di Sicurezza dell\'Acqua (PSA) o piano di autocontrollo.' },
    { cod: 'F2', domanda: 'Esiste un registro d\'igiene e manutenzione aggiornato e tracciabile?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'Linee Guida 2015: Tenuta del registro degli interventi di manutenzione e pulizia idrica.' },
    { cod: 'F3', domanda: 'Sono disponibili i rapporti di prova dei campionamenti precedenti?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'D.Lgs. 18/2023: Archiviazione dei certificati di analisi microbiologica e chimica (almeno 5 anni).' },
    { cod: 'F4', domanda: 'Le temperature dell\'acqua sanitaria vengono controllate e registrate con periodicità almeno mensile?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'D.Lgs. 18/2023 Art. 9: Monitoraggio e registrazione periodica (mensile) delle temperature ACS e AFS.' },
    { cod: 'F5', domanda: 'Il personale coinvolto ha ricevuto informazione e formazione sul rischio e sulle misure di prevenzione?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'D.Lgs. 81/2008 & Linee Guida 2015: Formazione specifica del personale addetto alla gestione degli impianti idrici.' },
    { cod: 'F6', domanda: 'Non risultano casi di legionellosi associati alla struttura?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'Circolari Ministero della Salute: Sorveglianza epidemiologica e assenza di casi nosocomiali o associati.' },
    { cod: 'F7', domanda: 'Sono note e documentate le modifiche impiantistiche e gli interventi manutentivi degli ultimi 12 mesi?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'Linee Guida 2015: Aggiornamento della documentazione tecnica in seguito a modifiche strutturali o impiantistiche.' },
    { cod: 'F8', domanda: 'I locali prioritari, se presenti, hanno un gestore identificato dotato di proprio piano di autocontrollo?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'D.Lgs. 18/2023 Allegato VIII: Gestione specifica dei locali e reparti ad alta priorità.' },
    { cod: 'F9', domanda: 'L\'affollamento e la destinazione d\'uso reali sono noti e coerenti con il dimensionamento dell\'impianto?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'Linee Guida 2015: Coerenza tra carico d\'utenza reale e capacità idrica della struttura.' },
    { cod: 'F10', domanda: 'Sono noti i periodi di inutilizzo o di chiusura stagionale programmati e le procedure di riavvio?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'Linee Guida 2015: Procedure di flussaggio e sanificazione post-chiusura stagionale.' },
    { cod: 'F11', domanda: 'Le competenze e le qualifiche di chi esegue gli interventi di pulizia e disinfezione sono documentate?', metodo: 'Doc.', sectionLetter: 'F', sectionTitle: 'SEZIONE F · GESTIONE, DOCUMENTAZIONE E CONTESTO', regulatoryTooltip: 'Linee Guida 2015: Qualificazione delle imprese e degli operatori esterni incaricati delle bonifiche.' }
  ] as Sez7ItemDef[],

  section7Notes: {
    accessibilita: 'Le voci di accessibilità comandano tutte le altre: A9, B2, B4 e B9 determinano il metodo di tutte le voci che ne dipendono; dove il componente non è accessibile o non è misurabile (es. B4 = NO), la voce dipendente (es. B5) non può essere dichiarata conforme (SI), ma va marcata come NO (requisito non dimostrato), N.A. con nota o "non verificata".',
    qualita: 'Che cosa fa la differenza fra un buon sopralluogo e uno mediocre: ogni misura deve avere un valore in Sezione 8; ogni NO deve avere una nota nella colonna Rilievo / stato di fatto; i punti devono essere identificati in modo univoco (edificio – piano – locale – terminale).'
  },

  section9: [
    {
      id: 'portata',
      title: 'PORTATA AI TERMINALI',
      // frCodes: solo i fattori che descrivono questo componente. «Incide su» è un'influenza tecnica,
      // non un rilievo: un fattore termico a «No» non è una criticità di portata, filtri o disinfettante.
      statoCorretto: 'Portata sufficiente a generare, attraverso il flusso laminare, l\'attrito utile a mitigare la formazione di biofilm: l\'intervallo di riferimento adottato dal valutatore è di 5-7 litri al minuto. La misurazione va eseguita sia a rubinetto singolo sia in contemporaneità su più punti, per verificare che la rete regga il prelievo simultaneo.',
      fattoriFrCorrelati: 'Incide su FR.AF.3 · FR.AC.4',
      frCodes: []
    },
    {
      id: 'clorocopertura',
      title: 'CLOROCOPERTURA E DISINFETTANTE RESIDUO',
      statoCorretto: 'Presenza di disinfettante residuo misurabile ai punti distali, in concentrazione compatibile con la potabilità. L\'assenza di disinfettante residuo non è di per sé una non conformità, ma toglie una barriera: in impianti estesi, con molte utenze e temperature non governabili, l\'installazione di stazioni di dosaggio in continuo è l\'azione di controllo alternativa da prevedere. Il termine dipende dall\'agente: si parla di clorocopertura soltanto quando il disinfettante è cloro o un cloroderivato, tipicamente in assenza di stazione di dosaggio, quando la barriera è quella residua dell\'acquedotto. In presenza di una stazione di dosaggio che impiega altro agente — perossido, biossido di cloro, argento — il parametro da misurare è il residuo di quell\'agente e la voce si compila come «disinfettante residuo», indicando l\'agente.',
      fattoriFrCorrelati: 'Azione di controllo alternativa per FR.AF.5 · FR.AC.6 · FR.AC.7',
      frCodes: []
    },
    {
      id: 'filtri',
      title: 'FILTRI ACQUA',
      statoCorretto: 'Filtri ispezionabili, puliti e privi di sedimenti; controllo mensile con pulizia, sanificazione o sostituzione all\'occorrenza; perdita di carico nei valori del costruttore; interventi registrati.',
      fattoriFrCorrelati: 'Incide su FR.AF.3 · FR.AC.4',
      frCodes: []
    },
    {
      id: 'flussaggi',
      title: 'FLUSSAGGI',
      statoCorretto: 'Flussaggio periodico di almeno 15-20 minuti a settimana per ogni erogatore, caldo e freddo, eseguito prima dell\'orario di apertura al pubblico e registrato, con attenzione particolare ai punti meno utilizzati, ai periodi di scarso utilizzo della struttura e agli erogatori risultati positivi.',
      fattoriFrCorrelati: 'FR.AF.3 · FR.AC.4',
      frCodes: ['FR.AF.3', 'FR.AC.4']
    },
    {
      id: 'accumuli_acs',
      title: 'ACCUMULI DI ACQUA CALDA SANITARIA',
      statoCorretto: 'Valvola di fondo accessibile e manovrabile; spurgo mensile di almeno un terzo del volume; disinfezione almeno semestrale, ovvero azione di controllo alternativa documentata; coibentazione integra; temperatura non inferiore a 60 °C nel punto più freddo.',
      fattoriFrCorrelati: 'FR.AC.1 · FR.AC.2 · FR.AC.7',
      frCodes: ['FR.AC.1', 'FR.AC.2', 'FR.AC.7']
    },
    {
      id: 'ricircolo_acs',
      title: 'RETE DI RICIRCOLO ACS',
      statoCorretto: 'Rete presente, correttamente dimensionata e bilanciata, con pompe sempre in funzione; temperatura non inferiore a 50 °C alla base di ogni colonna; spurgo mensile delle intercettazioni sovrapompa; assenza di tratti ACS non ricircolati di lunghezza significativa.',
      fattoriFrCorrelati: 'FR.AC.4 · FR.AC.6',
      frCodes: ['FR.AC.4', 'FR.AC.6']
    },
    {
      id: 'scambiatori',
      title: 'SCAMBIATORI',
      statoCorretto: 'Decalcificazione e sanificazione annuale; disconnessione idraulica a monte; disinfezione dell\'impianto ACS dopo ogni intervento sullo scambiatore, secondo il capitolo 5.5 delle Linee guida 2015.',
      fattoriFrCorrelati: 'Incide su FR.AC.6 · FR.AC.7',
      frCodes: []
    },
    {
      id: 'addolcitori',
      title: 'ADDOLCITORI',
      statoCorretto: 'Ciclo di rigenerazione e autodisinfezione sodica funzionante; catino del sale pulito e disinfettato; disinfezione annuale con prodotti idonei; durezza residua non inferiore a 15 °f e acqua non aggressiva; assenza di polifosfati; interventi e valori registrati.',
      fattoriFrCorrelati: 'Incide su FR.AC.2',
      frCodes: []
    },
    {
      id: 'terminali',
      title: 'TERMINALI E PUNTI DI EROGAZIONE',
      statoCorretto: 'Rompigetto, soffioni e flessibili puliti e privi di incrostazioni, decalcificati e disinfettati trimestralmente; sostituzione semestrale dei rompigetto e delle guarnizioni; sostituzione dei componenti calcificati o anneriti; terminali elettronici censiti con filtri interni manutenuti.',
      fattoriFrCorrelati: 'Incide su FR.AF.5 · FR.AC.6',
      frCodes: []
    },
    {
      id: 'temperature',
      title: 'TEMPERATURE',
      statoCorretto: 'ACS non inferiore a 60 °C nel punto più freddo degli accumuli e a 50 °C ai terminali e alla base delle colonne di ricircolo; AFS non superiore a 20 °C all\'erogazione e allo stoccaggio; controllo e registrazione mensili, con attenzione al circuito AFS nel periodo primavera-estate-autunno.',
      fattoriFrCorrelati: 'FR.AF.5 · FR.AF.6 · FR.AC.6 · FR.AC.7',
      frCodes: ['FR.AF.5', 'FR.AF.6', 'FR.AC.6', 'FR.AC.7']
    },
    {
      id: 'rami_morti',
      title: 'RAMI MORTI E LINEE A LIMITATO UTILIZZO',
      statoCorretto: 'Assenza di rami morti e di linee mai utilizzate su entrambi i circuiti; assenza di linee a limitato utilizzo, o loro compensazione mediante flussaggio programmato; tratti dismessi intercettati e sezionati il più a monte possibile, non semplicemente chiusi al terminale.',
      fattoriFrCorrelati: 'FR.AF.2 · FR.AF.3 · FR.AC.3 · FR.AC.4',
      frCodes: ['FR.AF.2', 'FR.AF.3', 'FR.AC.3', 'FR.AC.4']
    },
    {
      id: 'uta_umidificazione',
      title: 'UTA E SEZIONE DI UMIDIFICAZIONE',
      statoCorretto: 'Acqua di irrorazione dei pacchi adiabatici priva di Legionella, verificata con analisi prima dell\'attivazione stagionale e durante l\'esercizio, precedute da sanificazione della linea di carico; sistema di disinfezione o procedura equivalente per il mantenimento dell\'igiene di tale acqua; linea di carico disconnessa all\'origine nei mesi di fermo; programma documentato di ispezione, pulizia e sanificazione dell\'impianto aeraulico.',
      fattoriFrCorrelati: 'FR.IA.1 · FR.IA.2',
      frCodes: ['FR.IA.1', 'FR.IA.2']
    },
    {
      id: 'torri_evaporative',
      title: 'TORRI EVAPORATIVE E CONDENSATORI EVAPORATIVI',
      statoCorretto: 'Trattamento biocida su base continua, modulato sull\'esercizio e supportato da disinfezioni routinarie; trattamento anticorrosivo e antincrostante; pulizia, drenaggio e disinfezione almeno semestrale; separatori di gocce mantenuti in perfetta efficienza; posizione valutata rispetto alle prese d\'aria e agli ambienti frequentati.',
      fattoriFrCorrelati: 'FR.TC.1 · FR.TC.2 · FR.TC.3',
      frCodes: ['FR.TC.1', 'FR.TC.2', 'FR.TC.3']
    }
  ] as Sez9ComponentDef[],

  section11: [
    { componente: 'Portata ai terminali', voceRilievoSez7: 'A8', misuraSez8: '8.2', fattoriFr: '—', rigaPianoAutocontrollo: 'Verifica della portata', sez7Codes: ['A8'], sez8Key: 'portataRows', frCodes: [] },
    { componente: 'Disinfettante residuo', voceRilievoSez7: 'C1 – C10', misuraSez8: '8.7', fattoriFr: '—', rigaPianoAutocontrollo: 'Controllo del dosaggio e del residuo', sez7Codes: ['C7', 'C8', 'C9'], sez8Key: 'disinfettanteRows', frCodes: [] },
    { componente: 'Filtri', voceRilievoSez7: 'C1 – C3', misuraSez8: '8.3', fattoriFr: '—', rigaPianoAutocontrollo: 'Pulizia e sostituzione filtri', sez7Codes: ['C1', 'C2', 'C3'], sez8Key: 'filtriRows', frCodes: [] },
    { componente: 'Flussaggi', voceRilievoSez7: 'D5 – D6', misuraSez8: '8.5', fattoriFr: 'FR.AF.3 · FR.AC.4', rigaPianoAutocontrollo: 'Flussaggio ricircoli e punti poco utilizzati', sez7Codes: ['D5', 'D6'], sez8Key: 'ramiMortiRows', frCodes: ['FR.AF.3', 'FR.AC.4'] },
    { componente: 'Accumuli ACS', voceRilievoSez7: 'sez. 3.2 + rilievi B2 – B5, B12 – B14', misuraSez8: '8.1 · 8.7', fattoriFr: 'FR.AC.1 · FR.AC.2 · FR.AC.7', rigaPianoAutocontrollo: 'Spurgo · disinfezione accumuli', sez7Codes: ['B2', 'B4', 'B5', 'B12'], sez8Key: 'temperatureRows', frCodes: ['FR.AC.1', 'FR.AC.2', 'FR.AC.7'] },
    { componente: 'Serbatoi AFS', voceRilievoSez7: 'sez. 3.1 + rilievi A9 – A10', misuraSez8: '8.1', fattoriFr: 'FR.AF.1 · FR.AF.6', rigaPianoAutocontrollo: 'Pulizia serbatoi AFS', sez7Codes: ['A9', 'A10'], sez8Key: 'temperatureRows', frCodes: ['FR.AF.1', 'FR.AF.6'] },
    { componente: 'Rete di ricircolo ACS', voceRilievoSez7: 'rilievi ricircolo B7 – B8, B11', misuraSez8: '8.6', fattoriFr: 'FR.AC.4 · FR.AC.6', rigaPianoAutocontrollo: 'Verifica del bilanciamento', sez7Codes: ['B7', 'B8'], sez8Key: 'ricircoloRows', frCodes: ['FR.AC.4', 'FR.AC.6'] },
    { componente: 'Scambiatori', voceRilievoSez7: 'rilievi scambiatori B9', misuraSez8: '8.7', fattoriFr: '—', rigaPianoAutocontrollo: 'Ispezione e pulizia scambiatori', sez7Codes: ['B9'], sez8Key: 'altreMisureRows', frCodes: [] },
    { componente: 'Addolcitori', voceRilievoSez7: 'C4 – C6', misuraSez8: '8.3 · 8.7', fattoriFr: '—', rigaPianoAutocontrollo: 'Rigenerazione · disinfezione resine', sez7Codes: ['C4', 'C5', 'C6'], sez8Key: 'filtriRows', frCodes: [] },
    { componente: 'Terminali', voceRilievoSez7: 'D1 – D5', misuraSez8: '—', fattoriFr: '—', rigaPianoAutocontrollo: 'Pulizia e decalcificazione terminali', sez7Codes: ['D1', 'D2', 'D3'], sez8Key: '', frCodes: [] },
    { componente: 'Temperature', voceRilievoSez7: 'sez. 4 + B4 – B6, B8', misuraSez8: '8.1', fattoriFr: 'FR.AF.5 · FR.AF.6 · FR.AC.6 · FR.AC.7', rigaPianoAutocontrollo: 'Monitoraggio e registrazione temperature', sez7Codes: ['B5', 'B6', 'B8'], sez8Key: 'temperatureRows', frCodes: ['FR.AF.5', 'FR.AF.6', 'FR.AC.6', 'FR.AC.7'] },
    { componente: 'Rami morti e linee a limitato utilizzo', voceRilievoSez7: 'A6, B11, D5', misuraSez8: '8.5', fattoriFr: 'FR.AF.2 · FR.AF.3 · FR.AF.4 · FR.AC.3 · FR.AC.4 · FR.AC.5', rigaPianoAutocontrollo: 'Intercettazione rami morti', sez7Codes: ['A6', 'B11', 'D5'], sez8Key: 'ramiMortiRows', frCodes: ['FR.AF.2', 'FR.AF.3', 'FR.AC.3', 'FR.AC.4'] },
    { componente: 'UTA e umidificazione', voceRilievoSez7: 'rilievi aeraulici E1 – E6', misuraSez8: '8.7', fattoriFr: 'FR.IA.1 · FR.IA.2', rigaPianoAutocontrollo: 'Ispezione e sanificazione UTA', sez7Codes: ['E1', 'E2', 'E6'], sez8Key: 'altreMisureRows', frCodes: ['FR.IA.1', 'FR.IA.2'] },
    { componente: 'Torri evaporative', voceRilievoSez7: 'rilievi torri E7 – E9', misuraSez8: '8.7', fattoriFr: 'FR.TC.1 · FR.TC.2 · FR.TC.3', rigaPianoAutocontrollo: 'Trattamento · pulizia stagionale', sez7Codes: ['E7', 'E8', 'E9'], sez8Key: 'altreMisureRows', frCodes: ['FR.TC.1', 'FR.TC.2', 'FR.TC.3'] },
    { componente: 'Altri impianti idrici presenti', voceRilievoSez7: 'E10 – E11', misuraSez8: '—', fattoriFr: 'FR.RO · FR.PI · FR.VI · FR.IR · FR.FO', rigaPianoAutocontrollo: 'Riga dedicata per ciascun impianto presente', sez7Codes: ['E10', 'E11'], sez8Key: '', frCodes: ['FR.RO', 'FR.PI', 'FR.VI', 'FR.IR', 'FR.FO'] },
    { componente: 'Gestione e documentazione', voceRilievoSez7: 'F1 – F11', misuraSez8: '—', fattoriFr: '—', rigaPianoAutocontrollo: 'Tenuta del registro · revisione annuale', sez7Codes: ['F1', 'F2', 'F3', 'F4'], sez8Key: '', frCodes: [] }
  ] as Sez11MatrixRowDef[],

  defaultAltreMisure: [
    { grandezza: 'Pressione di rete a monte (bar)', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'Pressione ai terminali più sfavoriti (bar)', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'Durezza a monte dell’addolcitore (°f)', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'Durezza a valle dell’addolcitore (°f)', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'Conducibilità (µS/cm)', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'pH', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'Tempo di risalita della temperatura ACS al terminale distale (s)', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'Temperatura al fondo dell’accumulo, punto più freddo (°C)', valoreRilevato: '', puntoNote: '' },
    { grandezza: 'Residuo di disinfettante ai punti distali (mg/l — specificare l’agente)', valoreRilevato: '', puntoNote: '' }
  ],

  tmvChecklist: [
    {
      id: 'TMV-1',
      code: 'TMV-1',
      title: 'Censimento e identificazione univoca TMV / miscelatori',
      description: 'Tutte le valvole termostatiche miscelatrici (TMV2/TMV3 centralizzate, di reparto o punto d\'uso) sono censite su planimetria con codice identificativo univoco e schema di servizio.',
      severityWeight: 1,
      normativeRef: 'Sez. 7 B10 · Linee Guida 7 maggio 2015 § 3.2',
      matrixDomain: 'gestionale'
    },
    {
      id: 'TMV-2',
      code: 'TMV-2',
      title: 'Temperatura alimentazione ACS a monte ≥ soglia (≥ 50 °C)',
      description: 'L\'acqua calda sanitaria in ingresso al corpo miscelatore raggiunge stabilmente ≥ 50 °C (o soglia impostata), prevenendo l\'ingresso di acqua tiepida a rischio proliferazione.',
      severityWeight: 3,
      normativeRef: 'Linee Guida 7 maggio 2015 · D.Lgs. 18/2023',
      matrixDomain: 'microbiologico'
    },
    {
      id: 'TMV-3',
      code: 'TMV-3',
      title: 'Temperatura alimentazione AFS a monte ≤ soglia (≤ 20 °C)',
      description: 'L\'ingresso di acqua fredda sanitaria al miscelatore permane ≤ 20 °C senza pre-riscaldamento da cavedi o bypass termici da ritorno ACS.',
      severityWeight: 2,
      normativeRef: 'Linee Guida 7 maggio 2015 · ISTISAN 22/32',
      matrixDomain: 'microbiologico'
    },
    {
      id: 'TMV-4',
      code: 'TMV-4',
      title: 'Taratura temperatura acqua miscelata in uscita (38–43 °C)',
      description: 'La temperatura miscelata erogata è tarata e stabile nell\'intervallo di sicurezza antiscottatura (38–43 °C; max 41 °C per docce/utenza fragile) senza derive termiche.',
      severityWeight: 2,
      normativeRef: 'UNI EN 1111 · UNI EN 1287 · NHS/TMV3',
      matrixDomain: 'fisico'
    },
    {
      id: 'TMV-5',
      code: 'TMV-5',
      title: 'Lunghezza tratto a valle contenuta (≤ 2,0 m / assenza ristagno tiepido)',
      description: 'La tubazione a valle del miscelatore verso doccetta o rubinetto ha lunghezza ≤ 2,0 m (preferibilmente integrata o < 0,5 m) evitando volumi d\'acqua tiepida (35–42 °C) stagnanti.',
      severityWeight: 3,
      normativeRef: 'Sez. 7 B10 · Linee Guida 7 maggio 2015 · ISTISAN 22/32',
      matrixDomain: 'fisico'
    },
    {
      id: 'TMV-6',
      code: 'TMV-6',
      title: 'Tenuta valvole di ritegno / non ritorno (assenza bypass ACS ↔ AFS)',
      description: 'Le valvole di ritegno sugli ingressi ACS e AFS garantiscono tenuta idraulica impedendo trafilamenti, ritorni di acqua calda nella rete fredda e cali termici nella mandata.',
      severityWeight: 3,
      normativeRef: 'UNI EN 1717 · UNI EN 1111 · UNI EN 1287',
      matrixDomain: 'microbiologico'
    },
    {
      id: 'TMV-7',
      code: 'TMV-7',
      title: 'Pulizia, decalcificazione filtri a rete e ispezione cartuccia',
      description: 'Filtri a rete/Y a monte e cartucce termostatiche smontati, puliti da incrostazioni calcaree e biofilm e disinfettati secondo programma almeno semestrale/annuale.',
      severityWeight: 2,
      normativeRef: 'Linee Guida 7 maggio 2015 § 4 · Registro Manutenzione',
      matrixDomain: 'gestionale'
    },
    {
      id: 'TMV-8',
      code: 'TMV-8',
      title: 'Verifica test di blocco fail-safe e tracciabilità nel Registro d\'Igiene',
      description: 'Eseguito test periodico di interruzione immediata del flusso su chiusura AFS (fail-safe) con esito documentato su scheda tecnica e archiviazione nel Registro d\'Igiene.',
      severityWeight: 3,
      normativeRef: 'TMV2 / TMV3 · D.Lgs. 18/2023 Art. 9',
      matrixDomain: 'gestionale'
    }
  ] as TmvChecklistItemDef[]
};

/** Azione tecnica non sostenuta da una pagina delle fonti caricate: lo si dichiara. */
export const NO_SOURCE = 'Proposta tecnica, senza fonte';

export const CORRECTIVE_ACTIONS_CATALOG: CorrectiveActionCatalogItem[] = [
  // AFS - Acqua Fredda Sanitaria
  {
    id: 'AC-AFS-01',
    category: 'afs',
    categoryLabel: 'Rete Acqua Fredda (AFS)',
    title: 'Pulizia, svuotamento e disinfezione serbatoi di stoccaggio AFS',
    description: 'Svuotamento completo, rimozione dei sedimenti/depositi visibili, pulizia meccanica delle pareti e disinfezione con registrazione su verbale di intervento (almeno annuale).',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Verbale pulizia serbatoi e rapporto verifica',
    defaultVerifica: 'Assenza di depositi all’ispezione successiva e T di stoccaggio ≤ 20 °C',
    fonte: 'Linee guida 2015, pag. 58, lett. b; Rapporti ISTISAN 22/32, pagg. 83-84'
  },
  {
    id: 'AC-AFS-02',
    category: 'afs',
    categoryLabel: 'Rete Acqua Fredda (AFS)',
    title: 'Eliminazione o sezionamento a monte dei rami morti AFS',
    description: 'Intercettazione meccanica e rimozione dei tratti ciechi o dismessi sulla rete AFS il più vicino possibile alla tubazione attiva per eliminare zone di stagnazione.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'As-built idraulico aggiornato / foto intervento',
    defaultVerifica: 'Sopralluogo di riscontro: tratto rimosso o sezionato sul punto di derivazione',
    fonte: 'Linee guida 2015, pag. 54; Rapporti ISTISAN 22/32, pagg. 83 e 88'
  },
  {
    id: 'AC-AFS-03',
    category: 'afs',
    categoryLabel: 'Rete Acqua Fredda (AFS)',
    title: 'Coibentazione condutture AFS e contenimento temperatura ≤ 20 °C',
    description: 'Isolamento termico delle tubazioni AFS esposte a fonti di calore o passanti in cavedi caldi e verifica della temperatura allo stoccaggio ed erogazione (target ≤ 20 °C).',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 90 giorni',
    defaultEvidenza: 'Scheda verifica termica post-coibentazione',
    defaultVerifica: 'Nuova misura della T AFS negli stessi punti, a regime e nella stagione calda (≤ 20 °C)',
    fonte: 'Linee guida 2015, pagg. 54 e 58, lett. a; Rapporti ISTISAN 22/32, pag. 83'
  },
  {
    id: 'AC-AFS-04',
    category: 'afs',
    categoryLabel: 'Rete Acqua Fredda (AFS)',
    title: 'Installazione o verifica disconnettore idraulico al punto di consegna',
    description: 'Installazione o manutenzione certificata di disconnettore idraulico controllabile tipo BA a valle del contatore ai sensi D.M. 25/2012 e UNI EN 1717.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 90 giorni',
    defaultEvidenza: 'Rapporto di collaudo e taratura annuale',
    defaultVerifica: 'Prova di tenuta del disconnettore con esito favorevole',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 31 e 60 (D.M. 25/2012)'
  },

  // ACS - Acqua Calda Sanitaria
  {
    id: 'AC-ACS-01',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Spurgo di fondo mensile e disinfezione semestrale bollitori/accumuli ACS',
    description: 'Attivazione della procedura di spurgo periodico dal punto più basso dei bollitori e programmazione della disinfezione/decalcificazione semestrale delle serpentine e pareti.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Registro spurghi e scheda sanificazione accumuli',
    defaultVerifica: 'Acqua di spurgo limpida e T al fondo ≥ 60 °C nei controlli successivi',
    defaultFrequenza: 'Spurgo mensile, disinfezione semestrale',
    fonte: 'Linee guida 2015, pagg. 54 e 58, lett. c; Rapporti ISTISAN 22/32, pagg. 83-84'
  },
  {
    id: 'AC-ACS-02',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Bonifica e sezionamento a monte dei rami morti ACS',
    description: 'Rimozione fisica dei tratti dismessi/ciechi sulla rete ACS (non semplice chiusura al terminale) al fine di prevenire nicchie di proliferazione di Legionella e biofilm.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Rapporto d\'intervento idraulico e foto di chiusura',
    defaultVerifica: 'Sopralluogo di riscontro: tratto rimosso o sezionato sul punto di derivazione',
    fonte: 'Linee guida 2015, pag. 54; Rapporti ISTISAN 22/32, pagg. 84 e 88'
  },
  {
    id: 'AC-ACS-03',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Verifica e regolazione termica ACS (accumulo ≥ 60 °C, erogazione ≥ 50 °C)',
    description: 'Accertamento della causa dello scostamento (regolazione del generatore, dispersioni, bilanciamento, miscelazione, portata) e regolazione a cura di un tecnico abilitato. Prima di aumentare la temperatura occorre verificare la protezione dalle ustioni ai punti d’uso, in particolare con utenza fragile, e la compatibilità dei materiali.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 15 giorni',
    defaultEvidenza: 'Tabella rilievi temperature di verifica post-taratura',
    defaultVerifica: 'Nuova misura negli stessi punti, a regime: accumulo ≥ 60 °C, terminali ≥ 50 °C, acqua miscelata sicura ai punti d’uso',
    fonte: 'Linee guida 2015, pagg. 55 e 59, lett. i; Rapporti ISTISAN 22/32, pag. 84'
  },
  {
    id: 'AC-ACS-04',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Bilanciamento idraulico della rete di ricircolo ACS (ritorno ≥ 50 °C)',
    description: 'Verifica pompe di ricircolo (funzionamento continuo h24), pulizia e ritaratura delle valvole di bilanciamento sulle colonne montanti per garantire T ritorno ≥ 50 °C.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Scheda bilanciamento colonne e ΔT mandata-ritorno',
    defaultVerifica: 'Ritorno ≥ 50 °C alla base di ogni colonna, a pompa in funzione',
    fonte: 'Linee guida 2015, pag. 55; Rapporti ISTISAN 22/32, pag. 83'
  },
  {
    id: 'AC-ACS-05',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Punto di misura e prelievo sul fondo dell’accumulo ACS',
    description: 'Verifica della valvola di fondo dell’accumulo. Se accessibile e manovrabile, misura della temperatura a regime sull’acqua prelevata, dopo lo scarto del sedimento. In caso contrario, installazione alla base di un rubinetto idoneo allo spurgo, al prelievo e alla misura.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Temperatura al fondo registrata con data, punto e strumento. Foto o rapporto dell’eventuale installazione',
    defaultVerifica: 'Temperatura al fondo ≥ 60 °C a regime. Se inferiore, verifica e regolazione termica dell’accumulo',
    fonte: 'Linee guida 2015, pag. 54; Rapporti ISTISAN 22/32, pag. 83'
  },
  {
    id: 'AC-ACS-06',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Valvole di intercettazione a monte e a valle dell’accumulo ACS',
    description: 'Installazione o ripristino delle valvole di intercettazione a monte e a valle dell’accumulo, per isolarlo durante spurgo, disinfezione e manutenzione. L’intervento non deve escludere il dispositivo di sicurezza contro la sovrapressione.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 90 giorni',
    defaultEvidenza: 'Rapporto d’intervento idraulico e foto delle valvole',
    defaultVerifica: 'Prova di chiusura: accumulo isolato, svuotabile e protetto dalla sovrapressione',
    fonte: 'Rapporti ISTISAN 22/32, pag. 116 (sezionamento per la manutenzione)'
  },

  // Terminali e Punti di Erogazione
  {
    id: 'AC-TERM-01',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Decalcificazione, pulizia e disinfezione periodica rompigetto e soffioni',
    description: 'Sostituzione dei terminali incrostati/ossidati e avvio di pulizia/decalcificazione trimestrale programmata di tutti i filtri rompigetto, flessibili e soffioni doccia.',
    defaultPriorita: 'Ordinaria',
    defaultScadenza: 'Entro 30 giorni (poi trimestrale)',
    defaultEvidenza: 'Registro igiene pulizia terminali',
    defaultVerifica: 'Terminali privi di incrostazioni all’ispezione successiva',
    defaultFrequenza: 'Trimestrale',
    fonte: 'Linee guida 2015, pagg. 59, lett. l, e 136; Rapporti ISTISAN 22/32, pag. 84'
  },
  {
    id: 'AC-TERM-02',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Flussaggio settimanale registrato (15–20 min) dei terminali poco utilizzati',
    description: 'Istituzione di procedura formalizzata di flussaggio settimanale con acqua calda e fredda per locali sfitti, camere non occupate e linee a scarso utilizzo. Un tratto cieco senza punto di uscita non è flussabile: per quello serve solo la rimozione.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Immediata / avvio entro 7 giorni',
    defaultEvidenza: 'Registro flussaggi settimanali firmato',
    defaultVerifica: 'Registrazioni settimanali complete e T a regime ai punti flussati',
    defaultFrequenza: 'Settimanale',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 84 e 88; Linee guida 2015, pag. 59, lett. k'
  },
  {
    id: 'AC-TERM-03',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Installazione filtri antibatterici terminali assoluti (0,2 µm)',
    description: 'Applicazione immediata di filtri assoluti 0,2 µm certificati su docce e rubinetti di reparti critici, degenze ad alta vulnerabilità o utenze interessate da positività.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 48 ore',
    defaultEvidenza: 'DDT filtri, elenco punti installati e scadenzario cambio',
    defaultVerifica: 'Campione prelevato a valle del filtro con esito conforme al criterio applicabile',
    defaultFrequenza: 'Sostituzione dei filtri entro la durata indicata dal produttore',
    fonte: 'Linee guida 2015, pag. 136 (filtrazione al punto di utilizzo)'
  },
  {
    id: 'AC-TERM-TMV-01',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Manutenzione, pulizia filtri e sostituzione valvole di ritegno TMV / miscelatori',
    description: 'Smontaggio, decalcificazione e disinfezione cartucce termostatiche e filtri a rete TMV con verifica/sostituzione delle valvole di ritegno per impedire bypass ACS↔AFS e sviluppo biofilm.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni (poi semestrale)',
    defaultEvidenza: 'Check-list manutenzione TMV firmata e schede per dispositivo',
    defaultVerifica: 'Nessun trafilamento tra ACS e AFS alla prova di tenuta',
    fonte: 'Linee guida 2015, pag. 59, lett. j'
  },
  {
    id: 'AC-TERM-TMV-02',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Taratura termostatica TMV, test fail-safe e riduzione tratto a valle (≤ 2 m)',
    description: 'Ritaratura temperatura miscelata (38–43 °C), verifica blocco fail-safe su assenza AFS ed eliminazione/accorciamento dei tratti a valle > 2,0 m (acqua tiepida stagnante).',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Verbale taratura e test fail-safe + rilievo lunghezze a valle',
    defaultVerifica: 'T miscelata nel campo di taratura e blocco immediato alla chiusura della AFS',
    fonte: 'Linee guida 2015, pag. 55; Rapporti ISTISAN 22/32, pag. 83'
  },

  // Trattamento, Filtrazione e Disinfezione
  {
    id: 'AC-DIS-01',
    category: 'disinfezione',
    categoryLabel: 'Trattamento & Disinfezione',
    title: 'Manutenzione filtri sedimenti e sanificazione/taratura addolcitori',
    description: 'Pulizia o sostituzione cartucce filtranti sature, verifica caduta di pressione ΔP, pulizia catino sale e disinfezione automatica resine addolcitore (durezza target 15–20 °f).',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Scheda manutenzione filtri e addolcitore',
    defaultVerifica: 'Δp e durezza a valle entro i valori del costruttore dopo l’intervento',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 60 e 83'
  },
  {
    id: 'AC-DIS-02',
    category: 'disinfezione',
    categoryLabel: 'Trattamento & Disinfezione',
    title: 'Taratura dosaggio biocida e ottimizzazione cinetica c × t / pH',
    description: 'Regolazione proporzionale del sistema di disinfezione in continuo (biossido di cloro/ipoclorito), verifica sonde pH e monitoraggio residuo ai terminali distali (≥ 0,2 mg/L).',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Rapporto taratura centralina e misure residuo distali',
    defaultVerifica: 'Residuo di disinfettante e pH nel campo previsto ai punti distali',
    fonte: 'Linee guida 2015, pagg. 53 e 139-140'
  },
  {
    id: 'AC-DIS-03',
    category: 'disinfezione',
    categoryLabel: 'Trattamento & Disinfezione',
    title: 'Bonifica straordinaria impianto mediante shock termico o iperclorazione',
    description: 'Disinfezione straordinaria secondo i protocolli delle Linee guida del 7 maggio 2015, scelta dal tecnico in base a fascia di concentrazione, materiali e utenza. Durante lo shock termico o l’iperclorazione l’uso dell’acqua va interdetto e segnalato (rischio di ustioni e di esposizione al cloro). Segue il campionamento di verifica.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 7 giorni',
    defaultEvidenza: 'Verbale di bonifica straordinaria e referti di rientro',
    defaultVerifica: 'Nuovo campionamento negli stessi punti dopo l’intervento, nei tempi delle Linee guida 2015',
    fonte: 'Linee guida 2015, pagg. 34-36 e 136-137'
  },

  // Materiali, Piombo e Impianti Speciali
  {
    id: 'AC-SPEC-01',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Piano sostituzione condutture in piombo o tratti zincati corrosi',
    description: 'Mappatura e sostituzione progressiva di tubazioni/raccordi in piombo (D.Lgs. 18/2023) o acciaio zincato ammalorato con materiali conformi all’art. 10 del D.Lgs. 18/2023 (D.M. 174/2004 fino al 31/12/2026).',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 60–180 giorni',
    defaultEvidenza: 'Progetto sostituzione, dichiarazioni di conformità dei materiali e rianalisi Pb',
    defaultVerifica: 'Nuova analisi del piombo nei punti interessati entro il valore di parametro vigente',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 130-131; D.Lgs. 18/2023, art. 10'
  },
  {
    id: 'AC-SPEC-02',
    superata: true,
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Sanificazione e controllo torri evaporative / sezioni umidificazione UTA',
    description: 'Pulizia stagionale, disinfezione vasche, controllo separatori di gocce, disconnessione linee in fermo stagionale e rispetto iscrizione al catasto regionale torri.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Prima della riattivazione / entro 30 giorni',
    defaultEvidenza: 'Verbali sanificazione UTA/Torri e iscrizione catasto',
    defaultVerifica: 'Nuovo campionamento o ispezione dell’impianto interessato',
    fonte: 'Linee guida 2015, pagg. 57 e 60-62'
  },
  {
    id: 'AC-SPEC-03',
    superata: true,
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Protocollo igienico circuiti speciali (riuniti, vasche, fontane, irrigazione)',
    description: 'Attivazione di flussaggio e disinfezione dedicata per riuniti odontoiatrici, vasche idromassaggio (Tab. 8), fontane ornamentali e fasce notturne per irrigazione a pioggia.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Schede di controllo dedicate per singolo impianto',
    defaultVerifica: 'Nuova verifica dedicata per ciascun impianto interessato',
    fonte: 'Linee guida 2015, pagg. 59, 62 e 66'
  },

  // Gestione, GIDI, Analisi e Documentazione
  {
    id: 'AC-GEST-01',
    superata: true,
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Formalizzazione nomina GIDI e redazione/aggiornamento Piano PSA',
    description: 'Nomina formale del Gestore della Distribuzione Idrica Interna (D.Lgs. 18/2023) e approvazione/revisione del Piano di Sicurezza dell\'Acqua e Autocontrollo Legionella.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Atto di nomina GIDI firmato e PSA protocollato',
    defaultVerifica: 'Atto di individuazione e piano presenti e applicati alla verifica successiva',
    fonte: 'D.Lgs. 18/2023, art. 9 e All. VIII'
  },
  {
    id: 'AC-GEST-02',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Attivazione Registro d\'Igiene e archiviazione quinquennale delle dichiarazioni (5 anni)',
    description: 'Istituzione e compilazione periodica del Registro d\'Igiene e Manutenzione (inclusa conservazione per almeno 5 anni delle dichiarazioni di conformità di materiali e ReMaF e dei rapporti di prova).',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 15 giorni',
    defaultEvidenza: 'Registro igiene istituito e fascicolo digitale delle conformità',
    defaultVerifica: 'Registro aggiornato e completo alla verifica successiva',
    fonte: 'Linee guida 2015, pag. 62; Rapporti ISTISAN 22/32, pagg. 84 e 88'
  },
  {
    id: 'AC-GEST-03',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Piano di campionamento analitico (Legionella / Pb)',
    description: 'Pianificazione ed esecuzione dei campionamenti di verifica presso laboratorio accreditato (UNI EN ISO 11731 / Pb), con frequenza e punti coerenti con la valutazione del rischio.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Rapporti di prova accreditati',
    defaultVerifica: 'Rapporti di prova riferiti a tutti i punti previsti dal programma',
    fonte: 'Linee guida 2015, pagg. 34-35; Rapporti ISTISAN 22/32, pagg. 85 e 89'
  },
  {
    id: 'AC-SPEC-04',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Pulizia, trattamento e controllo delle torri evaporative',
    description: 'Pulizia e disinfezione del bacino, verifica del trattamento biocida e anticorrosivo e dei separatori di gocce, gestione dei fermi stagionali e adempimenti di registrazione previsti dalla Regione.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Prima della riattivazione / entro 30 giorni',
    defaultEvidenza: 'Verbale di sanificazione della torre e registrazioni del trattamento',
    defaultVerifica: 'Campione dell’acqua di torre valutato con la Tabella 7 delle Linee guida 2015',
    defaultFrequenza: 'Secondo il programma di trattamento della torre',
    fonte: 'Linee guida 2015, pagg. 57 e 61-62',
    sostituisce: 'AC-SPEC-02'
  },
  {
    id: 'AC-SPEC-05',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Ispezione e sanificazione delle sezioni umide degli impianti aeraulici',
    description: 'Pulizia di umidificatore, batterie e vaschette di condensa, verifica degli scarichi e del trattamento dell’acqua di umidificazione, secondo un programma documentato.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Prima della riattivazione / entro 30 giorni',
    defaultEvidenza: 'Verbale di ispezione e sanificazione delle UTA',
    defaultVerifica: 'Assenza di acqua stagnante e di depositi all’ispezione successiva',
    fonte: 'Linee guida 2015, pagg. 56 e 60-61',
    sostituisce: 'AC-SPEC-02'
  },
  {
    id: 'AC-SPEC-06',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Protocollo igienico dedicato: riuniti odontoiatrici',
    description: 'Flussaggio dei circuiti a inizio seduta e tra i pazienti, disinfezione dei circuiti idrici e verifica dei dispositivi antireflusso secondo il manuale del costruttore.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Scheda di controllo dedicata compilata',
    defaultVerifica: 'Nuova verifica dell’impianto con esito favorevole',
    fonte: 'Linee guida 2015, pag. 66',
    sostituisce: 'AC-SPEC-03'
  },
  {
    id: 'AC-SPEC-07',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Protocollo igienico dedicato: piscine',
    description: 'Verifica di ricambio, filtrazione e disinfezione dell’acqua di vasca, pulizia di docce e vasche di compenso, secondo il piano di autocontrollo dell’impianto.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Scheda di controllo dedicata compilata',
    defaultVerifica: 'Nuova verifica dell’impianto con esito favorevole',
    fonte: 'Linee guida 2015, pag. 62',
    sostituisce: 'AC-SPEC-03'
  },
  {
    id: 'AC-SPEC-08',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Protocollo igienico dedicato: vasche idromassaggio',
    description: 'Ricambio dell’acqua, pulizia dei filtri e dei circuiti di ricircolo e disinfezione, con valutazione dei campioni secondo la Tabella 8 delle Linee guida 2015.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Scheda di controllo dedicata compilata',
    defaultVerifica: 'Nuova verifica dell’impianto con esito favorevole',
    fonte: 'Linee guida 2015, pag. 62',
    sostituisce: 'AC-SPEC-03'
  },
  {
    id: 'AC-SPEC-09',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Protocollo igienico dedicato: impianto di irrigazione',
    description: 'Eliminazione dei ristagni, pulizia degli ugelli e programmazione dell’irrigazione a pioggia nelle ore senza persone esposte.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Scheda di controllo dedicata compilata',
    defaultVerifica: 'Nuova verifica dell’impianto con esito favorevole',
    fonte: 'Linee guida 2015, pag. 130 (FR.IR)',
    sostituisce: 'AC-SPEC-03'
  },
  {
    id: 'AC-SPEC-10',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Protocollo igienico dedicato: fontane ornamentali',
    description: 'Pulizia e disinfezione della vasca e degli ugelli, controllo del ricambio e sospensione dei getti in caso di ristagno.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Scheda di controllo dedicata compilata',
    defaultVerifica: 'Nuova verifica dell’impianto con esito favorevole',
    fonte: 'Linee guida 2015, pagg. 59, lett. o, e 131 (FR.FO)',
    sostituisce: 'AC-SPEC-03'
  },
  {
    id: 'AC-GEST-04',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Individuazione e registrazione del GIDI',
    description: 'Verifica dell’esistenza di un atto di individuazione del Gestore della Distribuzione Idrica Interna (D.Lgs. 18/2023) e registrazione di nominativo, ruolo e recapito. Se l’atto manca, individuazione formale da parte del titolare.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Atto di individuazione o documento equivalente',
    defaultVerifica: 'Nominativo e recapito verificati e disponibili nel registro',
    fonte: 'Rapporti ISTISAN 22/32, pag. 1; D.Lgs. 18/2023, art. 9',
    sostituisce: 'AC-GEST-01'
  },
  {
    id: 'AC-GEST-05',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Adozione o aggiornamento del piano di gestione del rischio idrico',
    description: 'Redazione, approvazione e applicazione del piano o delle misure di autocontrollo, con contenuti e frequenze proporzionati alla classe dell’edificio e agli impianti presenti. L’obbligo specifico dipende dalla classe confermata dal tecnico.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Piano approvato, con data e firma',
    defaultVerifica: 'Controlli del piano eseguiti e registrati alla verifica successiva',
    fonte: 'D.Lgs. 18/2023, All. VIII; Linee guida 2015, pag. 34',
    sostituisce: 'AC-GEST-01'
  },
  {
    id: 'AC-GEST-06',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Formazione documentata del personale addetto',
    description: 'Formazione degli addetti alla conduzione e alla manutenzione sulla prevenzione della legionellosi e sulle procedure della struttura.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Attestati o registro delle presenze',
    defaultVerifica: 'Procedure applicate correttamente alla verifica successiva',
    fonte: 'Linee guida 2015, pag. 52; Rapporti ISTISAN 22/32, pag. 98',
    sostituisce: 'AC-GEST-03'
  },
  {
    id: 'AC-AFS-05',
    category: 'afs',
    categoryLabel: 'Rete Acqua Fredda (AFS)',
    title: 'Disconnessione delle derivazioni tecniche, antincendio e irrigazione',
    description: 'Installazione o ripristino, su ogni derivazione verso circuiti tecnici, antincendio e irrigazione, di un dispositivo antiriflusso adeguato al rischio del circuito servito, con verifica periodica e registrazione. Le connessioni non più necessarie vanno rimosse. Sulla rete antincendio l’intervento va concordato con chi ne cura la manutenzione.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Rapporto d’intervento con posizione e tipo dei dispositivi installati',
    defaultVerifica: 'Prova dei dispositivi antiriflusso con esito favorevole',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 31, 59 e 63'
  },
  {
    id: 'AC-AFS-06',
    category: 'afs',
    categoryLabel: 'Rete Acqua Fredda (AFS)',
    title: 'Punto di consegna individuato, accessibile e con contatore leggibile',
    description: 'Individuazione del punto di consegna, rimozione degli impedimenti all’accesso, ripristino della leggibilità del contatore e predisposizione di un punto di prelievo subito a valle. Aggiornamento della posizione sullo schema della rete.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Foto del punto di consegna e schema aggiornato',
    defaultVerifica: 'Lettura del contatore e prelievo eseguibili senza opere provvisorie',
    fonte: NO_SOURCE
  },
  {
    id: 'AC-AFS-07',
    category: 'afs',
    categoryLabel: 'Rete Acqua Fredda (AFS)',
    title: 'Sezionamento provvisorio delle derivazioni non protette',
    description: 'Chiusura provvisoria e segnalata delle derivazioni prive di protezione dal riflusso, fino alla posa del dispositivo antiriflusso. La rete antincendio è esclusa: non va intercettata senza il benestare di chi ne ha la responsabilità.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 7 giorni',
    defaultEvidenza: 'Elenco delle derivazioni chiuse, con data e foto',
    defaultVerifica: 'Derivazioni chiuse e segnalate alla verifica successiva',
    defaultFrequenza: 'Controllo mensile della chiusura',
    fonte: NO_SOURCE
  },
  {
    id: 'AC-ACS-07',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Scambiatori ispezionabili e protetti dal riflusso',
    description: 'Adeguamento degli scambiatori per consentirne l’ispezione e la pulizia, con intercettazione e protezione dal riflusso a monte. Se lo scambiatore non è adeguabile, sostituzione con un modello ispezionabile. Dopo l’intervento, disinfezione dell’impianto ACS.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 90 giorni',
    defaultEvidenza: 'Rapporto d’intervento, foto e verbale di disinfezione',
    defaultVerifica: 'Scambiatore ispezionato e prova del dispositivo antiriflusso favorevole',
    fonte: 'Linee guida 2015, pag. 58, lett. d; Rapporti ISTISAN 22/32, pagg. 59 e 63'
  },
  {
    id: 'AC-ACS-08',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Estensione del ricircolo o accorciamento dei tratti ACS non ricircolati',
    description: 'Estensione della rete di ricircolo fino in prossimità dei punti d’uso oppure modifica dei percorsi per ridurre al minimo i tratti non ricircolati, con successivo bilanciamento della rete.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 90 giorni',
    defaultEvidenza: 'Schema aggiornato e scheda di bilanciamento',
    defaultVerifica: 'T di erogazione > 50 °C ai terminali interessati, a regime, e ritorno ≥ 50 °C',
    fonte: 'Linee guida 2015, pagg. 54-55; Rapporti ISTISAN 22/32, pagg. 83 e 88'
  },
  {
    id: 'AC-ACS-09',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Coibentazione di linee e accumuli ACS',
    description: 'Ripristino o realizzazione dell’isolamento termico sulle linee ACS e di ricircolo scoperte o deteriorate e sugli accumuli, comprese le coperture, con separazione dalle tubazioni di acqua fredda.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 90 giorni',
    defaultEvidenza: 'Foto dei tratti e degli accumuli coibentati',
    defaultVerifica: 'Nuova misura negli stessi punti, a regime: accumulo ≥ 60 °C, terminali > 50 °C, ritorno ≥ 50 °C',
    fonte: 'Linee guida 2015, pagg. 54-55; Rapporti ISTISAN 22/32, pag. 84'
  },
  {
    id: 'AC-ACS-10',
    category: 'acs',
    categoryLabel: 'Rete Acqua Calda (ACS)',
    title: 'Accumulo ispezionabile all’interno',
    description: 'Realizzazione di un’apertura di ispezione sull’accumulo, se il costruttore la consente, oppure sostituzione con un modello dotato di boccaporto o flangia, dimensionato sul fabbisogno reale.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 180 giorni',
    defaultEvidenza: 'Rapporto d’intervento e scheda tecnica dell’accumulo',
    defaultVerifica: 'Ispezione interna eseguita e documentata',
    fonte: 'Linee guida 2015, pag. 54; Rapporti ISTISAN 22/32, pag. 83'
  },
  {
    id: 'AC-TERM-04',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Eliminazione o riconfigurazione delle linee a scarso utilizzo',
    description: 'Rimozione dei punti e delle linee non più necessari, con distacco alla derivazione. Per quelli che servono: accorciamento o collegamento in serie a un’utenza di uso quotidiano, oppure dispositivo automatico di ricambio dell’acqua.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 180 giorni',
    defaultEvidenza: 'Schema aggiornato, foto e scheda dei dispositivi installati',
    defaultVerifica: 'Nessun punto senza ricambio d’acqua almeno settimanale alla verifica successiva',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 83-84 e 88; Linee guida 2015, pag. 58, lett. f'
  },
  {
    id: 'AC-TERM-05',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Ripristino della portata ai terminali',
    description: 'Ricerca della causa della portata insufficiente (ostruzioni, incrostazioni, regolazioni, pressione, diametri) e correzione, compresa la sostituzione dei tratti ostruiti o sottodimensionati e il bilanciamento della rete.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Rapporto d’intervento con causa accertata',
    defaultVerifica: 'Nuova misura della portata negli stessi punti, anche con prelievi contemporanei',
    fonte: 'Linee guida 2015, pag. 55; Rapporti ISTISAN 22/32, pag. 118'
  },
  {
    id: 'AC-TERM-06',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Censimento e manutenzione dei terminali elettronici',
    description: 'Censimento dei rubinetti elettronici, pulizia o sostituzione dei filtri interni e delle elettrovalvole con portata ridotta, programma di manutenzione secondo il costruttore. Dove il ristagno interno non è controllabile, sostituzione con rubinetti manuali.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Elenco dei terminali e schede di manutenzione',
    defaultVerifica: 'Portata regolare e filtri puliti alla verifica successiva',
    fonte: 'Linee guida 2015, pag. 59, lett. l, per la pulizia dei terminali; resto proposta tecnica'
  },
  {
    id: 'AC-TERM-07',
    category: 'terminali',
    categoryLabel: 'Terminali & Flussaggi',
    title: 'Censimento e manutenzione di beverini ed erogatori con filtro o serbatoio',
    description: 'Censimento degli apparecchi, sostituzione dei filtri alla scadenza, sanificazione di serbatoi e circuiti secondo il costruttore e registrazione. Rimozione degli apparecchi non più usati o non sanificabili.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Elenco degli apparecchi e schede di sostituzione e sanificazione',
    defaultVerifica: 'Filtri in corso di validità e sanificazioni registrate alla verifica successiva',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 60, 63 e 83'
  },
  {
    id: 'AC-DIS-04',
    category: 'disinfezione',
    categoryLabel: 'Trattamento & Disinfezione',
    title: 'Bonifica dell’impianto e rimozione della causa della contaminazione da Legionella',
    description: 'Applicazione degli interventi previsti dalla tabella delle Linee guida 2015 per la concentrazione riscontrata, compresa la disinfezione quando richiesta. Nello stesso intervento, ricerca della causa (temperature, ristagni, rami morti, accumuli, terminali, trattamento) e sua correzione. La sola disinfezione, senza interventi sulla causa, non è risolutiva. Durante la bonifica l’uso dell’acqua va interdetto e segnalato.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Bonifica immediata / causa entro 30 giorni',
    defaultEvidenza: 'Verbale di bonifica, relazione sulla causa accertata e sugli interventi eseguiti',
    defaultVerifica: 'Campionamento negli stessi punti dopo circa 48 ore dalla messa a regime e controlli successivi secondo le Linee guida 2015',
    fonte: 'Linee guida 2015, pagg. 34-36 e 136; Rapporti ISTISAN 22/32, pagg. 89-90'
  },
  {
    id: 'AC-DIS-05',
    category: 'disinfezione',
    categoryLabel: 'Trattamento & Disinfezione',
    title: 'Disinfezione in continuo a compensazione',
    description: 'Trattamento disinfettante in continuo, compatibile con materiali e potabilità, a compensazione della misura che manca o non è ancora completata. La scelta va motivata nella valutazione del rischio. Se il trattamento altera la potabilità, vanno limitati gli usi e informati gli utenti.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Scheda dell’impianto di dosaggio e registro del residuo',
    defaultVerifica: 'Residuo e pH nel campo previsto ai punti distali e campioni conformi',
    defaultFrequenza: 'Dosaggio continuo; controllo del residuo con la cadenza del piano',
    fonte: 'Linee guida 2015, pagg. 53, 55, 58-59 e 139-140'
  },
  {
    id: 'AC-DIS-06',
    category: 'disinfezione',
    categoryLabel: 'Trattamento & Disinfezione',
    title: 'Sostituzione dei prodotti di trattamento non idonei',
    description: 'Interruzione dell’uso di biocidi non autorizzati per l’acqua potabile (PT5) e di prodotti a base di polifosfati nel circuito sanitario. Sostituzione con prodotti o sistemi idonei, con scheda di sicurezza e scheda tecnica disponibili, risciacquo della rete e ritaratura. Per la protezione dal calcare, scelta di un’alternativa conforme alla UNI 8065.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Schede dei nuovi prodotti e verbale di sostituzione',
    defaultVerifica: 'Prodotti in uso corrispondenti alle schede e residuo nei limiti',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 30, 63 e 96'
  },
  {
    id: 'AC-DIS-07',
    category: 'disinfezione',
    categoryLabel: 'Trattamento & Disinfezione',
    title: 'Sospensione del dosaggio e limitazione d’uso dell’acqua trattata',
    description: 'Sospensione del prodotto non idoneo, se il tecnico accerta che non aumenta il rischio microbiologico, e limitazione degli usi potabili e alimentari con avviso agli utenti, fino alla sostituzione.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 48 ore',
    defaultEvidenza: 'Avviso esposto e annotazione nel registro',
    defaultVerifica: 'Limitazioni rispettate alla verifica successiva',
    defaultFrequenza: 'Fino alla sostituzione del prodotto',
    fonte: 'Linee guida 2015, pag. 53'
  },
  {
    id: 'AC-SPEC-11',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Accertamento dei materiali e sostituzione di quelli non idonei',
    description: 'Identificazione dei materiali delle condutture con ispezione, documentazione e, dove il piombo non è escluso, prelievo e analisi. Sostituzione dei componenti non idonei con materiali conformi all’art. 10 del D.Lgs. 18/2023 (D.M. 174/2004 fino al 31/12/2026).',
    defaultPriorita: 'Media',
    defaultScadenza: 'Accertamento entro 60 giorni',
    defaultEvidenza: 'Elenco dei materiali con documentazione e referti; dichiarazioni di conformità dei componenti sostituiti',
    defaultVerifica: 'Materiali noti per tutti i tratti e analisi del piombo entro il valore di parametro',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 59, 95-96 e 130-131; D.Lgs. 18/2023, art. 10'
  },
  {
    id: 'AC-SPEC-12',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Ricollocazione o schermatura delle sorgenti di aerosol',
    description: 'Valutazione delle distanze tra torri, nebulizzatori e altre sorgenti di aerosol, prese d’aria e aree frequentate. Spostamento della sorgente o della presa d’aria se le distanze di riferimento non sono rispettate: scarico almeno 2 m sopra gli elementi da proteggere oppure almeno 20 m in orizzontale.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 180 giorni',
    defaultEvidenza: 'Planimetria quotata prima e dopo l’intervento',
    defaultVerifica: 'Distanze misurate e conformi al riferimento, tenuto conto dei venti dominanti',
    fonte: 'Linee guida 2015, pagg. 55 e 57'
  },
  {
    id: 'AC-SPEC-13',
    category: 'speciali',
    categoryLabel: 'Materiali & Impianti Speciali',
    title: 'Cautele d’uso dell’acqua in presenza di piombo',
    description: 'Scorrimento dell’acqua per alcuni minuti dopo un ristagno di circa 4 ore o più, divieto di usare acqua calda del rubinetto per bere o cucinare, acqua alternativa per gestanti, neonati, bambini sotto i 6 anni e persone con insufficienza renale o ipertensione. Avviso agli utenti.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 48 ore',
    defaultEvidenza: 'Avviso esposto e distribuito',
    defaultVerifica: 'Avviso presente e conosciuto dagli utenti alla verifica successiva',
    defaultFrequenza: 'Dopo ogni ristagno di circa 4 ore o più',
    fonte: 'Rapporti ISTISAN 22/32, pag. 130 (soluzione temporanea)'
  },
  {
    id: 'AC-GEST-07',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Campionamento ravvicinato per Legionella fino alla soluzione',
    description: 'Ricerca di Legionella subito e poi ogni mese per i primi sei mesi, nei punti interessati dalla criticità, finché le misure correttive non sono completate. In seguito, frequenza definita dalla valutazione del rischio.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Primo prelievo entro 15 giorni',
    defaultEvidenza: 'Rapporti di prova di laboratorio accreditato',
    defaultVerifica: 'Risultati conformi al criterio applicabile; in caso contrario, intervento immediato',
    defaultFrequenza: 'Mensile per i primi sei mesi',
    fonte: 'Linee guida 2015, pagg. 34-35'
  },
  {
    id: 'AC-GEST-08',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Messa fuori servizio temporanea dell’impianto o del punto',
    description: 'Arresto dell’impianto o chiusura del punto che genera aerosol o eroga acqua non controllata, con cartello, finché la criticità non è risolta. Prima della riattivazione: svuotamento, pulizia e disinfezione.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 48 ore',
    defaultEvidenza: 'Verbale di fuori servizio e foto del cartello',
    defaultVerifica: 'Impianto fermo e segnalato; riattivazione solo dopo verbale di disinfezione',
    defaultFrequenza: 'Fermo continuo; controllo mensile di chiusura e cartello',
    fonte: 'Linee guida 2015, pag. 63 (disattivazione delle attrezzature non essenziali)'
  },
  {
    id: 'AC-GEST-09',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Rilievo della rete, schema idraulico aggiornato e censimento degli impianti',
    description: 'Rilievo della rete reale e redazione dello schema aggiornato, con punto di consegna, accumuli, sistemi di produzione dell’ACS per ciascun comparto, colonne, ricircolo, tratti dismessi, valvole e punti di prelievo. Registrazione delle modifiche degli ultimi 12 mesi e aggiornamento a ogni modifica successiva.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Schema idraulico datato e firmato',
    defaultVerifica: 'Confronto a campione dello schema con la rete',
    fonte: 'Linee guida 2015, pagg. 54-55 e 62; Rapporti ISTISAN 22/32, pagg. 31, 56 e 59'
  },
  {
    id: 'AC-GEST-10',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Censimento ed eliminazione di rami morti e punti poco usati',
    description: 'Ricerca sul posto di rami morti, tratti dismessi, punti stagionali o in locali non occupati. Riporto sullo schema ed eliminazione o riconfigurazione di quelli trovati.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Censimento entro 30 giorni, eliminazione entro 90',
    defaultEvidenza: 'Elenco e schema con i tratti individuati e l’esito per ciascuno',
    defaultVerifica: 'Sopralluogo di riscontro su tutti i tratti dell’elenco',
    fonte: 'Linee guida 2015, pagg. 33 e 54; Rapporti ISTISAN 22/32, pagg. 83-84 e 88'
  },
  {
    id: 'AC-GEST-11',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Locali prioritari: punti d’uso, gestore e piano',
    description: 'Identificazione dei locali prioritari e dei relativi punti di erogazione, individuazione del gestore responsabile e adozione del documento previsto per la classe. Separazione dei punti prioritari nel censimento e nel programma di controllo.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Entro 60 giorni',
    defaultEvidenza: 'Elenco dei locali e dei punti, atto di individuazione del gestore, piano',
    defaultVerifica: 'Punti prioritari distinti nel censimento e controlli registrati',
    fonte: 'D.Lgs. 18/2023, art. 9 e All. VIII; Rapporti ISTISAN 22/32, pag. 1'
  },
  {
    id: 'AC-GEST-12',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Piano di manutenzione dedicato per fontane, vasche, riuniti e piscine',
    description: 'Per ciascun impianto presente: piano con pulizia, disinfezione, ricambio dell’acqua, controlli, frequenze, responsabile e registrazioni.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 45 giorni',
    defaultEvidenza: 'Piano approvato e prime registrazioni per ciascun impianto',
    defaultVerifica: 'Attività del piano eseguite e registrate alla verifica successiva',
    fonte: 'Linee guida 2015, pagg. 59, lett. o, 62, 66 e 130-131'
  },
  {
    id: 'AC-GEST-13',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Controllo e registrazione mensile delle temperature',
    description: 'Programma di misura mensile delle temperature di acqua fredda, accumuli, ricircolo e terminali rappresentativi, con strumento tarato, punti fissi, registro e azione prevista in caso di valore fuori soglia.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Programma e registro delle temperature',
    defaultVerifica: 'Registrazioni complete per tre mesi consecutivi',
    fonte: 'Rapporti ISTISAN 22/32, pagg. 87-88 (controllo almeno semestrale); cadenza mensile come proposta tecnica'
  },
  {
    id: 'AC-GEST-14',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Qualifica documentata di chi esegue pulizie e disinfezioni',
    description: 'Verifica dei requisiti di imprese e operatori prima dell’incarico: abilitazione dove prevista dal D.M. 37/2008, formazione igienico-sanitaria e addestramento all’uso dei prodotti. Conservazione dei documenti.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 30 giorni',
    defaultEvidenza: 'Fascicolo con abilitazioni e attestati',
    defaultVerifica: 'Documenti completi per ogni intervento registrato',
    fonte: 'Rapporti ISTISAN 22/32, pag. 98'
  },
  {
    id: 'AC-GEST-15',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Indagine ambientale e revisione della valutazione dopo un caso di legionellosi',
    description: 'Verifica dei casi con il gestore e l’autorità sanitaria, controllo di funzionamento e manutenzione degli impianti idrici e aeraulici, campionamento dei punti collegati all’esposizione, bonifica se risultano contaminazioni e correzione della causa. Revisione urgente della valutazione del rischio. Il riscontro ambientale non prova da solo il nesso con il caso.',
    defaultPriorita: 'Alta / Urgente',
    defaultScadenza: 'Immediata / entro 7 giorni',
    defaultEvidenza: 'Relazione d’indagine, referti e valutazione revisionata',
    defaultVerifica: 'Campioni di controllo conformi e indicazioni dell’autorità sanitaria attuate',
    fonte: 'Linee guida 2015, pagg. 34 e 51'
  },
  {
    id: 'AC-GEST-16',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Verifica del dimensionamento sull’uso reale',
    description: 'Rilievo di presenze, destinazione d’uso e consumi, confronto con accumuli, tubazioni e ricircolo e adeguamento dei componenti sovradimensionati o insufficienti.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Entro 90 giorni',
    defaultEvidenza: 'Relazione di verifica e rapporto degli adeguamenti',
    defaultVerifica: 'Temperature e ricambio dell’acqua regolari nelle condizioni d’uso reali',
    fonte: 'Linee guida 2015, pag. 55; Rapporti ISTISAN 22/32, pagg. 53 e 83'
  },
  {
    id: 'AC-GEST-17',
    category: 'gestione',
    categoryLabel: 'Gestione & Analisi',
    title: 'Procedura scritta per i periodi di fermo e il riavvio',
    description: 'Calendario dei fermi e procedura di riavvio: pulizia di serbatoi e rubinetteria, disinfezione dell’intera rete, scorrimento prolungato da tutti i punti e campionamento prima della riapertura.',
    defaultPriorita: 'Media',
    defaultScadenza: 'Prima del prossimo fermo / entro 45 giorni',
    defaultEvidenza: 'Procedura approvata e registrazione del primo riavvio',
    defaultVerifica: 'Referti e registrazioni disponibili prima della riapertura',
    fonte: 'Linee guida 2015, pagg. 35 e 59, lett. m'
  }
];

