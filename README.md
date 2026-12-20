# VR Legio · VRACU

Usa Node.js 24 e Bun per rispettare le versioni di `bun.lock`.

```sh
bun install --frozen-lockfile
npm run build
npm run serve:ssr:app
```

Il server usa la porta 4000 per impostazione predefinita. Il server di sviluppo si avvia con `npm start`. La PWA usa il service worker della build di produzione.

## Relazione finale e verifica

Apri **Relazione finale** nel sopralluogo. Le caselle dei capitoli, delle sottosezioni e delle tabelle valgono per anteprima, stampa A4, Word e PDF. Le scelte restano associate al fascicolo.

1. Scegli le sezioni. La numerazione dei capitoli rimane stabile negli estratti. Le tabelle disponibili dipendono dai rilievi. Le motivazioni nel capitolo 14 rispettano anche l’esclusione della sezione di origine.
2. Apri **Verifica finale**. La stessa schermata appare prima della stampa e dei due download. Completa le motivazioni N.A. e controlla titolo, priorità, responsabile, termine ed evidenza richiesta per le azioni prescritte nel § 8.4. Le modifiche aggiornano i dati del sopralluogo.
3. Controlla gli avvisi e l’anteprima. Le incoerenze bloccanti impediscono lo scaricamento. In caso di dati essenziali mancanti, errori, motivazioni o azioni incomplete, firme escluse o prescrizioni selezionate ma escluse, i file sono contrassegnati come bozza. La verifica automatica non certifica la conformità e non sostituisce il giudizio del tecnico.
4. Allega i referti originali del laboratorio separatamente. La relazione conserva i risultati registrati e non produce un prospetto da compilare per i rapporti di prova.

In **Anteprima** seleziona **Modifica testi** oppure un titolo, salva la modifica e controlla le pagine aggiornate. **Stampa A4**, **Scarica Word** e **Scarica PDF** usano la stessa impaginazione, compresi sommario, tabelle e numeri di pagina. Lo zoom dell’anteprima riguarda solo lo schermo. Per stampare da Chrome scegli carta A4 e scala 100%. La **Scheda integrale del sopralluogo** rimane una stampa separata.

Il DOCX è modificabile. L’editor Word e le impostazioni della stampante possono variare leggermente la resa dei caratteri. Per conservare le posizioni esatte di testi e immagini usa il PDF.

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
