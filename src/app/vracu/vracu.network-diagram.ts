import type { VracuChecklistData } from './vracu.types';
import { hasPlantSurveyData, NETWORK_LABELS, totalPointsOfUse, ZONE_USE_LABELS, type SurveyColumn } from './vracu.plant-survey';

/**
 * Schema funzionale della rete ricostruito dal rilievo (Sez. 3.5), sul modello delle
 * Figure 3-6 di ISTISAN 22/32: consegna → trattamenti → accumuli AFS → distribuzione AFS,
 * centrali ACS → colonne → zone servite, con ricircolo, misure, tratti a ristagno e connessioni.
 * Non è in scala e non sostituisce lo schema as-built dell'impianto.
 */

export const DIAGRAM_DISCLAIMER =
  'Schema funzionale ricostruito dal sopralluogo, non in scala. Non sostituisce lo schema as-built dell’impianto (DM 37/2008).';

export interface NetworkDiagram {
  svg: string;
  width: number;
  height: number;
  /** Elementi segnalati in rosso sullo schema, già spiegati in parole per la didascalia. */
  findings: string[];
}

const C = {
  afs: '#2563eb',
  acs: '#dc2626',
  ret: '#f97316',
  ink: '#1f2937',
  muted: '#6b7280',
  rule: '#d1d5db',
  box: '#f8fafc',
  warn: '#fef3c7',
  warnInk: '#92400e',
  bad: '#b91c1c'
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const num = (s: string | undefined) => {
  const n = parseFloat(String(s ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

function text(x: number, y: number, value: string, opts: { size?: number; color?: string; bold?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}) {
  const { size = 11, color = C.ink, bold = false, anchor = 'start' } = opts;
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}"${bold ? ' font-weight="700"' : ''} text-anchor="${anchor}">${esc(value)}</text>`;
}

function box(x: number, y: number, w: number, h: number, lines: string[], opts: { fill?: string; stroke?: string; title?: boolean } = {}) {
  const { fill = C.box, stroke = C.rule } = opts;
  const body = lines.map((l, i) => text(x + w / 2, y + 16 + i * 13, clip(l, Math.floor(w / 6.2)), { size: i === 0 ? 11 : 10, bold: i === 0, anchor: 'middle', color: i === 0 ? C.ink : C.muted })).join('');
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>${body}`;
}

const line = (x1: number, y1: number, x2: number, y2: number, color: string, width = 2.5, dash = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`;

const arrow = (x1: number, y: number, x2: number, color: string) =>
  line(x1, y, x2 - 6, y, color, 2.5) + `<polygon points="${x2},${y} ${x2 - 8},${y - 5} ${x2 - 8},${y + 5}" fill="${color}"/>`;

export function hasNetworkDiagram(data: VracuChecklistData): boolean {
  const s = data.rilievoImpianto;
  return !!s && hasPlantSurveyData(s) && (s.colonne.length > 0 || s.zone.length > 0);
}

export function buildNetworkDiagram(data: VracuChecklistData): NetworkDiagram | null {
  if (!hasNetworkDiagram(data)) return null;
  const s = data.rilievoImpianto!;
  const findings: string[] = [];
  const parts: string[] = [];

  // Colonne: prima AFS, poi ACS raggruppate per centrale
  const generators = (data.hotWater.compartiGeneratori || []);
  const afsCols = s.colonne.filter((c) => c.linea !== 'ACS');
  const acsGroups = new Map<string, SurveyColumn[]>();
  for (const c of s.colonne.filter((col) => col.linea === 'ACS')) {
    const key = c.generatoreId || '';
    acsGroups.set(key, [...(acsGroups.get(key) || []), c]);
  }
  const groups = [afsCols, ...acsGroups.values()].filter((g) => g.length);
  const ordered = groups.flat();
  const labelW = 210;
  const colGap = 80;
  const groupGap = 110;
  const firstColX = labelW + 60;
  const colX = new Map<string, number>();
  let cursor = firstColX;
  groups.forEach((group, gi) => {
    if (gi > 0) cursor += groupGap;
    group.forEach((c, i) => {
      if (i > 0) cursor += colGap;
      colX.set(c.id, cursor);
    });
  });
  const lastColX = cursor;
  const markersX = lastColX + 50;

  // Fascia superiore: catena di alimentazione
  const chain: { title: string; sub: string }[] = [];
  const d = s.consegna;
  chain.push({ title: 'Punto di consegna', sub: [d.ubicazione, d.contatore === 'SI' ? 'contatore' : '', d.valvolaNonRitorno === 'SI' ? 'non ritorno' : ''].filter(Boolean).join(' · ') });
  const treatments = (data.filtriRows || []).filter((r) => r.tipo || r.componenteUbicazione);
  if (data.structure.sistemaDisinfezione === 'SI' || treatments.length) {
    const kinds: string[] = [...new Set(treatments.map((r) => r.tipo).filter((t): t is NonNullable<typeof t> => !!t && t !== 'dosaggio'))];
    if (data.structure.sistemaDisinfezione === 'SI' || treatments.some((r) => r.tipo === 'dosaggio')) kinds.push('disinfezione');
    chain.push({ title: 'Trattamenti', sub: kinds.join(', ') || 'presenti' });
  }
  if (data.coldWater.serbatoiRaccolta.startsWith('SI_')) {
    chain.push({ title: 'Accumulo AFS', sub: [data.coldWater.numeroSerbatoi && `${data.coldWater.numeroSerbatoi} serbatoi`, data.coldWater.capacitaTotale && `${data.coldWater.capacitaTotale} L`].filter(Boolean).join(' · ') });
  }
  if (d.pressurizzazione === 'SI') chain.push({ title: 'Pressurizzazione', sub: 'autoclave' });
  const chainW = 150;
  const chainGap = 34;
  let x = 20;
  const chainY = 20;
  chain.forEach((item, i) => {
    parts.push(box(x, chainY, chainW, 46, [item.title, item.sub]));
    if (i < chain.length - 1) parts.push(arrow(x + chainW, chainY + 23, x + chainW + chainGap, C.afs));
    x += chainW + chainGap;
  });
  const chainEndX = x - chainGap;

  // Distribuzione AFS (collettore)
  const busY = 110;
  const busStart = 20 + chainW / 2;
  const acsCentres = [...acsGroups.entries()].map(([genId, cols]) => {
    const xs = cols.map((c) => colX.get(c.id)!);
    return { genId, cols, cx: (Math.min(...xs) + Math.max(...xs)) / 2, x1: Math.min(...xs), x2: Math.max(...xs) };
  });
  const busEnd = Math.max(lastColX, chainEndX - chainW / 2, ...acsCentres.map((c) => c.cx), busStart + 40);
  parts.push(line(busStart, chainY + 46, busStart, busY, C.afs));
  if (chain.length > 1) parts.push(line(chainEndX - chainW / 2, chainY + 46, chainEndX - chainW / 2, busY, C.afs));
  parts.push(line(busStart, busY, busEnd, busY, C.afs));
  parts.push(text(busStart + 4, busY - 6, 'Distribuzione AFS', { size: 10, color: C.afs, bold: true }));

  // Connessioni con altre reti, appese al collettore AFS a destra
  let connX = busEnd + 40;
  let connFrom = busEnd;
  for (const conn of s.connessioni) {
    const bad = conn.antiriflusso === 'NO';
    const unknown = conn.antiriflusso !== 'SI' && !bad;
    if (bad) findings.push(`connessione con ${NETWORK_LABELS[conn.rete]} senza dispositivo antiriflusso`);
    parts.push(line(connFrom, busY, connX, busY, C.afs, 1.5, '4 3'));
    connFrom = connX + 150;
    parts.push(box(connX, busY - 23, 150, 46, [NETWORK_LABELS[conn.rete], bad ? 'senza antiriflusso' : unknown ? 'antiriflusso non verificato' : 'con antiriflusso'], {
      fill: bad ? '#fee2e2' : unknown ? C.warn : C.box, stroke: bad ? C.bad : C.rule
    }));
    connX += 170;
  }

  // Centrali ACS
  const centreY = 150;
  const acsBusY = 220;
  for (const centre of acsCentres) {
    const gen = generators.find((g) => g.id === centre.genId);
    const w = Math.min(Math.max(150, centre.x2 - centre.x1 + 60), centre.x2 - centre.x1 + groupGap + 40);
    parts.push(line(centre.cx, busY, centre.cx, centreY, C.afs));
    parts.push(box(centre.cx - w / 2, centreY, w, 42, [`Centrale ACS ${gen?.compartoEdificio || ''}`.trim(), gen?.generatore || 'generatore non indicato'], { fill: '#fef2f2' }));
    parts.push(line(centre.cx, centreY + 42, centre.cx, acsBusY, C.acs));
    parts.push(line(centre.x1, acsBusY, centre.x2, acsBusY, C.acs));
  }

  // Zone
  const rowY0 = 270;
  const rowH = 58;
  const zoneY = new Map(s.zone.map((z, i) => [z.id, rowY0 + i * rowH]));
  const readings = new Map<string, { label: string; bad: boolean }>();
  const tAcsMin = 50;
  for (const r of data.temperatureRows || []) {
    const acs = num(r.tempAcs);
    const afs = num(r.tempAfs);
    const bad = (acs !== null && acs < tAcsMin) || (afs !== null && afs > 20);
    readings.set(r.id, { label: [acs !== null && `ACS ${acs} °C`, afs !== null && `AFS ${afs} °C`].filter(Boolean).join(' · ') || 'T', bad });
  }
  for (const r of data.ramiMortiRows || []) readings.set(r.id, { label: r.condizione === 'ramo_morto' ? 'Ramo morto' : 'Ristagno', bad: true });
  for (const r of data.tmvAudit?.devices || []) readings.set(r.id, { label: 'TMV', bad: false });

  s.zone.forEach((z) => {
    const y = zoneY.get(z.id)!;
    const low = z.uso === 'intermittente' || z.uso === 'stagionale';
    parts.push(`<rect x="10" y="${y}" width="${Math.max(markersX + 230, connX) - 10}" height="${rowH - 8}" rx="6" fill="${low ? C.warn : '#ffffff'}" stroke="${C.rule}"/>`);
    const title = [z.piano, z.nome].filter(Boolean).join(' · ') || 'Zona';
    parts.push(text(20, y + 17, clip(title, 30), { bold: true }));
    parts.push(text(20, y + 31, clip([z.edificio, z.utenzaFragile ? 'utenza fragile' : ''].filter(Boolean).join(' · '), 36), { size: 10, color: C.muted }));
    const meta = [`${totalPointsOfUse(z)} punti d’uso`, z.uso ? ZONE_USE_LABELS[z.uso] : ''].filter(Boolean).join(' · ');
    parts.push(text(20, y + 44, clip(meta, 38), { size: 10, color: low ? C.warnInk : C.muted }));
    // Marcatori: misure, ristagni, TMV
    let mx = markersX;
    for (const id of z.rilieviIds) {
      const r = readings.get(id);
      if (!r) continue;
      if (r.bad) findings.push(`${title}: ${r.label}`);
      const w = Math.max(44, r.label.length * 6.4 + 14);
      parts.push(`<rect x="${mx}" y="${y + 14}" width="${w}" height="20" rx="10" fill="${r.bad ? '#fee2e2' : '#eef2ff'}" stroke="${r.bad ? C.bad : '#c7d2fe'}"/>`);
      parts.push(text(mx + w / 2, y + 28, r.label, { size: 10, anchor: 'middle', color: r.bad ? C.bad : C.ink }));
      mx += w + 6;
    }
  });

  // Colonne verticali e allacciamenti alle zone
  for (const c of ordered) {
    const cx = colX.get(c.id)!;
    const acs = c.linea === 'ACS';
    const served = s.zone.filter((z) => z.colonneIds.includes(c.id)).map((z) => zoneY.get(z.id)! + (rowH - 8) / 2);
    const top = acs ? acsBusY : busY;
    const bottom = served.length ? Math.max(...served) : top + 30;
    parts.push(line(cx, top, cx, bottom, acs ? C.acs : C.afs, 3));
    for (const y of served) parts.push(`<circle cx="${cx}" cy="${y}" r="5" fill="${acs ? C.acs : C.afs}"/>`);
    if (acs && c.ricircolata === 'SI') {
      const centre = acsCentres.find((g) => g.cols.includes(c));
      const rx = cx + 10;
      parts.push(line(rx, bottom, rx, acsBusY + 14, C.ret, 2, '6 4'));
      if (centre) parts.push(line(rx, acsBusY + 14, centre.cx + 8, acsBusY + 14, C.ret, 2, '6 4'));
      const rec = (data.ricircoloRows || []).find((r) => r.id === c.ricircoloRowId);
      const tr = num(rec?.tempRitorno);
      if (tr !== null) {
        const bad = tr < 50;
        if (bad) findings.push(`colonna ${c.codice || ''}: ritorno ricircolo ${tr} °C`.replace('  ', ' '));
        parts.push(text(rx + 4, bottom + 14, `rit. ${tr} °C`, { size: 9, color: bad ? C.bad : C.ret, bold: bad }));
      }
    } else if (acs && c.ricircolata === 'NO') {
      parts.push(text(cx + 6, bottom + 14, 'senza ricircolo', { size: 9, color: C.muted }));
    }
    parts.push(`<rect x="${cx - 26}" y="${top - 9}" width="52" height="16" rx="3" fill="#ffffff" stroke="${acs ? C.acs : C.afs}"/>`);
    parts.push(text(cx, top + 3, clip(c.codice || c.linea, 9), { size: 10, bold: true, anchor: 'middle', color: acs ? C.acs : C.afs }));
  }

  // Legenda e avvertenza
  const zonesBottom = s.zone.length ? rowY0 + s.zone.length * rowH : rowY0;
  const legendY = zonesBottom + 22;
  const legend = [
    line(20, legendY, 50, legendY, C.afs) + text(56, legendY + 4, 'AFS', { size: 10 }),
    line(100, legendY, 130, legendY, C.acs) + text(136, legendY + 4, 'ACS', { size: 10 }),
    line(180, legendY, 210, legendY, C.ret, 2, '6 4') + text(216, legendY + 4, 'Ricircolo', { size: 10 }),
    `<rect x="290" y="${legendY - 7}" width="22" height="14" fill="${C.warn}" stroke="${C.rule}"/>` + text(318, legendY + 4, 'Uso intermittente o stagionale', { size: 10 }),
    `<rect x="500" y="${legendY - 7}" width="22" height="14" rx="7" fill="#fee2e2" stroke="${C.bad}"/>` + text(528, legendY + 4, 'Criticità', { size: 10 })
  ];
  parts.push(...legend);

  const width = Math.ceil(Math.max(markersX + 240, connX + 10, 760));
  const height = Math.ceil(legendY + 18);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Inter, Arial, Helvetica, sans-serif">` +
    `<rect width="100%" height="100%" fill="#ffffff"/>${parts.join('')}</svg>`;
  return { svg, width, height, findings: [...new Set(findings)] };
}

export function svgDataUrl(svg: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
