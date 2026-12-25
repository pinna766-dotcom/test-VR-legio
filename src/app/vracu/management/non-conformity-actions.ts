// Proposte operative da verificare sul posto, non provvedimenti automatici.
const PLAN = 'Predisporre o aggiornare il piano di autocontrollo. Assegnare le verifiche e registrare la prima applicazione.';
const LOG = 'Istituire o aggiornare il registro d’igiene e manutenzione e allegare le evidenze degli interventi.';
const COLD_INSULATION = 'Verificare le fonti di riscaldamento della rete AFS, correggere l’isolamento o la separazione dalle linee calde e ripetere le misure.';
const COLD_TEMP = 'Confermare le temperature AFS, individuare apporti di calore o ristagni, correggerli e registrare le misure di verifica.';
const HOT_STORAGE = 'Misurare la temperatura nel punto più freddo dell’accumulo, creando il punto di misura se manca. Se il valore è sotto 60 °C, far verificare produzione, regolazione e dispersioni e documentare il controllo dopo la correzione.';
const HOT_TERMINALS = 'Ripetere le misure ACS ai terminali coinvolti. Far verificare distribuzione, ricircolo e miscelazione, poi documentare il risultato senza compromettere la protezione antiscottatura.';
const RECIRCULATION = 'Far controllare funzionamento e bilanciamento del ricircolo sulla colonna interessata. Dopo l’intervento, registrare le temperature di mandata e ritorno.';
const DEAD_LEG = 'Mappare il tratto e far valutare la rimozione o l’intercettazione vicino alla derivazione attiva. Aggiornare lo schema e allegare l’evidenza dell’intervento.';
const LOW_USE = 'Eliminare le linee poco usate non più necessarie. Per le altre, accorciarle, collegarle a un’utenza quotidiana o installare un ricambio automatico dell’acqua; registrare l’esito.';
const LOW_USE_CENSUS = 'Censire i punti a scarso utilizzo, stagionali o in locali non occupati ed eliminarli o riconfigurarli.';
const FLUSHING = 'Adottare una procedura scritta di flussaggio dei punti poco usati, applicarla ogni settimana e registrarla.';
const FILTERS = 'Controllare stato e perdita di carico del filtro; eseguire la manutenzione secondo le indicazioni del costruttore e registrare l’esito.';
const TERMINALS = 'Ispezionare e manutenere i terminali interessati. Sostituire le parti deteriorate e registrare l’intervento.';
const TMV = 'Far verificare taratura, stato e protezione antiscottatura della valvola da personale qualificato. Registrare la prova dopo l’intervento.';
const MATERIALS = 'Identificare i componenti interessati, acquisire la documentazione di idoneità e far valutare la sostituzione di quelli non idonei.';
const DEVICE_PLAN = 'Integrare l’apparecchiatura nel piano di manutenzione dedicato; definire responsabile, controlli, registrazioni e verifica di esecuzione.';
const UTA_PLAN = 'Definire e attuare un programma documentato di ispezione e manutenzione per l’unità aeraulica.';
const TOWER_TREATMENT = 'Far verificare da personale qualificato il piano di trattamento della torre e la sua applicazione. Registrare le correzioni e i controlli.';
const IRRIGATION = 'Rivedere orari e modalità di irrigazione per ridurre l’esposizione agli aerosol e documentare la nuova programmazione.';

const CHECKLIST_ACTIONS: Readonly<Record<string, string>> = {
  'FR.AF.1': 'Verificare il programma di pulizia dei serbatoi AFS o la misura sostitutiva adottata. Ripristinare il controllo e registrarne l’esecuzione.',
  'FR.AF.2': DEAD_LEG, 'FR.AF.3': LOW_USE, 'FR.AF.4': COLD_INSULATION,
  'FR.AF.5': COLD_TEMP, 'FR.AF.6': COLD_TEMP,
  'FR.AC.1': 'Verificare la valvola di fondo e ripristinare il programma degli spurghi degli accumuli; registrare gli interventi.',
  'FR.AC.2': 'Far verificare il programma di disinfezione degli accumuli o l’efficacia della misura sostitutiva e documentare la correzione.',
  'FR.AC.3': DEAD_LEG, 'FR.AC.4': LOW_USE,
  'FR.AC.5': 'Verificare le dispersioni sulle linee ACS e ripristinare la coibentazione compromessa; ripetere le misure sulle linee interessate.',
  'FR.AC.6': HOT_TERMINALS, 'FR.AC.7': HOT_STORAGE,
  'FR.TC.1': TOWER_TREATMENT, 'FR.TC.2': TOWER_TREATMENT, 'FR.TC.3': DEVICE_PLAN,
  'FR.IA.1': 'Far verificare il controllo igienico della sezione di umidificazione ad acqua e documentare la misura adottata e la sua verifica.',
  'FR.IA.2': UTA_PLAN,
  'FR.RO': DEVICE_PLAN, 'FR.PI': DEVICE_PLAN, 'FR.VI': DEVICE_PLAN, 'FR.IR': IRRIGATION, 'FR.FO': DEVICE_PLAN,
  A1: 'Identificare e rendere accessibile il punto di consegna; verificare la leggibilità del contatore e aggiornare lo schema.',
  A2: 'Rilevare la configurazione reale della rete, aggiornare gli schemi idraulici e conservarne una copia verificata.',
  A3: MATERIALS, A4: COLD_INSULATION, A5: COLD_INSULATION,
  A6: 'Ispezionare la rete e riportare rami morti e tratti dismessi sullo schema. Far valutare il loro sezionamento.',
  A7: 'Far verificare le protezioni antiriflusso sulle derivazioni e documentare gli interventi e le prove eseguite.',
  A8: 'Ripetere le misure di portata, anche con prelievi contemporanei, e far verificare eventuali ostruzioni o problemi di alimentazione.',
  A9: 'Ispezionare coperture, protezioni e depositi nei serbatoi; ripristinare le protezioni carenti e registrare l’esito.',
  A10: 'Recuperare le evidenze di pulizia dei serbatoi o programmare l’intervento mancante; registrare l’esecuzione.',
  A11: 'Far verificare presenza, idoneità e funzionamento del dispositivo antiriflusso al punto di consegna; documentare il controllo.',
  B1: 'Censire come viene prodotta l’ACS nei comparti serviti e aggiornare schema e inventario.',
  B2: 'Far verificare accessibilità e manovrabilità della valvola di fondo e ripristinarle, se necessario.',
  B3: 'Ripristinare la coibentazione o le coperture degli accumuli dove deteriorate e verificare le dispersioni.',
  B4: 'Far individuare un punto di misura rappresentativo del fondo dell’accumulo e registrare il metodo di verifica.',
  B5: HOT_STORAGE, B6: HOT_TERMINALS, B7: RECIRCULATION, B8: RECIRCULATION,
  B9: 'Far verificare accessibilità e protezione antiriflusso degli scambiatori e documentare gli adeguamenti.',
  B10: TMV, B11: 'Estendere il ricircolo o accorciare i tratti non ricircolati, poi bilanciare la rete e ripetere le misure ai terminali interessati.',
  B12: 'Recuperare le evidenze di spurgo e disinfezione degli accumuli; programmare i controlli mancanti e registrarne l’esecuzione.',
  B13: 'Far definire una modalità di ispezione o manutenzione compatibile con l’accumulo e documentarne l’attuazione.',
  B14: 'Far verificare le valvole di intercettazione a monte e a valle dell’accumulo; ripristinare la possibilità di isolare il componente.',
  C1: FILTERS, C2: FILTERS, C3: FILTERS,
  C4: 'Far verificare il ciclo di rigenerazione e lo stato dell’addolcitore. Registrare intervento e controllo funzionale.',
  C5: 'Far manutenere il contenitore del sale secondo le indicazioni del costruttore e registrare la verifica.',
  C6: 'Ripetere la misura di durezza e far verificare la regolazione dell’addolcitore rispetto alle condizioni di esercizio adottate.',
  C7: 'Far verificare prodotto in linea e funzionamento del dosaggio. Documentare la taratura e i controlli dopo l’intervento.',
  C8: 'Verificare idoneità d’uso e scheda di sicurezza del prodotto. Sottoporre le carenze al gestore e documentare la correzione.',
  C9: 'Ripetere il rilievo ai punti distali e far verificare la distribuzione del trattamento prima di modificare la regolazione.',
  C10: 'Identificare i prodotti effettivamente in uso e farne verificare l’idoneità al circuito; aggiornare la documentazione.',
  D1: TERMINALS, D2: TERMINALS, D3: TERMINALS, D4: TERMINALS, D5: LOW_USE_CENSUS, D6: FLUSHING, D7: DEVICE_PLAN,
  D8: 'Identificare i terminali dei locali prioritari e aggiornare il censimento e le schede di controllo.',
  D9: MATERIALS,
  E1: 'Far verificare la misura di controllo igienico della sezione di umidificazione ad acqua e documentarne l’efficacia.',
  E2: 'Far verificare il sezionamento della linea dell’umidificazione durante il fermo e inserire il controllo nella procedura di riavvio.',
  E3: 'Far verificare e rimuovere le cause di depositi o ristagni nella sezione di umidificazione; registrare l’esito dell’ispezione.',
  E4: 'Individuare la causa del ristagno nella raccolta condensa, ripristinare il drenaggio e verificarlo dopo l’intervento.',
  E5: 'Far controllare il separatore di gocce e ripristinarne l’integrità o l’efficienza, documentando la verifica.',
  E6: UTA_PLAN,
  E7: 'Far ispezionare e manutenere bacino, ugelli, pacchi di scambio e separatori della torre, documentando la verifica finale.',
  E8: TOWER_TREATMENT,
  E9: 'Far valutare la posizione delle sorgenti di aerosol rispetto a prese d’aria e aree frequentate e documentare le misure adottate.',
  E10: IRRIGATION, E11: DEVICE_PLAN,
  F1: PLAN, F2: LOG,
  F3: 'Recuperare i rapporti di prova precedenti, associarli ai punti di prelievo e archiviare le evidenze mancanti.',
  F4: 'Programmare i rilievi termici e predisporre un registro con punto, data, valore e anomalia riscontrata.',
  F5: 'Programmare la formazione degli addetti sulle procedure adottate e registrare partecipazione e contenuti.',
  F6: 'Informare subito il gestore e attivare il percorso di gestione dei casi con i referenti sanitari competenti. Non tentare di attribuire il caso alla struttura sulla sola base del rilievo.',
  F7: 'Ricostruire interventi e modifiche impiantistiche, aggiornare gli schemi e archiviare i rapporti disponibili.',
  F8: 'Identificare il gestore dei locali prioritari e concordare e documentare le responsabilità operative.',
  F9: 'Verificare uso reale, occupazione e dimensionamento della rete; far valutare gli adeguamenti necessari.',
  F10: 'Registrare i periodi di fermo e predisporre una procedura documentata di riavvio e controllo.',
  F11: 'Verificare e documentare qualifica e incarico degli operatori prima degli interventi.',
  'DOC-PIANO-GESTIONE': PLAN, 'DOC-REGISTRO-IGIENE': LOG, 'REMAF-DM174': MATERIALS,
  'REMAF-ARCHIVIO-5ANNI': 'Recuperare i documenti mancanti e organizzare un archivio con responsabilità e tempi di conservazione verificabili.'
};

export function correctiveActionForCheck(code: string): string {
  return Object.hasOwn(CHECKLIST_ACTIONS, code)
    ? CHECKLIST_ACTIONS[code]
    : 'Verificare il requisito e l’evidenza nella sezione di origine, identificare la causa e registrare l’intervento e la prova di efficacia.';
}
