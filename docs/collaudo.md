# Collaudo VR Legio

## Da eseguire sul codice in PR
Con Node 24 e Bun 1.4.5: `bun install --frozen-lockfile`, `npm run lint`,
`npm test`, `npm run build`, `npx playwright install chromium`, `npm run test:e2e`.
La suite browser usa la build di produzione, un server locale e profili browser separati.
Il controllo axe è circoscritto alle etichette dei campi anagrafici: non è una certificazione dell'accessibilità dell'app.

## Criteri prima di lavorare con dati effettivi

- [ ] Tablet/iPhone reale: prima apertura online, assenza di rete, chiusura e riapertura, foto e firme, salvataggio e ripristino su un secondo dispositivo.
- [ ] CSV sintetici: casi ordinari, virgola decimale, risultato censurato, unità non supportata, duplicato, valore esistente e codice punto assente. Verificare anteprima, conferma e rifiuto dei casi ambigui.
- [ ] Emettere e archiviare il Word da un fascicolo demo. Verificare che un blocco impedisca l'emissione, che una modifica riapra la bozza senza mutare l'archivio e che il DOCX ripristinato corrisponda ai byte emessi.
- [ ] Confrontare Anteprima, Word e PDF della stessa revisione per valori, soglie, stato e codici dei controlli. Riordinare misure equivalenti e verificare lo stesso esito.
- [ ] Rigenerare e collaudare lo ZIP locale prima di distribuirlo; un test PWA non prova il launcher Windows.
- [ ] Verifica professionale dei criteri e delle fonti da parte del responsabile, separata dai test software.

## Limite deliberato
Le API di sincronizzazione dei fascicoli restituiscono 503: manca un archivio condiviso
con autenticazione, autorizzazione per fascicolo e backup ripristinabile. I fascicoli
di lavoro restano nel browser; salva backup locali protetti. Non usare dati di clienti
nel collaudo né riattivare il cloud senza una revisione separata dei controlli.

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
