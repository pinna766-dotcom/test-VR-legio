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

Il server Node usa la porta **4000** se non ne imposti un'altra.

## Gemini è facoltativo

L'app produce i testi di base con le proprie regole. Solo la funzione di rielaborazione con Gemini richiede `GEMINI_API_KEY`; senza chiave viene restituito il testo di base. Se vuoi attivare Gemini in locale, copia `.env.example` in `.env` e inserisci la chiave lì. Entrambi i comandi di avvio caricano il file se presente. Non inserire chiavi nel codice o in GitHub; su un host usa le variabili d'ambiente protette.

## Controlli prima di unire le modifiche

```sh
npm run lint
npm run test:logic
npm run build
```

Apri una pull request per ogni modifica. Il controllo automatico esegue lint, test di logica e build, senza chiave Gemini. Il comando `npm test` è il runner Angular e non va usato in sostituzione di `test:logic` per queste suite.

## Messa online

Il server Node può essere avviato anche fuori da AI Studio. Questo repository non pubblica automaticamente l'app. Prima di ospitare una versione accessibile da Internet, configura autenticazione, autorizzazione per fascicolo e un archivio persistente per la sincronizzazione cloud. Fino a quel momento, prova l'app in locale con dati dimostrativi.
