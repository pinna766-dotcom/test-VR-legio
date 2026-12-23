import type { VracuChecklistData, WorkerExposure, WorkerJob } from './vracu.types';

/** Dati sull'esposizione dei lavoratori forniti dal datore di lavoro. Nulla viene supposto o precompilato. */
export function emptyWorkerExposure(): WorkerExposure {
  return {
    datoreLavoro: '', rspp: '', medicoCompetente: '', rls: '', dvrRiferimento: '', dvrData: '',
    dvrLegionella: 'NON_VERIFICATO', formazione: 'NON_VERIFICATO', mansioni: [], note: ''
  };
}

/** Scheda completa anche quando la pratica è precedente o importata con campi mancanti. */
export function workerExposure(data: VracuChecklistData): WorkerExposure {
  const x = data.esposizioneLavoratori;
  return { ...emptyWorkerExposure(), ...x, mansioni: (x?.mansioni ?? []).map((m) => ({ ...emptyJob(m.id), ...m })) };
}

export function emptyJob(id: string): WorkerJob {
  return { id, mansione: '', addetti: '', attivita: '', misure: '' };
}

export function hasWorkerData(x: WorkerExposure): boolean {
  return [x.datoreLavoro, x.rspp, x.medicoCompetente, x.rls, x.dvrRiferimento, x.dvrData, x.note].some((v) => v.trim()) ||
    [x.dvrLegionella, x.formazione].some((v) => v !== 'NON_VERIFICATO' && !!v) ||
    x.mansioni.some((m) => [m.mansione, m.addetti, m.attivita, m.misure].some((v) => v.trim()));
}
