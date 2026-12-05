import { ChangeDetectionStrategy, Component, Inject, OnDestroy } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ImageCroppedEvent, ImageTransform } from 'ngx-image-cropper';
import { TranslatorService } from '../translator.service';

/** Limiti dell'endpoint /api/gemini */
export const SCAN_MAX_IMAGES = 4;
export const SCAN_MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface ScanNotesDialogData {
  maxImages?: number;
}

interface ScanImage {
  /** File inviato al server (ritagliato, se l'utente l'ha fatto) */
  file: File;
  /** File originale: un nuovo ritaglio riparte sempre da qui */
  original: File;
  url: string;
}

interface CropSession {
  file: File;
  /** Indice dell'immagine da sostituire; null = foto appena scattata da aggiungere */
  index: number | null;
}

/**
 * Raccoglie fino a 4 foto di appunti (fotocamera o galleria), permette di
 * ritagliarle e restituisce i file da convertire in Markdown, nell'ordine mostrato.
 */
@Component({
  selector: 'app-scan-notes-dialog',
  templateUrl: './scan-notes-dialog.component.html',
  styleUrls: ['./scan-notes-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ScanNotesDialogComponent implements OnDestroy {
  readonly maxImages: number;
  images: ScanImage[] = [];
  crop: CropSession | null = null;
  canvasRotation = 0;
  transform: ImageTransform = {};
  cropperReady = false;
  message = '';
  /** Fotocamera diretta solo dove ha senso (telefoni e tablet) */
  readonly showCamera =
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  private croppedBlob: Blob | null = null;

  constructor(
    @Inject(MAT_DIALOG_DATA) data: ScanNotesDialogData | null,
    private dialogRef: MatDialogRef<ScanNotesDialogComponent, File[]>,
    public translator: TranslatorService,
  ) {
    this.maxImages = data?.maxImages ?? SCAN_MAX_IMAGES;
  }

  static open(dialog: MatDialog): MatDialogRef<ScanNotesDialogComponent, File[]> {
    return dialog.open(ScanNotesDialogComponent, {
      data: { maxImages: SCAN_MAX_IMAGES },
      width: '560px',
      maxWidth: '94vw',
      autoFocus: false,
    });
  }

  get isFull(): boolean {
    return this.images.length >= this.maxImages;
  }

  /** Caselle vuote da mostrare nella griglia */
  get emptySlots(): number[] {
    return Array.from({ length: Math.max(this.maxImages - this.images.length, 0) }, (_, i) => i);
  }

  // ------------------------------------------------------------ acquisizione

  /** Foto appena scattata: si apre subito il ritaglio */
  onCameraCapture(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !this.accept(file)) return;
    if (this.isFull) {
      this.message = this.limitMessage();
      return;
    }
    this.startCrop(file, null);
  }

  /** Immagini dalla galleria: aggiunte subito, fino al limite (ritaglio facoltativo) */
  onGalleryPick(event: Event): void {
    const files = Array.from((event.target as HTMLInputElement).files ?? []);
    const valid = files.filter((f) => this.accept(f));
    const free = this.maxImages - this.images.length;
    valid.slice(0, free).forEach((f) => this.addImage(f, f));
    if (valid.length > free) {
      this.message = this.limitMessage();
    }
  }

  private accept(file: File): boolean {
    this.message = '';
    if (!file.type.startsWith('image/')) {
      this.message = this.translator.t('scanNotAnImage');
      return false;
    }
    if (file.size > SCAN_MAX_IMAGE_BYTES) {
      this.message = this.translator.t('scanImageTooLarge').replace('{name}', file.name);
      return false;
    }
    return true;
  }

  private limitMessage(): string {
    return this.translator.t('scanLimitReached').replace('{n}', String(this.maxImages));
  }

  private addImage(file: File, original: File): void {
    this.images.push({ file, original, url: URL.createObjectURL(file) });
  }

  remove(index: number): void {
    const [removed] = this.images.splice(index, 1);
    if (removed) URL.revokeObjectURL(removed.url);
    this.message = '';
  }

  /** Sposta un'immagine di una posizione (l'ordine è quello inviato a Gemini) */
  move(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.images.length) return;
    [this.images[index], this.images[target]] = [this.images[target], this.images[index]];
  }

  // ---------------------------------------------------------------- ritaglio

  editImage(index: number): void {
    this.startCrop(this.images[index].original, index);
  }

  private startCrop(file: File, index: number | null): void {
    this.crop = { file, index };
    this.canvasRotation = 0;
    this.transform = {};
    this.croppedBlob = null;
    this.cropperReady = false;
  }

  onImageCropped(event: ImageCroppedEvent): void {
    this.croppedBlob = event.blob ?? null;
  }

  onCropperReady(): void {
    this.cropperReady = true;
  }

  onCropLoadFailed(): void {
    this.message = this.translator.t('scanNotAnImage');
    this.cancelCrop();
  }

  rotate(delta: -1 | 1): void {
    this.canvasRotation += delta;
  }

  cancelCrop(): void {
    this.crop = null;
    this.croppedBlob = null;
  }

  confirmCrop(): void {
    const session = this.crop;
    if (!session) return;

    const name = session.file.name.replace(/\.[^.]+$/, '') + '.jpg';
    const cropped = this.croppedBlob
      ? new File([this.croppedBlob], name, { type: 'image/jpeg' })
      : session.file;

    if (session.index === null) {
      this.addImage(cropped, session.file);
    } else {
      const item = this.images[session.index];
      URL.revokeObjectURL(item.url);
      this.images[session.index] = { file: cropped, original: item.original, url: URL.createObjectURL(cropped) };
    }
    this.cancelCrop();
  }

  // ---------------------------------------------------------------- chiusura

  convert(): void {
    if (!this.images.length) return;
    this.dialogRef.close(this.images.map((i) => i.file));
  }

  close(): void {
    this.dialogRef.close();
  }

  ngOnDestroy(): void {
    this.images.forEach((i) => URL.revokeObjectURL(i.url));
  }
}
