# VR Legio · VRACU

Applicazione Angular con server Node per i sopralluoghi e la preparazione dei rapporti. Il codice si sviluppa dal repository GitHub: Google AI Studio non serve per modificare, compilare o avviare l'app.

## Avvio dal repository

Prerequisiti: Git, Node.js 24 e Bun 1.4.5. Usa Bun per rispettare le versioni fissate in `bun.lock`.

```sh
git clone https://github.com/pinna766-dotcom/test-VR-legio.git
cd test-VR-legio
bun install --frozen-lockfile
npm start
```

Apri **http://localhost:4200**. Senza impostazioni aggiuntive, il server di sviluppo è disponibile solo sul computer su cui lo avvii. Per provare la build con il server Node:

```sh
npm run build
npm run serve:ssr:app
```

Il server usa la porta 4000 per impostazione predefinita. Il server di sviluppo si avvia con `npm start`. La PWA usa il service worker della build di produzione.

## Versione dell'app

Accanto al nome compare la versione, per esempio `v48-3f2a`. `npm run build` la ricava da Git: il numero aumenta di uno per ogni modifica unita in `main`, il codice finale dipende dal contenuto dei file. Un `+` indica modifiche non ancora registrate in Git. Non c'è un numero da aggiornare a mano.

## Gemini è facoltativo

L'app produce i testi di base con le proprie regole. Solo la funzione di rielaborazione con Gemini richiede `GEMINI_API_KEY`; senza chiave viene restituito il testo di base. Se vuoi attivare Gemini in locale, copia `.env.example` in `.env` e inserisci la chiave lì. Entrambi i comandi di avvio caricano il file se presente. Non inserire chiavi nel codice o in GitHub; su un host usa le variabili d'ambiente protette.

Prima dell'invio a Gemini l'app sostituisce con segnaposto i dati identificativi registrati nel fascicolo: struttura, indirizzo, committente, referente, tecnico e GIDI. Un nome presente solo nelle note libere, o scritto lì in forma abbreviata, non è riconoscibile: non inserirlo se usi Gemini.

## Relazione finale e verifica

Apri **Relazione finale** nel sopralluogo. Le caselle dei capitoli, delle sottosezioni e delle tabelle valgono per anteprima, Word e PDF. Le scelte restano associate al fascicolo. La scheda integrale A4 rimane una stampa separata del sopralluogo.

PDF, Word e la vista **Vedi pagine A4** usano la stessa impaginazione: stesse interruzioni e stessi numeri di pagina nel sommario. Il Word resta modificabile, ma le interruzioni di pagina sono fissate: un testo aggiunto a mano può lasciare una pagina riempita solo in parte. Conviene modificare i testi nell’app e rigenerare i file. Per stampare usa il PDF.

1. Scegli le sezioni. La numerazione dei capitoli rimane stabile negli estratti. Le tabelle disponibili dipendono dai rilievi. Le motivazioni nel capitolo 14 rispettano anche l’esclusione della sezione di origine.
2. Apri **Verifica finale**. La stessa schermata appare prima dei due download. Completa le motivazioni N.A. e controlla titolo, priorità, responsabile, termine ed evidenza richiesta per le azioni prescritte nel § 8.4. Le modifiche aggiornano i dati del sopralluogo.
3. Controlla gli avvisi e l’anteprima. Le incoerenze bloccanti impediscono lo scaricamento. In caso di dati essenziali mancanti, errori, motivazioni o azioni incomplete, firme escluse o prescrizioni selezionate ma escluse, i file sono contrassegnati come bozza. La verifica automatica non certifica la conformità e non sostituisce il giudizio del tecnico.
4. Indica in Sez. 2 se i referti delle analisi sono disponibili, non disponibili o da eseguire. I referti del laboratorio si allegano alla relazione: i risultati non si inseriscono nell'app e il giudizio sul rischio non ne tiene conto.

I testi automatici usano regole locali sui dati rilevati. Il tecnico deve ricontrollare eventuali riferimenti nei testi personalizzati dopo avere cambiato le sezioni. In caso di importazione da vecchie versioni, la scelta relativa al prospetto eliminato non viene trasferita a un altro allegato.

## Copia locale e ripristino

Per trasferire i fascicoli usa **Esporta Pacchetto Offline** e conserva il file in posizione protetta. Il pacchetto contiene anche foto e firme. Importando il JSON l’app controlla il contenuto prima di scrivere in IndexedDB e chiede conferma per le sostituzioni. Il gestionale segnala eventuali strutture omonime con indirizzi differenti. I dati storici restano associati agli identificativi esistenti.

## Archivio cloud

L’archivio cloud si attiva configurando `VRACU_DB_PATH` e `VRACU_CLOUD_USERS` nello stesso ambiente del server Node. Senza configurazione l’app resta utilizzabile in locale. Per accedere dal telefono, ospita la build dietro HTTPS, imposta `NG_ALLOWED_HOSTS` sul nome host effettivo e usa lo stesso account sul telefono e sul computer. Ogni account accede ai propri fascicoli. Usa profili del browser separati per account diversi sullo stesso dispositivo.

Genera un hash per ogni account con Bash e incolla solo il risultato nella configurazione protetta del server.

```bash
read -rs -p "Password cloud (almeno 12 caratteri): " vracu_cloud_password
printf '\n'
printf '%s' "$vracu_cloud_password" | node scripts/cloud-password.mjs
unset vracu_cloud_password
```

`VRACU_CLOUD_USERS` contiene un oggetto JSON come `{"tecnico1":"<sale>:<hash>"}`. Usa un percorso SQLite su un volume persistente privato, esterno ai file pubblici dell’app. L’avvio di produzione legge `.env` se presente. Mantieni credenziali, database e backup fuori da Git. I fascicoli già presenti sul dispositivo possono essere inviati dopo l’accesso. L’archivio precedente in memoria non contiene una copia su disco da migrare.

Quando l’app rileva un conflitto, la coda conserva la modifica locale e il server conserva la sua versione. L’azione **Conserva entrambe le versioni** apre quella cloud e archivia la modifica locale con un nome distinto, pronta per il confronto.

### Backup e ripristino

Con il volume montato e il percorso configurato, crea un backup coerente anche mentre il server è in esecuzione.

```sh
npm run cloud:backup -- /percorso/privato/vracu-backup.sqlite
```

Per verificare un ripristino, avvia un’istanza di prova con `VRACU_DB_PATH` impostato su una copia del backup e controlla i fascicoli attesi. In produzione, arresta il server, conserva il vecchio volume e configura un nuovo percorso SQLite con la copia verificata prima di riavviare. Usa un percorso nuovo per evitare di riutilizzare i file WAL del database precedente.

## Verifiche

Per le prove sui file Word, PDF, HTML e ZIP consulta il [collaudo della relazione](docs/collaudo.md).

```sh
npm run lint
npm test -- --watch=false
npm run build
npm run test:cloud
```

`test:cloud` usa dati sintetici e un database temporaneo. Gemini è facoltativo e usa `GEMINI_API_KEY` quando configurata.
