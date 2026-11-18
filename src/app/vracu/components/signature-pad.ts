import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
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
            class="px-2 py-1 text-xs font-medium text-stone-600 hover:text-red-700 bg-stone-100 hover:bg-stone-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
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
          (mousedown)="startDrawing($event)"
          (mousemove)="draw($event)"
          (mouseup)="stopDrawing()"
          (mouseleave)="stopDrawing()"
          (touchstart)="startTouch($event)"
          (touchmove)="moveTouch($event)"
          (touchend)="stopDrawing()"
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
export class SignaturePad implements AfterViewInit {
  readonly label = input<string>('Firma Digitale');
  readonly existingDataUrl = input<string>('');
  readonly signatureChange = output<string>();

  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvasEl');
  private readonly platformId = inject(PLATFORM_ID);

  private isDrawing = false;
  readonly hasDrawn = signal<boolean>(false);
  private ctx: CanvasRenderingContext2D | null = null;
  private lastEmittedDataUrl = '';

  constructor() {
    effect(() => {
      const dataUrl = this.existingDataUrl();
      if (!isPlatformBrowser(this.platformId)) return;
      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas || !this.ctx) return;

      if (!dataUrl) {
        this.ctx.clearRect(0, 0, canvas.width, canvas.height);
        this.hasDrawn.set(false);
        this.lastEmittedDataUrl = '';
        return;
      }

      if (dataUrl !== this.lastEmittedDataUrl) {
        const rect = canvas.getBoundingClientRect();
        this.ctx.clearRect(0, 0, canvas.width, canvas.height);
        const img = new Image();
        img.onload = () => {
          this.ctx?.drawImage(img, 0, 0, rect.width || 200, rect.height || 128);
          this.hasDrawn.set(true);
        };
        img.src = dataUrl;
      }
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas && typeof canvas.getBoundingClientRect === 'function') {
      // Set actual dimensions to match display dimensions
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * 2 || 400;
      canvas.height = rect.height * 2 || 128;
      this.ctx = canvas.getContext('2d');
      if (this.ctx) {
        this.ctx.scale(2, 2);
        this.ctx.lineWidth = 2;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.strokeStyle = '#0f172a'; // slate-900

        // If existing data URL
        const dataUrl = this.existingDataUrl();
        if (dataUrl) {
          const img = new Image();
          img.onload = () => {
            this.ctx?.drawImage(img, 0, 0, rect.width, rect.height);
            this.hasDrawn.set(true);
          };
          img.src = dataUrl;
        }
      }
    }
  }

  startDrawing(event: MouseEvent): void {
    this.isDrawing = true;
    this.hasDrawn.set(true);
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.ctx) return;
    const rect = canvas.getBoundingClientRect();
    this.ctx.beginPath();
    this.ctx.moveTo(event.clientX - rect.left, event.clientY - rect.top);
  }

  draw(event: MouseEvent): void {
    if (!this.isDrawing || !this.ctx) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    this.ctx.lineTo(event.clientX - rect.left, event.clientY - rect.top);
    this.ctx.stroke();
  }

  stopDrawing(): void {
    if (this.isDrawing && this.ctx) {
      this.isDrawing = false;
      const canvas = this.canvasRef()?.nativeElement;
      if (canvas) {
        const dataUrl = canvas.toDataURL('image/png');
        this.lastEmittedDataUrl = dataUrl;
        this.signatureChange.emit(dataUrl);
      }
    }
  }

  startTouch(event: TouchEvent): void {
    event.preventDefault();
    if (event.touches.length > 0) {
      this.isDrawing = true;
      this.hasDrawn.set(true);
      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas || !this.ctx) return;
      const rect = canvas.getBoundingClientRect();
      const touch = event.touches[0];
      this.ctx.beginPath();
      this.ctx.moveTo(touch.clientX - rect.left, touch.clientY - rect.top);
    }
  }

  moveTouch(event: TouchEvent): void {
    event.preventDefault();
    if (!this.isDrawing || !this.ctx) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const touch = event.touches[0];
    this.ctx.lineTo(touch.clientX - rect.left, touch.clientY - rect.top);
    this.ctx.stroke();
  }

  clear(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas && this.ctx) {
      this.ctx.clearRect(0, 0, canvas.width, canvas.height);
      this.hasDrawn.set(false);
      this.lastEmittedDataUrl = '';
      this.signatureChange.emit('');
    }
  }
}
