import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import {basename, join} from 'node:path';
import {createVracuCloudRouter} from './vracu-cloud';
import { isAiRequestAllowed, maskStructureName, unmaskStructureName } from './app/vracu/vracu.ai-guard';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

const cloud = createVracuCloudRouter();
app.use(/^\/api(?=\/(?:session|surveys)(?:\/|$))/, cloud);
app.use('/api/ai', express.json({ limit: '1mb' }));

/** True se questa richiesta può usare il fornitore IA (vedi vracu.ai-guard.ts). */
function aiAllowed(req: express.Request): boolean {
  return isAiRequestAllowed({
    remoteAddress: req.socket.remoteAddress,
    forwardedFor: req.headers['x-forwarded-for'],
    allowRemoteEnv: process.env['VRACU_AI_ALLOW_REMOTE']
  });
}

// --- AI GENERATION ENDPOINTS (@google/genai) FOR § 8.1 STATO DI FATTO AND CAPITOLO 5 ---
app.post('/api/ai/generate-stato-di-fatto', async (req, res) => {
  try {
    const body = req.body || {};
    const strutturaDenominazione = typeof body.strutturaDenominazione === 'string' ? body.strutturaDenominazione : '';
    const deterministicParagraph = typeof body.deterministicParagraph === 'string' ? body.deterministicParagraph : '';
    // Il nome del cliente non viene inviato al fornitore IA.
    const {
      componentTitle,
      statoCorretto,
      fattoriFrCorrelati,
      frNoItems = [],
      sez7NoItems = [],
      sez7SiItems = [],
      sez8Summary = [],
      strutturaTipologia = '',
      esitoLabel = ''
    } = maskStructureName(body, strutturaDenominazione);
    const maskedParagraph = maskStructureName(deterministicParagraph, strutturaDenominazione);

    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey || !aiAllowed(req)) {
      res.json({
        success: true,
        text: deterministicParagraph,
        source: 'deterministic'
      });
      return;
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Sei un Biologo ed Esperto Tecnico in Valutazione del Rischio Legionella e Sicurezza Idrica (D.Lgs. 18/2023, D.Lgs. 102/2025, Linee Guida 7 maggio 2015 All. 12, Rapporti ISTISAN 22/32).
Devi redigere il paragrafo tecnico formale dello "Stato di fatto" per il § 8.1 del documento VRACU/DVR Legionella relativo al seguente componente impiantistico:

- Struttura: [STRUTTURA] (${strutturaTipologia || 'Utenza idrica'})
- Componente (§ 8.1 VRACU): ${componentTitle}
- Fattori di Rischio (FR) correlati: ${fattoriFrCorrelati}
- Stato Corretto di Riferimento: ${statoCorretto}
- Esito del rilievo scelto dal tecnico: ${esitoLabel || 'non indicato'}

DATI RACCOLTI IN MODO DETERMINISTICO DAI RILIEVI (Sez. 5, Sez. 7 e Sez. 8 secondo gli incroci della Sez. 11):
- Criticità Fattori di Rischio (Sez. 5 = NO):
${Array.isArray(frNoItems) && frNoItems.length > 0 ? frNoItems.map((x: string) => '  • ' + x).join('\n') : '  • Nessun fattore FR marcato a NO.'}
- Rilievi Ispezione Visiva Non Conformi (Sez. 7 = NO):
${Array.isArray(sez7NoItems) && sez7NoItems.length > 0 ? sez7NoItems.map((x: string) => '  • ' + x).join('\n') : '  • Nessuna non conformità visiva registrata in Sez. 7.'}
- Verifiche Conformi (Sez. 7 = SI):
${Array.isArray(sez7SiItems) && sez7SiItems.length > 0 ? sez7SiItems.map((x: string) => '  • ' + x).join('\n') : '  • Nessuna voce specifica a SI.'}
- Misure Strumentali di Campo (Sez. 8):
${Array.isArray(sez8Summary) && sez8Summary.length > 0 ? sez8Summary.map((x: string) => '  • ' + x).join('\n') : '  • Nessuna misura strumentale fuori soglia o specifica associata.'}

 Sintesi deterministica di base:
"${maskedParagraph}"

ISTRUZIONI TASSATIVE:
1. Scrivi UN UNICO paragrafo tecnico formale in lingua italiana (massimo 4-6 frasi dense e rigorose), pronto da incollare senza riscrittura nel § 8.1 del VRACU.
2. Riporta fedelmente TUTTI i codici (es. B6, B8, FR.AC.6), i nomi dei punti di controllo, i valori numerici rilevati (°C, s, mg/L, l/min, bar) e le ubicazioni citate nei dati sopra, senza inventare numeri non presenti.
3. Evidenzia chiaramente la distanza tra lo Stato di Fatto e lo Stato Corretto prescritto dal D.Lgs. 18/2023 e dalle Linee Guida 2015.
4. Il paragrafo deve essere coerente con l'esito del rilievo scelto dal tecnico: se è «rilevato in parte» dichiara che il giudizio è limitato alle parti ispezionate; se è «non rilevabile» dichiara che il componente non è stato rilevato direttamente e che il rischio non può essere escluso.
5. Non usare formattazione Markdown (niente asterischi **, niente titoli #, niente elenchi puntati): restituisci esclusivamente il testo piano continuo.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt
    });

    const aiText = response.text?.trim();
    const generatedText = aiText ? unmaskStructureName(aiText, strutturaDenominazione) : deterministicParagraph;
    res.json({
      success: true,
      text: generatedText,
      source: 'ai'
    });
  } catch (err: unknown) {
    console.warn('Gemini generate-stato-di-fatto fallback to deterministic:', err);
    const fallback = req.body?.deterministicParagraph || '';
    res.json({
      success: true,
      text: fallback,
      source: 'deterministic_fallback'
    });
  }
});

app.post('/api/ai/generate-capitolo-5', async (req, res) => {
  try {
    const body = req.body || {};
    const strutturaDenominazione = typeof body.strutturaDenominazione === 'string' ? body.strutturaDenominazione : '';
    const deterministicText = typeof body.deterministicText === 'string' ? body.deterministicText : '';
    const { strutturaTipologia = '', classePriorita = '' } = body;
    // Il nome del cliente non viene inviato al fornitore IA.
    const maskedText = maskStructureName(deterministicText, strutturaDenominazione);

    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey || !aiAllowed(req)) {
      res.json({
        success: true,
        text: deterministicText,
        source: 'deterministic'
      });
      return;
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Sei un Biologo ed Esperto Tecnico in Valutazione del Rischio Legionella (D.Lgs. 18/2023, D.Lgs. 102/2025, Linee Guida 7 maggio 2015, Rapporti ISTISAN 22/32).
Redigi il testo tecnico formale e completo per il "Capitolo 5 – Descrizione Tecnica degli Impianti Idrici e Aeraulici" del VRACU/DVR Legionella, partendo dalla seguente base informativa rilevata in sopralluogo:

Struttura: [STRUTTURA] (${strutturaTipologia || 'Utenza'}, Classe ${classePriorita || 'Prioritaria'})

Dati tecnici strutturati rilevati:
${maskedText}

ISTRUZIONI TASSATIVE:
1. Mantieni tutti i dati numerici, i materiali, i volumi, le temperature di esercizio, i rami morti e le caratteristiche dei circuiti AFS, ACS, ricircolo, torri evaporative e UTA presenti nella base informativa, rielaborandoli in una prosa tecnica autorevole e formale pronta per il Capitolo 5 del DVR Legionella.
2. Organizza il testo in paragrafi chiari e leggibili (senza usare simboli Markdown come ** o #).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt
    });

    const aiText = response.text?.trim();
    const generatedText = aiText ? unmaskStructureName(aiText, strutturaDenominazione) : deterministicText;
    res.json({
      success: true,
      text: generatedText,
      source: 'ai'
    });
  } catch (err: unknown) {
    console.warn('Gemini generate-capitolo-5 fallback to deterministic:', err);
    res.json({
      success: true,
      text: req.body?.deterministicText || '',
      source: 'deterministic_fallback'
    });
  }
});


/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
    setHeaders: (res, path) => {
      if (['index.html', 'index.csr.html', 'sw.js', 'ngsw-worker.js', 'ngsw.json', 'manifest.webmanifest'].includes(basename(path))) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] ?? 4000);
  const server = app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    const address = server.address();
    console.log(`Node Express server listening on http://localhost:${typeof address === 'object' && address ? address.port : port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
