# Collaudo VR Legio

## Da eseguire sul codice in PR
Con Node 24 e Bun 1.4.5: `bun install --frozen-lockfile`, `npm run lint`,
`npm test`, `npm run build`, `npx playwright install chromium`, `npm run test:e2e`.
La suite browser usa la build di produzione, un server locale e profili browser separati.
Il controllo axe è circoscritto alle etichette dei campi anagrafici: non è una certificazione dell'accessibilità dell'app.

## Criteri prima di lavorare con dati effettivi

- [ ] Tablet/iPhone reale: prima apertura online, assenza di rete, chiusura e riapertura, foto e firme, salvataggio e ripristino su un secondo dispositivo.
- [ ] Backup: su PC (Chrome/Edge) attivare la cartella da Archivio › Backup, lavorare 10 minuti, chiudere e riaprire il browser, verificare il file nuovo nella cartella, il pulsante «Riattiva» se richiesto e il ripristino da un file della cartella. Su smartphone, dopo un giorno con modifiche, verificare il promemoria, la condivisione su Drive/File e il ripristino del file (.json o .json.txt) su un altro dispositivo.
- [ ] Scheda di campo su smartphone reale: caricare i punti dal piano, compilarne almeno tre (doccia, fondo bollitore, ritorno ricircolo) con una temperatura fuori soglia, verificare le voci portate a NO in Sez. 5 e 7, correggere la misura e verificare che tornino «non verificato». Scattare una foto e controllarla nella relazione.
- [ ] CSV sintetici: casi ordinari, virgola decimale, risultato censurato, unità non supportata, duplicato, valore esistente e codice punto assente. Verificare anteprima, conferma e rifiuto dei casi ambigui.
- [ ] Emettere e archiviare il Word da un fascicolo demo. Verificare che un blocco impedisca l'emissione, che una modifica riapra la bozza senza mutare l'archivio e che il DOCX ripristinato corrisponda ai byte emessi.
- [ ] Confrontare Anteprima, Word e PDF della stessa revisione per valori, soglie, stato e codici dei controlli. Riordinare misure equivalenti e verificare lo stesso esito.
- [ ] Rigenerare e collaudare lo ZIP locale prima di distribuirlo; un test PWA non prova il launcher Windows.
- [ ] Verifica professionale dei criteri e delle fonti da parte del responsabile, separata dai test software.

## Archivio cloud
Il server espone l'archivio cloud solo se sono configurati `VRACU_CLOUD_USERS` e
`VRACU_DB_PATH` (vedi `.env.example`); altrimenti le API rispondono 503 e i fascicoli
restano nel browser. La versione HTML e il pacchetto Windows non usano mai il cloud.
Non usare dati di clienti nel collaudo né attivare il cloud prima di aver verificato
accesso, autorizzazione per fascicolo e ripristino del backup (`npm run cloud:backup`).

## Rigenerare il pacchetto Windows
Dopo `npm run build`, lancia `npm run package:offline:windows`. Comprimi
`dist/VR-Legio-Offline` e verifica l'avvio da una nuova estrazione. Il launcher
richiede Node 24 e apre un server solo su loopback, all'indirizzo fisso
`http://127.0.0.1:4210`. La versione locale non si appoggia alla cache PWA.
Non cambiare indirizzo nelle versioni successive: il browser lo usa per
ritrovare i fascicoli salvati.

### ZIP con app HTML (senza Node.js per chi la usa)

Dopo l’installazione delle dipendenze di sviluppo, esegui `npm run build:html`.
In `dist/app/browser/` trovi `vr-legio.zip` (app e istruzioni), `vr-legio.html`
e `versione-html.html`. Le pagine e lo ZIP sono prodotti di build, non file
da aggiungere al repository. Per l’uso in Chrome estrai l’intero ZIP prima
di aprire `VR-Legio.html`. È una modalità distinta dal launcher Windows:
prima di cambiare versione, percorso o profilo, esporta un backup e importalo
nel nuovo ambiente. La sincronizzazione cloud resta disattivata.

### Consegne Word e PDF
«Emetti e archivia Word e PDF» registra entrambi i documenti dalla medesima
istantanea con il numero di revisione. Il PDF archiviato si scarica nella
sezione Revisione del fascicolo. «Bozza PDF» fotografa invece i dati correnti
e non sostituisce il PDF emesso. Per le revisioni precedenti la funzione
«Rigenera PDF» usa l'istantanea e le soglie archiviate e identifica la copia
come rigenerata: non modifica il Word originale né finge di recuperare byte
che non erano stati salvati.

Nel capitolo 7 si esportano i punti con nome o risultato, non le righe
precompilate vuote. Un punto nominato senza referto resta in attesa. La
scadenza prevista non è una data di emissione: è esposta a parte.
Il CSV Legionella può includere `data_rapporto` (facoltativa, AAAA-MM-GG).

## Collaudo della relazione in 14 capitoli e della versione HTML

Il workflow **Verifica VR Legio** usa Node.js 24, Bun 1.4.5 e `pdftotext` di Poppler. Su Ubuntu quest’ultimo fa parte di `poppler-utils`. Il workflow usa dati sintetici e non pubblica file o applicazioni.

Per ripetere i controlli dalla cartella del progetto, esegui i comandi nell’ordine indicato. I test cloud e offline richiedono la build aggiornata.

```sh
bun install --frozen-lockfile
npm run lint
npm test -- --watch=false
npm run build:html
npm run test:cloud
node --test scripts/relazione.integration.test.mjs
```

Il collaudo genera DOCX e PDF dalle stesse schede, legge l’XML di Word e confronta l’indice PDF con i titoli alle pagine indicate. Verifica le esclusioni, la riattivazione di una voce, la motivazione N.A., l’azione prescritta e la descrizione dell’attività stagionale. Un archivio JSON di prova contiene una fotografia e un’esclusione del vecchio allegato dei rapporti di prova.

Il controllo sullo ZIP confronta il file HTML con la copia scaricabile e verifica script, stili e caratteri incorporati. Per verificare anche l’interazione su Chrome, usa un profilo di prova senza sopralluoghi personali.

1. Estrai `dist/app/browser/vr-legio.zip`, disconnetti la rete e apri `VR-Legio.html`.
2. In **Strumenti** carica i dati demo RSA. Escludi un capitolo e una sottosezione di un altro capitolo. Esporta la scheda JSON.
3. Riapri il file HTML, importa la copia e verifica che la selezione sia rimasta invariata. Esporta Word e PDF. Controlla indice, titoli, motivazioni N.A. e azioni prescritte in entrambi i documenti.
4. Su smartphone apri la versione web tramite HTTPS e attendi l’attivazione del service worker. Riaprila in modalità aereo e ripeti il controllo della selezione su una scheda demo. Verifica il ripristino della connettività prima di provare la sincronizzazione cloud.

## Grafica, profili, ordine dei capitoli e correzioni guidate

Le scelte si salvano nel sopralluogo (`reportStyle`, `reportOrder`) e valgono per anteprima, Word e PDF. I caratteri Inter e Source Serif 4 sono incorporati in entrambi i file. I profili salvati dal tecnico restano nel browser (`vracu-report-profiles`).

1. In **Relazione finale · Anteprima** apri **Stile, profili e ordine dei capitoli**. Applica il profilo «Sintesi per la direzione» e scarica Word e PDF: stessi colori, carattere editoriale, copertina a fascia, dicitura «Riservato al committente» in copertina e nel piè di pagina; capitoli 2, 12 e 13 esclusi con la numerazione invariata.
2. Carica un logo PNG e verifica che compaia in copertina in anteprima, Word e PDF.
3. In **Ordine dei capitoli** sposta «Analisi del rischio» sopra «Interventi in funzione delle concentrazioni». Controlla sommario, titoli e rimandi interni (§ 7.2, § 7.4, «capitolo 8») in Word e PDF. «Capitolo 5.5 delle Linee guida» non deve cambiare. **Ripristina l’ordine originale** riporta la relazione identica a prima.
4. Imposta FR.AC.6 = SÌ con una temperatura ACS di 42 °C: la **Verifica finale** mostra la correzione proposta con il valore prima e dopo. Applicala, verifica che il blocco scompaia, poi usa **Annulla**.
5. Attiva **Modalità rapida sul campo**: in Sezione 5 e 7 restano solo le voci da verificare o da motivare; **Prossima** porta al campo mancante successivo.
6. In anteprima scegli **Vedi pagine A4** e scarica PDF e Word. Apri il DOCX in Microsoft Word: il totale delle pagine e i numeri del sommario devono coincidere con il PDF.
