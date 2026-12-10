import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateStandaloneHtml } from './vracu.html-export';
import { calculatePlantRisk, createDemoChecklistData } from './vracu.logic';

function makeReport(data: ReturnType<typeof createDemoChecklistData>): string {
  return generateStandaloneHtml(
    data,
    calculatePlantRisk('FR_AF', data.frAnswers, true),
    calculatePlantRisk('FR_AC', data.frAnswers, true),
    calculatePlantRisk('FR_TC', data.frAnswers, data.coolingTowers.presente),
    calculatePlantRisk('FR_IA', data.frAnswers, data.aeraulic.presente),
    calculatePlantRisk('FR_ALTRI', data.frAnswers, 'assente'),
    []
  );
}

test('standalone HTML encodes ordinary punctuation in imported report fields', () => {
  const data = createDemoChecklistData();
  data.general.denominazione = 'Piscina <Nord> & Sud';
  if (!data.general.gidi) throw new Error('Demo without GIDI');
  data.general.gidi.denominazioneReferente = 'Studio "Rossi" & Figli';
  data.structure.valutazioneEffettuata = 'NA';
  data.naMotivi = { ...data.naMotivi, valutazioneEffettuata: 'Limite < 10 & verifica' };
  const riskCode = Object.keys(data.frAnswers)[0];
  data.frAnswers[riskCode].note = 'Soglia < 10\nRilevata & verificata';

  const html = makeReport(data);
  assert.match(html, /<title>Fascicolo VRACU — Piscina &lt;Nord&gt; &amp; Sud<\/title>/);
  assert.match(html, /Studio &quot;Rossi&quot; &amp; Figli/);
  assert.match(html, /N\.A\. \(Limite &lt; 10 &amp; verifica\)/);
  assert.match(html, /Soglia &lt; 10<br>Rilevata &amp; verificata/);
});

test('standalone HTML embeds raster media without external image requests', () => {
  const data = createDemoChecklistData();
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=';
  const remotePhoto = 'https://example.test/field-photo.png';
  const svgImage = 'data:image/svg+xml;base64,PHN2Zy8+';
  data.photos = [
    { id: 'embedded', dataUrl: png, caption: 'Rilievo "Nord" & Ovest', sectionRef: 'sez1', componentLabel: 'Ingresso', timestamp: '' },
    { id: 'external', dataUrl: remotePhoto, caption: 'Foto non incorporata', sectionRef: 'sez1', componentLabel: 'Ingresso', timestamp: '' }
  ];
  data.firme.tecnicoFirmaDataUrl = png;
  data.firme.referenteFirmaDataUrl = svgImage;

  const html = makeReport(data);
  assert.ok(html.includes(`src="${png}" alt="Rilievo &quot;Nord&quot; &amp; Ovest"`));
  assert.match(html, /alt="Firma Tecnico"/);
  assert.doesNotMatch(html, /alt="Firma Referente"/);
  assert.match(html, /Immagine non disponibile/);
  assert.ok(!html.includes(remotePhoto) && !html.includes(svgImage));
});

test('standalone HTML authorizes only the fixed print script via CSP', () => {
  const html = makeReport(createDemoChecklistData());
  const scripts = [...html.matchAll(/<script>([^<]+)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const digest = createHash('sha256').update(scripts[0][1]).digest('base64');
  assert.ok(html.includes(`script-src 'sha256-${digest}'`));
  assert.match(html, /default-src 'none';/);
  assert.match(html, /id="print-report" type="button"/);
  assert.doesNotMatch(html, /\sonclick=/i);
});

test('HTML: esclude solo i blocchi scelti, conservando copertina e dati sorgente', () => {
  const data = createDemoChecklistData();
  const original = makeReport(data);
  assert.match(original, /id="report-congruence"/);
  assert.match(original, /COERENZA-ACCUMULO-FRAC7/);
  data.excludedReportSections = ['congruence', 'sampling', 'actions'];
  const selected = makeReport(data);
  assert.doesNotMatch(selected, /report-congruence|COERENZA-ACCUMULO-FRAC7|Punti di Prelievo e Prevalenza del Lotto|AZIONI CORRETTIVE SELEZIONATE PER IL PIANO/);
  assert.match(selected, /\d+\. Chiusura, Firme/);
  assert.ok(data.legionellaRows.length > 0);
});
