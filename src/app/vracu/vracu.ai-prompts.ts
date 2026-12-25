/** Istruzioni inviate a Gemini. Ricevono il corpo della richiesta già mascherato (vedi vracu.ai-guard.ts). */
type PromptBody = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function bullets<T>(items: unknown, line: (item: T) => string, empty: string): string {
  return (Array.isArray(items) && items.length ? items.map((x) => line(x ?? {})) : [empty])
    .map((x) => '  • ' + x).join('\n');
}

export function statoDiFattoPrompt(body: PromptBody): string {
  return `Sei un Biologo ed Esperto Tecnico in Valutazione del Rischio Legionella e Sicurezza Idrica (D.Lgs. 18/2023, D.Lgs. 102/2025, Linee Guida 7 maggio 2015 All. 12, Rapporti ISTISAN 22/32).
Devi redigere il paragrafo tecnico formale dello "Stato di fatto" per il § 8.1 del documento VRACU/DVR Legionella relativo al seguente componente impiantistico:

- Struttura: [STRUTTURA] (${text(body['strutturaTipologia']) || 'Utenza idrica'})
- Componente (§ 8.1 VRACU): ${text(body['componentTitle'])}
- Fattori di Rischio (FR) correlati: ${text(body['fattoriFrCorrelati'])}
- Stato Corretto di Riferimento: ${text(body['statoCorretto'])}
- Esito del rilievo scelto dal tecnico: ${text(body['esitoLabel']) || 'non indicato'}

DATI RACCOLTI IN MODO DETERMINISTICO DAI RILIEVI (Sez. 5, Sez. 7 e Sez. 8 secondo gli incroci della Sez. 11):
- Criticità Fattori di Rischio (Sez. 5 = NO):
${bullets(body['frNoItems'], (x: PromptBody) => `${text(x['code'])} ${text(x['label'])}: ${text(x['note'])}`, 'Nessun fattore FR marcato a NO.')}
- Rilievi Ispezione Visiva Non Conformi (Sez. 7 = NO):
${bullets(body['sez7NoItems'], (x: PromptBody) => `${text(x['cod'])} ${text(x['domanda'])}: ${text(x['rilievo'])}`, 'Nessuna non conformità visiva registrata in Sez. 7.')}
- Verifiche Conformi (Sez. 7 = SI):
${bullets(body['sez7SiItems'], (x: PromptBody) => `${text(x['cod'])} ${text(x['domanda'])}: ${text(x['rilievo'])}`, 'Nessuna voce specifica a SI.')}
- Misure Strumentali di Campo (Sez. 8):
${bullets(body['sez8Measurements'], text, 'Nessuna misura strumentale associata.')}

 Sintesi deterministica di base:
"${text(body['deterministicParagraph'])}"

ISTRUZIONI TASSATIVE:
1. Scrivi UN UNICO paragrafo tecnico formale in lingua italiana (massimo 4-6 frasi dense e rigorose), pronto da incollare senza riscrittura nel § 8.1 del VRACU.
2. Riporta fedelmente TUTTI i codici (es. B6, B8, FR.AC.6), i nomi dei punti di controllo, i valori numerici rilevati (°C, s, mg/L, l/min, bar) e le ubicazioni citate nei dati sopra, senza inventare numeri non presenti.
3. Evidenzia chiaramente la distanza tra lo Stato di Fatto e lo Stato Corretto prescritto dal D.Lgs. 18/2023 e dalle Linee Guida 2015.
4. Il paragrafo deve essere coerente con l'esito del rilievo scelto dal tecnico: se è «rilevato in parte» dichiara che il giudizio è limitato alle parti ispezionate; se è «non rilevabile» dichiara che il componente non è stato rilevato direttamente e che il rischio non può essere escluso.
5. Non usare formattazione Markdown (niente asterischi **, niente titoli #, niente elenchi puntati): restituisci esclusivamente il testo piano continuo.
6. Lascia invariati i segnaposto tra parentesi quadre, per esempio [STRUTTURA].`;
}

export function capitolo5Prompt(body: PromptBody): string {
  return `Sei un Biologo ed Esperto Tecnico in Valutazione del Rischio Legionella (D.Lgs. 18/2023, D.Lgs. 102/2025, Linee Guida 7 maggio 2015, Rapporti ISTISAN 22/32).
Redigi il testo tecnico formale e completo per il "Capitolo 5 – Descrizione Tecnica degli Impianti Idrici e Aeraulici" del VRACU/DVR Legionella, partendo dalla seguente base informativa rilevata in sopralluogo:

Struttura: [STRUTTURA] (${text(body['strutturaTipologia']) || 'Utenza'}, Classe ${text(body['classePriorita']) || 'Prioritaria'})

Dati tecnici strutturati rilevati:
${text(body['deterministicText'])}

ISTRUZIONI TASSATIVE:
1. Mantieni tutti i dati numerici, i materiali, i volumi, le temperature di esercizio, i rami morti e le caratteristiche dei circuiti AFS, ACS, ricircolo, torri evaporative e UTA presenti nella base informativa, rielaborandoli in una prosa tecnica autorevole e formale pronta per il Capitolo 5 del DVR Legionella.
2. Organizza il testo in paragrafi chiari e leggibili (senza usare simboli Markdown come ** o #).
3. Lascia invariati i segnaposto tra parentesi quadre, per esempio [STRUTTURA].`;
}
