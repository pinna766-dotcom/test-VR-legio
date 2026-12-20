---
name: vr-legio-collaudo
description: Collauda le modifiche a VR Legio prima di una pull request o di un rilascio, con prove di apertura offline, import CSV, emissione e ripristino dei fascicoli e confronto tra report.
---

# Collaudo VR Legio

- Usa solo fascicoli, nomi, firme e dati di laboratorio sintetici. Non far dipendere il collaudo da Gemini o dal cloud.
- Parti da `docs/collaudo.md`; esegui le verifiche di codice e il flusso browser della build. Un test online non dimostra l’apertura da cache. Per un aggiornamento verifica anche la migrazione dei dati dal profilo precedente.
- Per i controlli tecnici usa il comportamento già approvato e dati con esito atteso esplicito. Non assumere che una coincidenza tra formati o una build riuscita convalidi le regole normative.
- Confronta anteprima, Word e PDF usando lo stesso snapshot: codice del punto, esiti, note, versione delle regole e stato. Per una revisione emessa confronta anche il Word ripristinato dal backup, non un file rigenerato da una bozza.
- Riporta separatamente ciò che è passato in CI, ciò che è passato nel browser e ciò che resta da provare su Windows, Safari/iPhone o tablet fisico. Non pubblicare né unire una PR come parte del collaudo.
