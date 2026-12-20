import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  PLATFORM_ID,
  signal,
  viewChild
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-signature-pad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="border border-stone-300 rounded-xl bg-white p-3 shadow-xs">
      <div class="flex items-center justify-between mb-2">
        <span class="text-xs font-semibold uppercase tracking-wider text-stone-600">{{ label() }}</span>
        <div class="flex gap-2">
          <button
            type="button"
            (click)="clear()"
            class="min-h-11 px-2 py-1 text-xs font-medium text-stone-600 hover:text-red-700 bg-stone-100 hover:bg-stone-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
            title="Cancella firma"
          >
            <mat-icon class="text-sm! w-4! h-4! leading-none!">delete</mat-icon>
            Cancella
          </button>
        </div>
      </div>

      <div class="relative w-full h-32 bg-stone-50 border border-dashed border-stone-300 rounded-lg overflow-hidden touch-none">
        <canvas
          #canvasEl
          class="w-full h-full cursor-crosshair"
          (pointerdown)="startDrawing($event)"
          (pointermove)="draw($event)"
          (pointerup)="stopDrawing($event)"
          (pointercancel)="stopDrawing($event)"
          (lostpointercapture)="stopDrawing($event)"
        ></canvas>

        @if (!hasDrawn() && !existingDataUrl()) {
          <div class="absolute inset-0 flex items-center justify-center pointer-events-none text-stone-400 text-xs italic">
            Firma qui con il dito o mouse / stylus
          </div>
        }
      </div>
    </div>
  `
})
export class SignaturePad {
  readonly label = input<string>('Firma Digitale');
  readonly existingDataUrl = input<string>('');
  readonly signatureChange = output<string>();

  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvasEl');
  private readonly platformId = inject(PLATFORM_ID);

  readonly hasDrawn = signal(false);
  private ctx: CanvasRenderingContext2D | null = null;
  private activePointer: number | null = null;
  private lastPoint = { x: 0, y: 0 };
  private lastCanvasDataUrl = '';

  constructor() {
    effect((onCleanup) => {
      const canvas = this.canvasRef()?.nativeElement;
      const dataUrl = this.existingDataUrl();
      if (!canvas || !isPlatformBrowser(this.platformId)) return;

      if (!this.ctx) {
        const rect = canvas.getBoundingClientRect();
        canvas.width = Math.round((rect.width || 320) * 2);
        canvas.height = Math.round((rect.height || 128) * 2);
        this.ctx = canvas.getContext('2d');
        if (this.ctx) {
          this.ctx.lineWidth = 4;
          this.ctx.lineCap = 'round';
          this.ctx.fillStyle = this.ctx.strokeStyle = '#0f172a';
        }
      }

      const ctx = this.ctx;
      if (!ctx || dataUrl === this.lastCanvasDataUrl) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      this.hasDrawn.set(false);
      this.lastCanvasDataUrl = dataUrl;
      if (!dataUrl) return;

      const image = new Image();
      image.onload = () => {
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        this.hasDrawn.set(true);
      };
      image.src = dataUrl;
      onCleanup(() => { image.onload = null; });
    });
  }

  private getPoint(event: PointerEvent, canvas: HTMLCanvasElement): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height
    };
  }

  startDrawing(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.ctx || this.activePointer !== null || event.button !== 0) return;

    canvas.setPointerCapture(event.pointerId);
    this.activePointer = event.pointerId;
    this.lastPoint = this.getPoint(event, canvas);
    this.ctx.beginPath();
    this.ctx.arc(this.lastPoint.x, this.lastPoint.y, this.ctx.lineWidth / 2, 0, 2 * Math.PI);
    this.ctx.fill();
    this.hasDrawn.set(true);
  }

  draw(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.ctx || event.pointerId !== this.activePointer) return;

    const point = this.getPoint(event, canvas);
    this.ctx.beginPath();
    this.ctx.moveTo(this.lastPoint.x, this.lastPoint.y);
    this.ctx.lineTo(point.x, point.y);
    this.ctx.stroke();
    this.lastPoint = point;
  }

  stopDrawing(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || event.pointerId !== this.activePointer) return;

    this.activePointer = null;
    this.lastCanvasDataUrl = canvas.toDataURL('image/png');
    this.signatureChange.emit(this.lastCanvasDataUrl);
  }

  clear(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.ctx) return;

    this.activePointer = null;
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.hasDrawn.set(false);
    this.lastCanvasDataUrl = '';
    this.signatureChange.emit('');
  }
}
