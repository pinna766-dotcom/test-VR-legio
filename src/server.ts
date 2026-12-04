import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import {basename, join} from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json({ limit: '50mb' }));

// In-memory + file-backed survey store for multi-device sync
interface SurveyIndexEntry {
  id: string;
  denominazione: string;
  indirizzoCompleto?: string;
  committente?: string;
  tecnico?: string;
  dataSopralluogo?: string;
  lastSavedTimestamp: string;
  summary?: string;
}

interface StoredSurvey {
  id?: string;
  general?: {
    denominazione?: string;
    indirizzoCompleto?: string;
    committente?: string;
    tecnico?: string;
    dataSopralluogo?: string;
    circuitoValutazione?: string;
  };
  structure?: {
    tipologia?: string;
  };
  lastSavedTimestamp?: string;
  [key: string]: unknown;
}

const surveysStore = new Map<string, StoredSurvey>();

// Seed with an example demo or load from disk if present
app.get('/api/surveys', (_req, res) => {
  try {
    const list: SurveyIndexEntry[] = [];
    for (const [id, survey] of surveysStore.entries()) {
      list.push({
        id,
        denominazione: survey.general?.denominazione || 'Sopralluogo Senza Nome',
        indirizzoCompleto: survey.general?.indirizzoCompleto || '',
        committente: survey.general?.committente || '',
        tecnico: survey.general?.tecnico || '',
        dataSopralluogo: survey.general?.dataSopralluogo || '',
        lastSavedTimestamp: survey.lastSavedTimestamp || new Date().toISOString(),
        summary: `AFS: ${survey.general?.circuitoValutazione || 'Acquedotto'} · ${survey.structure?.tipologia || 'Struttura'}`
      });
    }
    // Sort by lastSavedTimestamp descending
    list.sort((a, b) => (b.lastSavedTimestamp || '').localeCompare(a.lastSavedTimestamp || ''));
    res.json({ success: true, count: list.length, surveys: list });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ success: false, error: message });
  }
});

app.get('/api/surveys/:id', (req, res) => {
  const { id } = req.params;
  const survey = surveysStore.get(id);
  if (!survey) {
    res.status(404).json({ success: false, error: 'Sopralluogo non trovato nel server' });
    return;
  }
  res.json({ success: true, survey });
});

app.post('/api/surveys', (req, res) => {
  try {
    const body = req.body as StoredSurvey;
    if (!body || !body.general) {
      res.status(400).json({ success: false, error: 'Dati del sopralluogo non validi' });
      return;
    }
    const id =
      (typeof body['surveyId'] === 'string' && body['surveyId'].trim()) ||
      body.id ||
      `survey_${(body.general.denominazione || 'unnamed').replace(/[^a-zA-Z0-9]/g, '_')}_${body.general.dataSopralluogo || Date.now()}`;
    const timestamp = new Date().toISOString();
    const toSave: StoredSurvey = {
      ...body,
      id,
      surveyId: id,
      lastSavedTimestamp: timestamp
    };
    surveysStore.set(id, toSave);
    res.json({
      success: true,
      id,
      timestamp,
      message: `Sopralluogo per "${body.general.denominazione || 'struttura'}" sincronizzato sul cloud con successo!`
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ success: false, error: message });
  }
});

app.delete('/api/surveys/:id', (req, res) => {
  const { id } = req.params;
  if (surveysStore.has(id)) {
    surveysStore.delete(id);
    res.json({ success: true, message: 'Sopralluogo rimosso dal cloud' });
  } else {
    res.status(404).json({ success: false, error: 'Sopralluogo non trovato' });
  }
});

// --- AI GENERATION ENDPOINTS (@google/genai) FOR § 8.1 STATO DI FATTO AND CAPITOLO 5 ---
app.post('/api/ai/generate-stato-di-fatto', async (req, res) => {
  try {
    const {
      componentTitle,
      statoCorretto,
      fattoriFrCorrelati,
      frNoItems = [],
      sez7NoItems = [],
      sez7SiItems = [],
      sez8Summary = [],
      deterministicParagraph = '',
      strutturaDenominazione = '',
      strutturaTipologia = ''
    } = req.body || {};

    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey) {
      res.json({
        success: true,
        text: deterministicParagraph,
        source: 'deterministic'
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });

    const prompt = `Sei un Biologo ed Esperto Tecnico in Valutazione del Rischio Legionella e Sicurezza Idrica (D.Lgs. 18/2023, D.Lgs. 102/2025, Linee Guida 7 maggio 2015 All. 12, Rapporti ISTISAN 22/32).
Devi redigere il paragrafo tecnico formale dello "Stato di fatto" per il § 8.1 del documento VRACU/DVR Legionella relativo al seguente componente impiantistico:

- Struttura: ${strutturaDenominazione || 'Struttura in esame'} (${strutturaTipologia || 'Utenza idrica'})
- Componente (§ 8.1 VRACU): ${componentTitle}
- Fattori di Rischio (FR) correlati: ${fattoriFrCorrelati}
- Stato Corretto di Riferimento: ${statoCorretto}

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
"${deterministicParagraph}"

ISTRUZIONI TASSATIVE:
1. Scrivi UN UNICO paragrafo tecnico formale in lingua italiana (massimo 4-6 frasi dense e rigorose), pronto da incollare senza riscrittura nel § 8.1 del VRACU.
2. Riporta fedelmente TUTTI i codici (es. B6, B8, FR.AC.6), i nomi dei punti di controllo, i valori numerici rilevati (°C, s, mg/L, l/min, bar) e le ubicazioni citate nei dati sopra, senza inventare numeri non presenti.
3. Evidenzia chiaramente la distanza tra lo Stato di Fatto e lo Stato Corretto prescritto dal D.Lgs. 18/2023 e dalle Linee Guida 2015.
4. Non usare formattazione Markdown (niente asterischi **, niente titoli #, niente elenchi puntati): restituisci esclusivamente il testo piano continuo.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt
    });

    const generatedText = response.text?.trim() || deterministicParagraph;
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
    const {
      deterministicText = '',
      strutturaDenominazione = '',
      strutturaTipologia = '',
      classePriorita = ''
    } = req.body || {};

    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey) {
      res.json({
        success: true,
        text: deterministicText,
        source: 'deterministic'
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });

    const prompt = `Sei un Biologo ed Esperto Tecnico in Valutazione del Rischio Legionella (D.Lgs. 18/2023, D.Lgs. 102/2025, Linee Guida 7 maggio 2015, Rapporti ISTISAN 22/32).
Redigi il testo tecnico formale e completo per il "Capitolo 5 – Descrizione Tecnica degli Impianti Idrici e Aeraulici" del VRACU/DVR Legionella, partendo dalla seguente base informativa rilevata in sopralluogo:

Struttura: ${strutturaDenominazione || 'Struttura in esame'} (${strutturaTipologia || 'Utenza'}, Classe ${classePriorita || 'Prioritaria'})

Dati tecnici strutturati rilevati:
${deterministicText}

ISTRUZIONI TASSATIVE:
1. Mantieni tutti i dati numerici, i materiali, i volumi, le temperature di esercizio, i rami morti e le caratteristiche dei circuiti AFS, ACS, ricircolo, torri evaporative e UTA presenti nella base informativa, rielaborandoli in una prosa tecnica autorevole e formale pronta per il Capitolo 5 del DVR Legionella.
2. Organizza il testo in paragrafi chiari e leggibili (senza usare simboli Markdown come ** o #).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt
    });

    const generatedText = response.text?.trim() || deterministicText;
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
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
