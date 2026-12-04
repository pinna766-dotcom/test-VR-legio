# VR Legio · VRACU

Usa Node.js 24 e Bun per rispettare le versioni di `bun.lock`.

```sh
bun install --frozen-lockfile
npm run build
npm run serve:ssr:app
```

Il server usa la porta 4000 per impostazione predefinita. Il server di sviluppo si avvia con `npm start`. La PWA usa il service worker della build di produzione.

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

```sh
npm run lint
npm test -- --watch=false
npm run build
npm run test:cloud
```

`test:cloud` usa dati sintetici e un database temporaneo. Gemini è facoltativo e usa `GEMINI_API_KEY` quando configurata.
