import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FIRST_CHAPTER, LAST_CHAPTER, resolveReportOrder } from '../vracu.report-order';
import {
  DEFAULT_REPORT_STYLE, REPORT_CONFIDENTIALITY, REPORT_COVERS, REPORT_DENSITIES, REPORT_FONTS, REPORT_PALETTES,
  resolveReportStyle, validLogo, type ReportStyle
} from '../vracu.report-style';
import { VracuService } from '../vracu.service';

type Tab = 'profili' | 'stile' | 'ordine';

/** Look, client profiles and chapter order of the final report. The same choices drive preview, Word and PDF. */
@Component({
  selector: 'app-report-design-panel',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block print:hidden' },
  template: `
    <div class="rounded-2xl bg-white border border-slate-200 shadow-sm text-slate-800">
      <button type="button" class="w-full p-3 sm:px-5 flex items-center gap-3 text-left cursor-pointer"
        [attr.aria-expanded]="open()" (click)="open.set(!open())">
        <mat-icon class="text-brand-700 shrink-0">{{ open() ? 'expand_less' : 'expand_more' }}</mat-icon>
        <span class="flex-1 min-w-0">
          <strong class="block text-sm text-brand-950">Stile, profili e ordine dei capitoli</strong>
          <span class="text-xs text-slate-600">{{ summary() }}</span>
        </span>
        <span class="flex gap-1 shrink-0" aria-hidden="true">
          <span class="size-4 rounded-full border border-slate-300" [style.background]="'#' + look().color.title"></span>
          <span class="size-4 rounded-full border border-slate-300" [style.background]="'#' + look().color.accent"></span>
          <span class="size-4 rounded-full border border-slate-300" [style.background]="'#' + look().color.head"></span>
        </span>
      </button>
      @if (open()) {
        <div class="border-t border-slate-200 px-4 py-3 text-sm space-y-3">
          <div role="tablist" aria-label="Impostazioni della relazione" class="inline-flex p-1 rounded-xl bg-slate-100 gap-1">
            @for (t of tabs; track t.id) {
              <button type="button" role="tab" [attr.aria-selected]="tab() === t.id"
                class="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                [class.bg-white]="tab() === t.id" [class.shadow-xs]="tab() === t.id" [class.text-brand-900]="tab() === t.id"
                (click)="tab.set(t.id)">{{ t.label }}</button>
            }
          </div>

          @switch (tab()) {
            @case ('profili') {
              <p class="text-xs text-slate-600">Un profilo applica insieme grafica, capitoli inclusi e ordine. Sostituisce le scelte attuali di questo sopralluogo; il logo resta quello caricato.</p>
              <ul class="grid sm:grid-cols-2 gap-2">
                @for (p of s.reportProfiles(); track p.id) {
                  <li class="rounded-xl border border-slate-200 p-3 flex flex-col gap-1">
                    <strong class="text-sm">{{ p.name }}</strong>
                    <span class="text-xs text-slate-600 flex-1">{{ p.description }}</span>
                    <span class="flex gap-2 pt-1">
                      <button type="button" class="px-3 py-1.5 rounded-lg bg-brand-800 text-white text-xs font-bold cursor-pointer"
                        [attr.data-profile]="p.id" (click)="s.applyReportProfile(p.id)">Applica</button>
                      @if (!p.builtIn) {
                        <button type="button" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                          (click)="s.deleteReportProfile(p.id)">Elimina</button>
                      }
                    </span>
                  </li>
                }
              </ul>
              <form class="flex flex-wrap gap-2 items-end" (submit)="$event.preventDefault(); save()">
                <label class="flex-1 min-w-48 text-xs font-semibold">Salva le scelte attuali come profilo
                  <input class="block w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-base font-normal"
                    placeholder="Es. Hotel catena Rossi" [value]="profileName()" (input)="profileName.set($any($event.target).value)">
                </label>
                <button type="submit" class="px-3 py-2.5 rounded-lg border border-brand-700 text-brand-900 text-xs font-bold cursor-pointer disabled:opacity-40"
                  [disabled]="!profileName().trim()">Salva profilo</button>
              </form>
            }
            @case ('stile') {
              <fieldset>
                <legend class="text-xs font-bold text-brand-950 mb-1">Colori</legend>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  @for (p of palettes; track p.id) {
                    <label class="flex items-start gap-2 rounded-xl border p-2 cursor-pointer"
                      [class.border-brand-700]="style().palette === p.id" [class.border-slate-200]="style().palette !== p.id">
                      <input type="radio" name="report-palette" class="mt-1" [checked]="style().palette === p.id" (change)="set({ palette: p.id })">
                      <span class="min-w-0">
                        <span class="flex gap-1 mb-0.5" aria-hidden="true">
                          <span class="size-3 rounded-full" [style.background]="'#' + swatch(p.id).title"></span>
                          <span class="size-3 rounded-full" [style.background]="'#' + swatch(p.id).accent"></span>
                          <span class="size-3 rounded-full border border-slate-300" [style.background]="'#' + swatch(p.id).head"></span>
                        </span>
                        <span class="block text-xs font-semibold">{{ p.label }}</span>
                        <span class="block text-[11px] text-slate-500">{{ p.hint }}</span>
                      </span>
                    </label>
                  }
                </div>
              </fieldset>
              <div class="grid sm:grid-cols-2 gap-3">
                <label class="text-xs font-semibold">Carattere
                  <select class="block w-full mt-1 px-2 py-2 border border-slate-300 rounded-lg text-base font-normal"
                    (change)="set({ font: $any($event.target).value })">
                    @for (f of fonts; track f.id) { <option [value]="f.id" [selected]="style().font === f.id">{{ f.label }}</option> }
                  </select>
                </label>
                <label class="text-xs font-semibold">Densità
                  <select class="block w-full mt-1 px-2 py-2 border border-slate-300 rounded-lg text-base font-normal"
                    (change)="set({ density: $any($event.target).value })">
                    @for (d of densities; track d.id) { <option [value]="d.id" [selected]="style().density === d.id">{{ d.label }}</option> }
                  </select>
                </label>
                <label class="text-xs font-semibold">Copertina
                  <select class="block w-full mt-1 px-2 py-2 border border-slate-300 rounded-lg text-base font-normal"
                    (change)="set({ cover: $any($event.target).value })">
                    @for (c of covers; track c.id) { <option [value]="c.id" [selected]="style().cover === c.id">{{ c.label }} · {{ c.hint }}</option> }
                  </select>
                </label>
                <label class="text-xs font-semibold">Dicitura di riservatezza
                  <select class="block w-full mt-1 px-2 py-2 border border-slate-300 rounded-lg text-base font-normal"
                    (change)="set({ confidentiality: $any($event.target).value })">
                    @for (c of labels; track c.id) { <option [value]="c.id" [selected]="style().confidentiality === c.id">{{ c.label }}</option> }
                  </select>
                </label>
              </div>
              <div class="flex flex-wrap items-center gap-3">
                @if (style().logo) {
                  <img [src]="style().logo" alt="Logo dello studio" class="h-10 max-w-40 object-contain border border-slate-200 rounded p-1">
                  <button type="button" class="text-xs font-bold text-brand-800 cursor-pointer" (click)="set({ logo: '' })">Rimuovi logo</button>
                }
                <label class="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer">
                  {{ style().logo ? 'Sostituisci logo' : 'Carica logo dello studio (PNG o JPEG)' }}
                  <input type="file" accept="image/png,image/jpeg" class="sr-only" (change)="logo($event)">
                </label>
                @if (logoError()) { <span class="text-xs text-amber-800" role="alert">{{ logoError() }}</span> }
              </div>
              <p class="text-xs text-slate-600">Il carattere è incorporato nel Word e nel PDF: il documento appare uguale su qualsiasi computer. Le tabelle restano leggibili anche in stampa in bianco e nero.</p>
              @if (s.hasCustomReportStyle()) {
                <button type="button" class="text-xs font-bold text-brand-800 cursor-pointer" (click)="reset()">Ripristina la grafica predefinita</button>
              }
            }
            @case ('ordine') {
              <p class="text-xs text-slate-600">Premessa e Allegati restano al loro posto. Spostando un capitolo o un sottocapitolo, numeri, sommario e rimandi interni (§) si aggiornano in anteprima, Word e PDF. Anche nei testi scritti a mano i rimandi come «§ 8.2» o «capitolo 7» seguono il nuovo ordine; i riferimenti a norme e linee guida (es. «§ 5.4.2 del Rapporto ISTISAN») restano come scritti. Nei campi del sopralluogo scrivi i numeri della relazione standard.</p>
              <ol class="divide-y divide-slate-100 border-y border-slate-200">
                @for (ch of chapters(); track ch.id) {
                  <li class="py-1.5">
                    <div class="flex items-center gap-2">
                      <span class="flex-1 min-w-0 font-semibold text-xs sm:text-sm" [class.text-slate-400]="!s.sectionChecked(ch.id)">{{ ch.title }}</span>
                      @if (ch.sections.length) {
                        <button type="button" class="px-2 py-1 text-xs text-brand-800 cursor-pointer" [attr.aria-expanded]="expanded() === ch.id"
                          (click)="expanded.set(expanded() === ch.id ? '' : ch.id)">Sottocapitoli</button>
                      }
                      @if (ch.movable) {
                        <button type="button" class="p-1 rounded border border-slate-300 disabled:opacity-30 cursor-pointer"
                          [disabled]="ch.first" [attr.aria-label]="'Sposta su: ' + ch.title" (click)="s.moveReportItem('', ch.id, -1)">
                          <mat-icon class="text-base! w-4! h-4! leading-none!">arrow_upward</mat-icon></button>
                        <button type="button" class="p-1 rounded border border-slate-300 disabled:opacity-30 cursor-pointer"
                          [disabled]="ch.last" [attr.aria-label]="'Sposta giù: ' + ch.title" (click)="s.moveReportItem('', ch.id, 1)">
                          <mat-icon class="text-base! w-4! h-4! leading-none!">arrow_downward</mat-icon></button>
                      } @else {
                        <span class="text-[11px] text-slate-500 px-1">fisso</span>
                      }
                    </div>
                    @if (expanded() === ch.id) {
                      <ol class="ml-5 mt-1 space-y-1">
                        @for (sec of ch.sections; track sec.id; let i = $index) {
                          <li class="flex items-center gap-2 text-xs">
                            <span class="flex-1 min-w-0" [class.text-slate-400]="!s.sectionChecked(sec.id)">{{ sec.title }}</span>
                            <button type="button" class="p-1 rounded border border-slate-300 disabled:opacity-30 cursor-pointer"
                              [disabled]="i === 0" [attr.aria-label]="'Sposta su: ' + sec.title" (click)="s.moveReportItem(ch.id, sec.id, -1)">
                              <mat-icon class="text-base! w-4! h-4! leading-none!">arrow_upward</mat-icon></button>
                            <button type="button" class="p-1 rounded border border-slate-300 disabled:opacity-30 cursor-pointer"
                              [disabled]="i === ch.sections.length - 1" [attr.aria-label]="'Sposta giù: ' + sec.title" (click)="s.moveReportItem(ch.id, sec.id, 1)">
                              <mat-icon class="text-base! w-4! h-4! leading-none!">arrow_downward</mat-icon></button>
                          </li>
                        }
                      </ol>
                    }
                  </li>
                }
              </ol>
              @if (s.hasCustomReportOrder()) {
                <button type="button" class="text-xs font-bold text-brand-800 cursor-pointer" (click)="s.resetReportOrder()">Ripristina l’ordine originale</button>
              }
            }
          }
        </div>
      }
    </div>
  `
})
export class ReportDesignPanel {
  readonly s = inject(VracuService);
  readonly open = signal(false);
  readonly tab = signal<Tab>('profili');
  readonly expanded = signal('');
  readonly profileName = signal('');
  readonly logoError = signal('');
  readonly tabs: { id: Tab; label: string }[] = [
    { id: 'profili', label: 'Profili' }, { id: 'stile', label: 'Grafica' }, { id: 'ordine', label: 'Ordine dei capitoli' }
  ];
  readonly palettes = REPORT_PALETTES;
  readonly fonts = REPORT_FONTS;
  readonly densities = REPORT_DENSITIES;
  readonly covers = REPORT_COVERS;
  readonly labels = REPORT_CONFIDENTIALITY;
  readonly style = this.s.reportStyle;
  readonly look = computed(() => resolveReportStyle(this.style()));

  readonly summary = computed(() => {
    const st = this.style();
    const name = (list: readonly { id: string; label: string }[], id: string) => list.find(i => i.id === id)?.label ?? '';
    return [name(this.palettes, st.palette), name(this.fonts, st.font), 'copertina ' + name(this.covers, st.cover).toLowerCase(),
      this.s.hasCustomReportOrder() ? 'ordine personalizzato' : ''].filter(Boolean).join(' · ');
  });

  readonly chapters = computed(() => {
    const outline = this.s.sectionItems();
    const titles = new Map(this.s.orderedSectionItems().map(i => [i.id, i.title]));
    const order = resolveReportOrder(outline, this.s.data().reportOrder);
    const ids = [FIRST_CHAPTER, ...order.chapters, LAST_CHAPTER].filter(id => titles.has(id));
    return ids.map(id => {
      const movable = id !== FIRST_CHAPTER && id !== LAST_CHAPTER;
      const index = order.chapters.indexOf(id);
      return {
        id, title: titles.get(id) ?? id, movable, first: index === 0, last: index === order.chapters.length - 1,
        sections: (order.sections[id] ?? []).map(sid => ({ id: sid, title: titles.get(sid) ?? sid }))
      };
    });
  });

  swatch(id: string) {
    return resolveReportStyle({ palette: id as ReportStyle['palette'] }).color;
  }

  set(patch: Partial<ReportStyle>): void { this.s.setReportStyle(patch); }

  reset(): void {
    this.s.setReportStyle({ ...DEFAULT_REPORT_STYLE });
  }

  save(): void {
    const name = this.profileName().trim();
    if (!name) return;
    this.s.saveReportProfile(name);
    this.profileName.set('');
  }

  /** Downscale to at most 600 × 240 px so the logo stays light in saved surveys and backups. */
  async logo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.logoError.set('');
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) {
      this.logoError.set('Formato non supportato: usa un file PNG o JPEG.');
      return;
    }
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await img.decode();
      URL.revokeObjectURL(url);
      const scale = Math.min(1, 600 / img.width, 240 / img.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      const png = file.type === 'image/png';
      const data = canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.88);
      if (!validLogo(data)) {
        this.logoError.set('Immagine troppo pesante: usa un logo più semplice o in JPEG.');
        return;
      }
      this.set({ logo: data });
    } catch {
      this.logoError.set('Immagine non leggibile.');
    }
  }
}
