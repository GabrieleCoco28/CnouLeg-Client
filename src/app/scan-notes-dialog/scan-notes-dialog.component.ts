import { ChangeDetectionStrategy, Component, Inject, OnDestroy, ViewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ImageCropperComponent, ImageTransform } from 'ngx-image-cropper';
import { TranslatorService } from '../translator.service';
import { ImageCompressionService, isHeif } from '../image-compression/image-compression.service';
import { SCAN_COMPRESSION } from '../image-compression/image-compression.core';

/** Limiti dell'endpoint /api/gemini */
export const SCAN_MAX_IMAGES = 4;
/** Per file inviato (in pratica solo le HEIC, inviate così come sono, ci si avvicinano) */
export const SCAN_MAX_IMAGE_BYTES = 20 * 1024 * 1024;
/** Per file scelto: le foto si riducono prima dell'invio, ma decodificarne di enormi bloccherebbe il telefono */
const SCAN_MAX_SOURCE_BYTES = 50 * 1024 * 1024;
/** Il server inoltra le foto a Gemini in base64 (+1/3), sotto i 19 MB in tutto */
const SCAN_MAX_INLINE_BYTES = 19 * 1024 * 1024;

export interface ScanNotesDialogData {
  maxImages?: number;
}

interface ScanImage {
  /** File inviato al server: ritagliato (se l'utente l'ha fatto) e compresso */
  file: File;
  /** File originale: un nuovo ritaglio riparte sempre da qui */
  original: File;
  /** Miniatura; assente durante la compressione e per le HEIC che il browser non apre */
  thumb?: string;
  /** HEIC che il browser non sa aprire: inviata così com'è, senza anteprima né ritaglio */
  opaque?: boolean;
  /** Si risolve a compressione finita: false se l'immagine è stata scartata */
  ready: Promise<boolean>;
  abort: AbortController;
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

  /** Ritaglio confermato, in codifica */
  cropping = false;
  /** In attesa delle compressioni prima di chiudere */
  converting = false;

  @ViewChild(ImageCropperComponent) private cropper?: ImageCropperComponent;

  constructor(
    @Inject(MAT_DIALOG_DATA) data: ScanNotesDialogData | null,
    private dialogRef: MatDialogRef<ScanNotesDialogComponent, File[]>,
    public translator: TranslatorService,
    private compression: ImageCompressionService,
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
    // Su Windows le HEIC possono arrivare senza tipo
    if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) {
      this.message = this.translator.t('scanNotAnImage');
      return false;
    }
    if (file.size > SCAN_MAX_SOURCE_BYTES) {
      this.tooLarge(file);
      return false;
    }
    return true;
  }

  private tooLarge(file: File): void {
    this.message = this.translator.t('scanImageTooLarge').replace('{name}', file.name);
  }

  private limitMessage(): string {
    return this.translator.t('scanLimitReached').replace('{n}', String(this.maxImages));
  }

  /**
   * Aggiunge un'immagine (o sostituisce quella in posizione index) e la
   * comprime fuori dalla pagina: intanto la casella mostra lo spinner.
   */
  private addImage(source: File, original: File, index?: number): void {
    const abort = new AbortController();
    const image: ScanImage = { file: source, original, abort, ready: Promise.resolve(true) };
    image.ready = this.compression.prepare(source, abort.signal, SCAN_COMPRESSION).then(
      ({ file, thumb }) => {
        if (abort.signal.aborted) return true;
        if (file.size > SCAN_MAX_IMAGE_BYTES) return this.discard(image, () => this.tooLarge(source));
        image.file = file;
        image.thumb = URL.createObjectURL(thumb);
        return true;
      },
      async () => {
        if (abort.signal.aborted) return true;
        if (!(await isHeif(source))) return this.discard(image, () => (this.message = this.translator.t('scanNotAnImage')));
        if (source.size > SCAN_MAX_IMAGE_BYTES) return this.discard(image, () => this.tooLarge(source));
        image.opaque = true;
        return true;
      },
    );

    if (index === undefined) {
      this.images.push(image);
    } else {
      this.release(this.images[index]);
      this.images[index] = image;
    }
  }

  /** Toglie un'immagine non utilizzabile spiegando il motivo */
  private discard(image: ScanImage, explain: () => void): false {
    if (this.images.includes(image)) {
      this.remove(this.images.indexOf(image));
      explain();
    }
    return false;
  }

  remove(index: number): void {
    const [removed] = this.images.splice(index, 1);
    if (removed) this.release(removed);
    this.message = '';
  }

  /** Ferma la compressione (se ancora in coda) e libera la miniatura */
  private release(image: ScanImage): void {
    image.abort.abort();
    if (image.thumb) URL.revokeObjectURL(image.thumb);
    image.thumb = undefined;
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
    this.cropperReady = false;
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
    this.cropping = false;
  }

  /**
   * Il ritaglio si codifica una sola volta, alla conferma, a piena risoluzione
   * e in JPEG 95: la riduzione e la compressione le fa poi il worker, senza
   * sommare due perdite di qualità sulla scrittura.
   */
  async confirmCrop(): Promise<void> {
    const session = this.crop;
    if (!session || this.cropping) return;
    this.cropping = true;
    const blob = (await this.cropper?.crop('blob')?.catch(() => null))?.blob;
    if (this.crop !== session) return; // annullato nel frattempo

    const name = session.file.name.replace(/\.[^.]+$/, '') + '.jpg';
    const cropped = blob ? new File([blob], name, { type: 'image/jpeg' }) : session.file;

    if (session.index === null) {
      this.addImage(cropped, session.file);
    } else {
      this.addImage(cropped, this.images[session.index].original, session.index);
    }
    this.cancelCrop();
  }

  // ---------------------------------------------------------------- chiusura

  /** Aspetta le compressioni ancora in corso e restituisce i file da inviare */
  async convert(): Promise<void> {
    if (!this.images.length || this.converting) return;
    this.converting = true;
    await Promise.all(this.images.map((image) => image.ready));
    this.converting = false;
    if (!this.images.length) return;

    // Con le foto compresse non succede; può succedere con più HEIC inviate così come sono
    const total = this.images.reduce((sum, image) => sum + Math.ceil(image.file.size / 3) * 4, 0);
    if (total > SCAN_MAX_INLINE_BYTES) {
      this.message = this.translator.t('scanTooLargeTotal');
      return;
    }
    this.dialogRef.close(this.images.map((image) => image.file));
  }

  close(): void {
    this.dialogRef.close();
  }

  ngOnDestroy(): void {
    this.images.forEach((image) => this.release(image));
  }
}
