# Collaudo della relazione e della versione offline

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

## Confronto delle pagine A4

1. In **Anteprima** modifica il titolo in copertina, inserisci un testo di due righe nel capitolo 3 e cambia il piè di pagina. Salva ciascuna modifica. Escludi i paragrafi 8.3 e 14.1 e annota il numero aggiornato di pagine.
2. Ingrandisci la vista, scegli **Stampa A4** e conferma nella verifica finale. In Chrome salva la stampa in PDF su carta A4 a scala 100% senza intestazioni aggiuntive del browser.
3. Dalla stessa anteprima scarica il PDF e il DOCX. Apri il DOCX in visualizzazione di stampa. Confronta il totale delle pagine, i rimandi del sommario, i testi modificati, la ripetizione delle intestazioni delle tabelle e le firme. Le sezioni escluse devono essere assenti sia dal sommario sia dal corpo della relazione.
4. Ripeti la stampa da **Strumenti** con **Stampa relazione finale**. Controlla che l’output contenga la stessa relazione, senza comandi dell’app o moduli di compilazione.
