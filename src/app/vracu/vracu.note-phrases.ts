/**
 * Frasi proposte per la nota di un «No», una serie per domanda.
 *
 * Ogni frase è uno dei motivi per cui la risposta a quella domanda è «No»: la sceglie il tecnico, che ha visto.
 * `precisa` non entra mai nella nota: ricorda che cosa aggiungere perché il rilievo sia verificabile.
 * Le frasi non contengono misure, date o luoghi: quelli vengono dai dati (vracu.note-suggestions) o dal tecnico.
 */
export interface NoPhrases { frasi: string[]; precisa: string }

const DOVE = 'dove e quanti punti';
const TRATTO = 'edificio, piano, linea e lunghezza indicativa del tratto';

const deadLeg = (linea: string): NoPhrases => ({ frasi: [`Presenti rami morti sulla rete ${linea}`], precisa: `${TRATTO}; se è intercettabile a monte (Sez. 8.5)` });
const lowUse = (linea: string): NoPhrases => ({
  frasi: [`Presenti linee ${linea} a limitato utilizzo`, `Rilevato rallentamento del flusso su linee ${linea}`],
  precisa: `${TRATTO}; frequenza d’uso (Sez. 8.5)`
});
const exposed = (linea: string): NoPhrases => ({
  frasi: [`Presenti tratti ${linea} esterni`, `Presenti tratti ${linea} non isolati termicamente`, `Isolamento termico dei tratti ${linea} insufficiente o danneggiato`],
  precisa: TRATTO
});
const plan = (cosa: string): NoPhrases => ({
  frasi: [`Nessun piano di manutenzione specifico per ${cosa}`, `Piano di manutenzione per ${cosa} esistente ma non applicato`, `Il piano di manutenzione per ${cosa} non prevede pulizia e disinfezione adeguate`],
  precisa: 'numero e posizione degli impianti, documenti chiesti e a chi'
});
const DOCUMENTI = 'quale documento è stato chiesto, a chi e in che data';

export const NO_PHRASES: Record<string, NoPhrases> = {
  'FR.AF.1': { frasi: ['Pulizia almeno annuale dei serbatoi AFS non effettuata e nessuna azione di controllo alternativa'], precisa: 'data dell’ultima pulizia, se nota, e serbatoi interessati' },
  'FR.AF.2': deadLeg('AFS'),
  'FR.AF.3': lowUse('AFS'),
  'FR.AF.4': exposed('AFS'),
  'FR.AF.5': { frasi: ['Temperatura di erogazione dell’acqua fredda non inferiore a 20 °C in uno o più punti', 'Nessun monitoraggio delle temperature dell’acqua fredda ai punti di erogazione'], precisa: 'punto, valore in °C e tempo di scorrimento (Sez. 8.1)' },
  'FR.AF.6': { frasi: ['Temperatura di stoccaggio dell’acqua fredda non inferiore a 20 °C', 'Nessun monitoraggio della temperatura di stoccaggio dell’acqua fredda'], precisa: 'serbatoio e valore in °C (Sez. 8.7)' },
  'FR.AC.1': { frasi: ['Spurgo regolare dalla valvola di fondo non effettuato', 'Spurgo dalla valvola di fondo eseguito senza una frequenza regolare', 'Accumulo ACS senza valvola di fondo utilizzabile per lo spurgo'], precisa: 'quale accumulo e chi ha riferito l’informazione' },
  'FR.AC.2': { frasi: ['Disinfezione almeno semestrale degli accumuli ACS non effettuata e nessuna azione di controllo alternativa adeguata'], precisa: 'data dell’ultima disinfezione, se nota, e accumuli interessati' },
  'FR.AC.3': deadLeg('ACS'),
  'FR.AC.4': lowUse('ACS'),
  'FR.AC.5': exposed('ACS'),
  'FR.AC.6': { frasi: ['Temperatura di erogazione dell’acqua calda non superiore a 50 °C in uno o più punti', 'Nessun monitoraggio delle temperature dell’acqua calda ai punti di erogazione'], precisa: 'punto, valore in °C e tempo di scorrimento (Sez. 8.1)' },
  'FR.AC.7': { frasi: ['Temperatura di stoccaggio dell’acqua calda non superiore a 60 °C', 'Nessun monitoraggio della temperatura di stoccaggio dell’acqua calda', 'Temperatura al fondo dell’accumulo non misurabile: superamento dei 60 °C non dimostrato'], precisa: 'accumulo, punto di misura e valore in °C (Sez. 8.7)' },
  'FR.TC.1': { frasi: ['Nessun trattamento biocida applicato alla torre o al condensatore'], precisa: 'quale torre o condensatore' },
  'FR.TC.2': { frasi: ['Nessun trattamento contro corrosioni e incrostazioni', 'Trattamento applicato solo contro le corrosioni', 'Trattamento applicato solo contro le incrostazioni'], precisa: 'quale torre o condensatore' },
  'FR.TC.3': { frasi: ['Pulizia e disinfezione shock non effettuate', 'Pulizia e disinfezione shock effettuate con frequenza inferiore a quella semestrale'], precisa: 'data dell’ultimo intervento e documento che lo attesta' },
  'FR.IA.1': { frasi: ['Nessun sistema di disinfezione o procedura equivalente per l’acqua di umidificazione'], precisa: 'quali UTA' },
  'FR.IA.2': { frasi: ['Nessun programma di ispezione, pulizia e sanificazione degli impianti aeraulici', 'Il programma degli impianti aeraulici non comprende tutte le attività di ispezione, pulizia e sanificazione'], precisa: DOCUMENTI },
  'FR.RO': plan('i riuniti odontoiatrici'),
  'FR.PI': plan('le piscine'),
  'FR.VI': plan('le vasche idromassaggio'),
  'FR.IR': { frasi: ['Irrigazione a spruzzo in funzione in orari con presenza di persone', 'Nessun criterio di orario o modalità per limitare l’esposizione all’aerosol dell’irrigazione'], precisa: 'orari di funzionamento, zone servite e distanza dai percorsi' },
  'FR.FO': plan('le fontane'),

  A1: { frasi: ['Punto di consegna non individuato', 'Punto di consegna non accessibile', 'Contatore non leggibile', 'Contatore assente'], precisa: 'posizione e motivo dell’impedimento' },
  A2: { frasi: ['Schemi idraulici non disponibili', 'Schemi idraulici disponibili ma non aggiornati'], precisa: DOCUMENTI },
  A3: { frasi: ['Materiale delle condutture non noto', 'Materiale rilevato non coerente con la documentazione disponibile'], precisa: 'tratti interessati e materiale osservato' },
  A4: exposed('AFS'),
  A5: { frasi: ['Tubazioni AFS affiancate a tubazioni calde senza separazione né coibentazione'], precisa: 'cavedio o controsoffitto e lunghezza indicativa' },
  A6: { frasi: ['Censimento dei rami morti e delle linee dismesse non eseguito', 'Censimento dei rami morti e delle linee dismesse incompleto'], precisa: 'parti della rete non censite e motivo' },
  A7: { frasi: ['Derivazioni verso circuiti non potabili senza protezione dal riflusso', 'Dispositivi antiriflusso presenti ma non verificati'], precisa: 'circuito servito e posizione della derivazione' },
  A8: { frasi: ['Portata insufficiente a uno o più terminali provati', 'Portata insufficiente con prelievo contemporaneo su più punti'], precisa: 'terminale e valore in l/min (Sez. 8.2)' },
  A9: { frasi: ['Coperture dei serbatoi AFS non integre o non posizionate', 'Sfiati dei serbatoi AFS non protetti', 'Depositi visibili nei serbatoi AFS'], precisa: 'quale serbatoio, con foto' },
  A10: { frasi: ['Nessun documento attesta svuotamento e pulizia annuali dei serbatoi AFS', 'Documenti di pulizia dei serbatoi AFS presenti ma con cadenza superiore all’anno'], precisa: DOCUMENTI },
  A11: { frasi: ['Disconnettore non installato al punto di consegna', 'Dispositivo installato diverso dal disconnettore previsto'], precisa: 'dispositivo osservato e posizione' },

  B1: { frasi: ['Modalità di produzione dell’ACS non nota per uno o più comparti', 'Modalità di produzione dell’ACS nota ma non documentata'], precisa: 'comparti interessati' },
  B2: { frasi: ['Accumuli ACS senza valvola di fondo', 'Valvola di fondo presente ma non accessibile', 'Valvola di fondo presente ma non manovrabile'], precisa: 'quale accumulo' },
  B3: { frasi: ['Accumuli ACS non coibentati', 'Coibentazione degli accumuli ACS danneggiata', 'Coperture degli accumuli ACS non integre'], precisa: 'quale accumulo ed estensione, con foto' },
  B4: { frasi: ['Nessun pozzetto, termometro o valvola che permetta la misura al fondo dell’accumulo', 'Fondo dell’accumulo non accessibile per la misura'], precisa: 'quale accumulo; B5 va su No oppure N.A. con nota' },
  B5: { frasi: ['Temperatura nel punto più freddo dell’accumulo inferiore a 60 °C', 'Fondo dell’accumulo non misurabile: rispetto dei 60 °C non dimostrato'], precisa: 'accumulo, punto di misura e valore in °C (Sez. 8.7)' },
  B6: { frasi: ['Temperatura di erogazione inferiore a 50 °C in uno o più terminali provati'], precisa: 'terminale, valore in °C e tempo di scorrimento (Sez. 8.1)' },
  B7: { frasi: ['Rete di ricircolo ACS assente', 'Rete di ricircolo ACS non bilanciata', 'Pompe di ricircolo non in funzione al momento del sopralluogo'], precisa: 'pompe o colonne interessate (Sez. 8.6)' },
  B8: { frasi: ['Temperatura alla base di una o più colonne di ricircolo inferiore a 50 °C'], precisa: 'colonna e valore in °C (Sez. 8.6)' },
  B9: { frasi: ['Scambiatori non ispezionabili', 'Scambiatori senza disconnessione idraulica a monte'], precisa: 'quale scambiatore' },
  B10: { frasi: ['Miscelatori termostatici non censiti', 'Miscelatori termostatici non tarati', 'Tratto a valle dei miscelatori di lunghezza eccessiva'], precisa: 'quali miscelatori e lunghezza del tratto (Sez. 8-ter)' },
  B11: { frasi: ['Presenti tratti ACS non ricircolati di lunghezza significativa'], precisa: TRATTO },
  B12: { frasi: ['Nessun documento attesta spurgo e disinfezione semestrale degli accumuli ACS', 'Documentato lo spurgo ma non la disinfezione semestrale', 'Documentata la disinfezione semestrale ma non lo spurgo periodico'], precisa: DOCUMENTI },
  B13: { frasi: ['Accumuli ACS senza boccaporto o flangia di ispezione'], precisa: 'quale accumulo; la disinfezione si esegue per risciacquo dinamico' },
  B14: { frasi: ['Accumuli ACS senza valvole di sezionamento', 'Accumuli ACS intercettabili solo a monte', 'Accumuli ACS intercettabili solo a valle'], precisa: 'quale accumulo' },

  C1: { frasi: ['Filtri assenti', 'Filtri non ispezionabili', 'Filtri con sedimenti visibili'], precisa: 'quale filtro (Sez. 8.3)' },
  C2: { frasi: ['Nessun documento attesta pulizia o sostituzione periodica dei filtri'], precisa: DOCUMENTI },
  C3: { frasi: ['Perdita di carico del filtro fuori dai valori del costruttore'], precisa: 'filtro, valore misurato e valore del costruttore' },
  C4: { frasi: ['Addolcitore non in funzione', 'Ciclo di rigenerazione dell’addolcitore non funzionante', 'Autodisinfezione dell’addolcitore assente o non funzionante'], precisa: 'quale addolcitore' },
  C5: { frasi: ['Catino del sale non pulito', 'Catino del sale non disinfettato periodicamente', 'Quantità di sale non adeguata'], precisa: 'condizioni osservate, con foto' },
  C6: { frasi: ['Durezza residua a valle dell’addolcitore inferiore a 15 °f'], precisa: 'valore in °f e punto di prelievo (Sez. 8.3)' },
  C7: { frasi: ['Prodotto non in linea nella stazione di dosaggio', 'Dosaggio non tarato', 'Dosaggio non verificato'], precisa: 'stazione e prodotto' },
  C8: { frasi: ['Scheda di sicurezza del biocida non disponibile', 'Biocida non autorizzato per acque destinate al consumo umano'], precisa: 'nome commerciale e numero di registrazione del prodotto' },
  C9: { frasi: ['Disinfettante residuo non misurabile ai punti distali', 'Disinfettante residuo in concentrazione non compatibile con la potabilità'], precisa: 'punto, agente e valore in mg/l (Sez. 8.4)' },
  C10: { frasi: ['Presente dosaggio di prodotti a base di polifosfati nel circuito sanitario'], precisa: 'prodotto e posizione del dosatore' },

  D1: { frasi: ['Rompigetto non puliti', 'Rompigetto con incrostazioni', 'Rompigetto con annerimenti'], precisa: DOVE },
  D2: { frasi: ['Soffioni, flessibili o rosette delle docce non puliti', 'Soffioni, flessibili o rosette delle docce calcificati'], precisa: DOVE },
  D3: { frasi: ['Nessun documento attesta pulizia e sostituzione dei rompigetto', 'Documentata la pulizia trimestrale ma non la sostituzione semestrale'], precisa: DOCUMENTI },
  D4: { frasi: ['Terminali elettronici non censiti', 'Filtri interni dei terminali elettronici non manutenuti', 'Portata ridotta ai terminali elettronici'], precisa: DOVE },
  D5: { frasi: ['Erogatori a scarso utilizzo, stagionali o in locali non occupati non censiti', 'Censimento degli erogatori a scarso utilizzo incompleto'], precisa: 'zone non censite e motivo' },
  D6: { frasi: ['Nessuna procedura di flussaggio documentata', 'Procedura di flussaggio documentata ma non applicata', 'Flussaggi eseguiti ma non registrati'], precisa: DOCUMENTI },
  D7: { frasi: ['Beverini o erogatori con filtro o serbatoio non censiti', 'Beverini o erogatori con filtro o serbatoio non manutenuti'], precisa: 'quali apparecchi e dove' },
  D8: { frasi: ['Punti di erogazione dei locali prioritari non identificati', 'Punti dei locali prioritari non distinti nel censimento'], precisa: 'quali locali' },
  D9: { frasi: ['Terminali con segni di usura', 'Terminali con segni di corrosione'], precisa: `${DOVE}, con foto` },

  E1: { frasi: ['UTA con umidificazione ad acqua liquida senza disinfezione né procedura equivalente'], precisa: 'quali UTA' },
  E2: { frasi: ['Linea di carico dell’umidificazione non disconnessa nei mesi di fermo'], precisa: 'quali UTA' },
  E3: { frasi: ['Sezione di umidificazione non pulita', 'Biofilm o incrostazioni nella sezione di umidificazione', 'Ristagno d’acqua nella sezione di umidificazione'], precisa: 'quali UTA, con foto' },
  E4: { frasi: ['Vaschetta della condensa con acqua stagnante', 'Scarico della condensa non corretto'], precisa: 'quali UTA, con foto' },
  E5: { frasi: ['Separatore di gocce non integro', 'Separatore di gocce non efficiente'], precisa: 'quali UTA' },
  E6: { frasi: ['Nessun programma documentato di ispezione, pulizia e sanificazione degli impianti aeraulici'], precisa: DOCUMENTI },
  E7: { frasi: ['Bacino della torre o del condensatore non pulito', 'Ugelli o pacchi di scambio non puliti', 'Separatori di gocce della torre non efficienti'], precisa: 'quale torre o condensatore, con foto' },
  E8: { frasi: ['Trattamento biocida in continuo non attivo', 'Trattamento anticorrosivo e antincrostante non attivo', 'Trattamenti attivi ma non documentati'], precisa: 'quale torre o condensatore' },
  E9: { frasi: ['Posizione dei sistemi che producono aerosol non valutata rispetto a prese d’aria e ambienti frequentati'], precisa: 'quali sistemi e distanza dalle prese d’aria' },
  E10: { frasi: ['Irrigazione a spruzzo in funzione in orario diurno'], precisa: 'orari e zone servite' },
  E11: { frasi: ['Nessun piano di manutenzione specifico per gli impianti presenti', 'Piano di manutenzione non esteso a tutti gli impianti presenti'], precisa: 'quali impianti: fontane, vasche, riuniti o piscine' },

  F1: { frasi: ['Piano di autocontrollo assente', 'Piano di autocontrollo esistente ma non applicato'], precisa: DOCUMENTI },
  F2: { frasi: ['Registro d’igiene e manutenzione assente', 'Registro d’igiene e manutenzione non aggiornato', 'Registrazioni non tracciabili'], precisa: 'data dell’ultima registrazione vista' },
  F3: { frasi: ['Rapporti di prova dei campionamenti precedenti non disponibili', 'Nessun campionamento precedente'], precisa: DOCUMENTI },
  F4: { frasi: ['Temperature dell’acqua sanitaria non controllate', 'Temperature controllate ma non registrate', 'Temperature registrate con cadenza superiore al mese'], precisa: DOCUMENTI },
  F5: { frasi: ['Personale non formato sul rischio legionella', 'Formazione dichiarata ma non documentata'], precisa: 'figure interessate' },
  F6: { frasi: ['Risultano casi di legionellosi associati alla struttura'], precisa: 'periodo e provvedimenti adottati, senza dati identificativi delle persone' },
  F7: { frasi: ['Modifiche e interventi degli ultimi 12 mesi non noti', 'Modifiche e interventi degli ultimi 12 mesi noti ma non documentati'], precisa: 'chi ha fornito l’informazione' },
  F8: { frasi: ['Gestore dei locali prioritari non identificato', 'Gestore dei locali prioritari senza piano di autocontrollo proprio'], precisa: 'quali locali' },
  F9: { frasi: ['Affollamento o destinazione d’uso reali non noti', 'Uso reale non coerente con il dimensionamento dell’impianto'], precisa: 'presenze dichiarate e parti dell’edificio interessate' },
  F10: { frasi: ['Periodi di inutilizzo o chiusura non noti', 'Procedure di riavvio assenti'], precisa: 'zone e periodi interessati' },
  F11: { frasi: ['Qualifiche di chi esegue pulizia e disinfezione non documentate'], precisa: 'impresa o operatore e documento chiesto' },

  'TMV-1': { frasi: ['Miscelatori non censiti in planimetria', 'Miscelatori censiti senza codice identificativo univoco'], precisa: 'quali miscelatori' },
  'TMV-2': { frasi: ['Temperatura ACS a monte del miscelatore sotto la soglia'], precisa: 'miscelatore e valore in °C' },
  'TMV-3': { frasi: ['Temperatura AFS a monte del miscelatore sopra la soglia'], precisa: 'miscelatore e valore in °C' },
  'TMV-4': { frasi: ['Temperatura miscelata fuori dall’intervallo 38–43 °C', 'Temperatura miscelata non stabile'], precisa: 'miscelatore e valore in °C' },
  'TMV-5': { frasi: ['Tratto a valle del miscelatore superiore a 2 m'], precisa: 'miscelatore e lunghezza in metri' },
  'TMV-6': { frasi: ['Valvole di ritegno del miscelatore senza tenuta', 'Rilevato trafilamento tra ACS e AFS al miscelatore'], precisa: 'miscelatore e come è stato accertato' },
  'TMV-7': { frasi: ['Filtri del miscelatore non puliti o non decalcificati', 'Cartuccia termostatica non ispezionata'], precisa: 'miscelatore e data dell’ultima manutenzione, se nota' },
  'TMV-8': { frasi: ['Prova di blocco fail-safe non eseguita', 'Prova di blocco fail-safe eseguita ma non registrata', 'Prova di blocco fail-safe con esito negativo'], precisa: 'miscelatore e data della prova' }
};
