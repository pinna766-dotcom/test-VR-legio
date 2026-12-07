import { ReportTextOverrides, ReportTextScope } from './vracu.types';

export const WORD_SAMPLING_CHAPTER_TITLE = '7. Campionamento e risultati analitici';

/** Default static narrative texts used in the 11-chapter Word Technical Report */
export const WORD_DEFAULT_TEXTS = {
  'cover.eyebrow': 'VRACU / DOCUMENTO TECNICO',
  'cover.title': 'Valutazione e gestione del rischio Legionella',
  'cover.subtitle': 'Relazione tecnica',
  'cover.tagline': 'Documento tecnico redatto dai rilievi di sopralluogo VRACU · struttura standard in 11 capitoli',
  'cover.naturaDocumento':
    'Relazione tecnica di valutazione e gestione del rischio Legionella. Non costituisce, da sola, il Documento di Valutazione dei Rischi (DVR) del datore di lavoro ai sensi del D.Lgs. 81/2008.',
  'indice.notaMetodologica':
    'I campi e le tabelle della presente relazione sono popolati dinamicamente dai dati verificati in sede di sopralluogo VRACU. Le checklist di campo supportano la raccolta dati ma non sostituiscono il giudizio tecnico del professionista incaricato.',
  'cap1.premessa':
    'La relazione documenta la valutazione del rischio di esposizione a Legionella negli impianti esaminati. Si basa sulle osservazioni del sopralluogo, sui documenti messi a disposizione e sui risultati analitici disponibili. Individua le criticità, descrive le misure di controllo già adottate e indica gli interventi da programmare. Le conclusioni si riferiscono agli impianti e alle condizioni riportati nella relazione.',
  'cap1.scopo':
    'La valutazione considera le condizioni che possono favorire la presenza e la moltiplicazione di Legionella e la sua diffusione attraverso aerosol o altre modalità pertinenti ai sistemi esaminati. Le conclusioni sono riferite alle evidenze raccolte alla data indicata e alla metodologia esplicitata nel capitolo 6.',
  'cap1.obiettivi':
    'Gli obiettivi sono descrivere i sistemi rilevanti, individuare pericoli ed eventi pericolosi, valutare le misure di controllo, definire priorità e azioni gestionali e indicare le condizioni che rendono necessario aggiornare la valutazione.',
  'cap1.distinzioneDvr':
    'Questa relazione riguarda la gestione del rischio Legionella della struttura e dei suoi impianti. Il DVR previsto dal D.Lgs. 81/2008 è un documento distinto, la cui elaborazione compete al datore di lavoro e che deve valutare i rischi per la salute e sicurezza dei lavoratori, compresi quelli biologici quando pertinenti.',
  'cap2.intro':
    'I riferimenti seguenti costituiscono la base generale della valutazione. Le disposizioni applicabili sono state verificate rispetto alla specifica struttura e classificazione.',
  'cap2.riferimentiNazionali': [
    'Accordo tra Governo, Regioni e Province autonome del 7 maggio 2015, “Linee guida per la prevenzione ed il controllo della legionellosi”.',
    'D.Lgs. 9 aprile 2008, n. 81, in particolare gli obblighi generali di valutazione dei rischi e il Titolo X relativo agli agenti biologici.',
    'D.Lgs. 23 febbraio 2023, n. 18, concernente la qualità delle acque destinate al consumo umano, come modificato e integrato dal D.Lgs. 19 giugno 2025, n. 102.'
  ].join('\n'),
  'cap2.lineeGuidaTecniche': [
    'Istituto Superiore di Sanità, Rapporti ISTISAN 22/32, linee guida per valutazione e gestione del rischio per la sicurezza dell’acqua nei sistemi di distribuzione idrici interni.',
    'Disposizioni tecniche regionali e locali applicabili alla tipologia di impianto e attività.'
  ].join('\n'),
  'cap2.applicabilita':
    'La valutazione per la sicurezza dell’acqua ai sensi del D.Lgs. 18/2023 (ISTISAN 22/32) e la valutazione della legionellosi hanno ambiti connessi ma non automaticamente coincidenti: i relativi adempimenti sono trattati in modo distinto e complementare.',
  'cap4.intro':
    'La descrizione seguente dettaglia origine, trattamento, produzione, accumulo, distribuzione e punti d’uso dell’acqua nonché gli impianti tecnologici pertinenti.',
  'cap5.rilieviStrumentaliVuoto':
    'Nessuna misura strumentale registrata in Sezione 8 al momento della generazione.',
  'cap5.criticitaVuoto':
    'Nessuna criticità bloccante o non conformità rilevata nelle sezioni 5, 7 e 8.5.',
  'cap6.inquadramentoPericolo':
    'Legionella può moltiplicarsi in sistemi idrici in condizioni favorevoli (25–42 °C, stasi idrica, presenza di biofilm/sedimenti) e raggiungere le persone soprattutto tramite inalazione di aerosol contaminato.',
  'cap7.finalita':
    'Le indagini analitiche integrano la valutazione del rischio e verificano l’efficacia delle misure di controllo; il campionamento non sostituisce la conoscenza dell’impianto né il piano di autocontrollo.',
  'cap7.pianoCampionamentoVuoto':
    'Nessun punto di campionamento analitico inserito nel presente verbale.',
  'cap7.risultatiVuoto':
    'Nessun rapporto di prova inserito nella tabella analitica.',
  'cap7.rapportiProvaAllegati':
    'I rapporti di prova relativi ai campionamenti effettuati saranno allegati alla presente relazione non appena disponibili (Allegato G).',
  'cap7.assenzaDatiAnaliticiNote':
    'Non sono disponibili risultati analitici riferibili al periodo della presente valutazione. L’assenza di referti non costituisce prova di assenza di Legionella.',
  'cap8.intro':
    'Le misure sono definite in rapporto ai sistemi presenti, allo Stato di Fatto rilevato in Sezione 9 e alla valutazione motivata.',
  'cap9.nessunaAzioneCorrettivaNote':
    'Nessuna azione correttiva selezionata nella checklist delle azioni correttive; mantenere programma ordinario.',
  'cap11.intro': 'Elenco degli allegati disponibili e richiamati nella presente relazione tecnica:',
  'cap11.riferimentiConsultati': [
    'Ministero della Salute, Linee guida per la prevenzione ed il controllo della legionellosi (Accordo Stato-Regioni 7 maggio 2015).',
    'Istituto Superiore di Sanità, Rapporti ISTISAN 22/32.',
    'D.Lgs. 23 febbraio 2023, n. 18, D.Lgs. 19 giugno 2025, n. 102 e D.Lgs. 9 aprile 2008, n. 81.'
  ].join('\n')
} as const;

/** Default editorial texts used in the A4 Report Preview, PDF, and Standalone HTML exports */
export const REPORT_DEFAULT_TEXTS = {
  'header.org': 'CONSORZIO IMPRESA S.R.L. · PESCHIERA BORROMEO (MI)',
  'header.title': 'CHECK LIST DI SOPRALLUOGO — VRACU',
  'header.subtitle':
    'Raccolta dati per la Valutazione del Rischio per le Acque destinate al Consumo Umano e del rischio legionellosi',
  'header.quadroNormativo':
    'D.Lgs. 23 febbraio 2023 n. 18 & D.Lgs. 19 giugno 2025 n. 102 (sicurezza e potabilità dell’acqua destinata al consumo umano, obblighi GIDI, All. VIII) · Rapporti ISTISAN 22/32 (Linee guida per la valutazione e gestione del rischio) · Accordo Stato-Regioni 7 maggio 2015 e Allegato 12 (fattori di rischio Legionella).',
  'sez6.notaMetodologica':
    'Il livello si attribuisce separatamente per ciascun impianto; non si effettua la media né la somma tra impianti differenti.',
  'psa.intro':
    'Valutazione per evento pericoloso: Fase 1 Rischio Iniziale (R₀ = P₀ × G₀), Fase 2 Verifica Misure Esistenti con evidenze, Fase 3A Rivalutazione Manuale (R_riv = P_riv × G_riv, senza abbattimenti automatici) e Fase 3B Rischio Atteso Previsionale post-intervento (R_att).',
  'psa.notaVuota':
    'Nessun evento pericoloso ancora inserito dal professionista (gli esempi dimostrativi sono esclusi dal report reale).',
  'azioni.notaVuota':
    'Nessuna azione correttiva selezionata nella sezione dedicata; il report riporta esclusivamente le azioni effettivamente spuntate dal tecnico.',
  'footer.text':
    'Documento generato con Sistema VRACU · Consorzio Impresa S.r.l. — Peschiera Borromeo (MI) · Copia conforme ai fini della redazione del Documento di Valutazione del Rischio'
} as const;

export function splitReportBulletLines(text: string): string[] {
  return (text || '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-•*]\s+/, '').trim())
    .filter((line) => line.length > 0);
}

export function resolveReportText(
  overrides: ReportTextOverrides | undefined,
  scope: ReportTextScope,
  key: string,
  defaultText: string
): string {
  const map = overrides?.[scope];
  if (map && Object.prototype.hasOwnProperty.call(map, key)) {
    return map[key];
  }
  return defaultText;
}

export function hasReportTextOverride(
  overrides: ReportTextOverrides | undefined,
  scope: ReportTextScope,
  key: string
): boolean {
  const map = overrides?.[scope];
  return Boolean(map && Object.prototype.hasOwnProperty.call(map, key));
}

export function countReportTextOverrides(
  overrides: ReportTextOverrides | undefined,
  scope: ReportTextScope
): number {
  const map = overrides?.[scope];
  return map ? Object.keys(map).length : 0;
}

export function setReportTextOverrideValue(
  current: ReportTextOverrides | undefined,
  scope: ReportTextScope,
  key: string,
  value: string,
  defaultText?: string
): ReportTextOverrides {
  const existingScope = { ...(current?.[scope] || {}) };
  if (defaultText !== undefined && value === defaultText) {
    delete existingScope[key];
  } else {
    existingScope[key] = value;
  }

  return {
    ...(current || {}),
    [scope]: existingScope,
    updatedAt: new Date().toISOString()
  };
}

export function resetSingleReportTextOverride(
  current: ReportTextOverrides | undefined,
  scope: ReportTextScope,
  key: string
): ReportTextOverrides | undefined {
  if (!current || !current[scope]) return current;
  const existingScope = { ...current[scope] };
  delete existingScope[key];
  return {
    ...current,
    [scope]: existingScope,
    updatedAt: new Date().toISOString()
  };
}

export function resetScopeReportTextOverrides(
  current: ReportTextOverrides | undefined,
  scope: ReportTextScope
): ReportTextOverrides | undefined {
  if (!current) return undefined;
  return {
    ...current,
    [scope]: {},
    updatedAt: new Date().toISOString()
  };
}

export function escapeHtmlText(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatHtmlMultiline(text: string): string {
  return escapeHtmlText(text).replace(/\r?\n/g, '<br>');
}
