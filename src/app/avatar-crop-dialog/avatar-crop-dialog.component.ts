import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ImageCroppedEvent, ImageTransform } from 'ngx-image-cropper';
import { AVATAR_SOURCE_COMPRESSION } from '../image-compression/image-compression.core';
import { ImageCompressionService } from '../image-compression/image-compression.service';
import { TranslatorService } from '../translator.service';

/** Immagine ritagliata (JPEG 256×256) oppure 'invalid' se il file non si è potuto aprire */
export type AvatarCropResult = Blob | 'invalid';

/**
 * Ritaglio circolare dell'immagine del profilo a pagina intera (JPEG 256×256),
 * usato da AvatarPickerComponent nel profilo e nella registrazione.
 * È un dialog e non un elemento fisso nella pagina: dentro lo stepper della
 * registrazione le animazioni (transform) sposterebbero un position: fixed.
 */
@Component({
  selector: 'app-avatar-crop-dialog',
  templateUrl: './avatar-crop-dialog.component.html',
  styleUrls: ['./avatar-crop-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AvatarCropDialogComponent {
  canvasRotation = 0;
  transform: ImageTransform = {};
  ready = false;
  /**
   * File passato al cropper solo a dialog aperto: durante l'animazione di
   * apertura il cropper misurerebbe l'immagine a una dimensione sbagliata
   * e il cerchio di selezione resterebbe sfasato
   */
  imageFile?: File;
  private blob: Blob | null = null;

  constructor(
    @Inject(MAT_DIALOG_DATA) file: File,
    private dialogRef: MatDialogRef<AvatarCropDialogComponent, AvatarCropResult>,
    public translator: TranslatorService,
    private compression: ImageCompressionService,
    private cdr: ChangeDetectorRef,
  ) {
    // Foto ridotta in un worker mentre il dialog si apre; se non si può (es. HEIC
    // in Chrome) si passa l'originale e decide il cropper se sa aprirla
    const source = compression.prepare(file, undefined, AVATAR_SOURCE_COMPRESSION).then(
      (prepared) => prepared.file,
      () => file,
    );
    Promise.all([source, firstValueFrom(dialogRef.afterOpened())]).then(([image]) => {
      if (dialogRef.getState() !== MatDialogState.OPEN) return;
      this.imageFile = image;
      // Arriva da un worker, fuori dal giro di aggiornamento di Angular
      this.cdr.markForCheck();
    });
  }

  static open(dialog: MatDialog, file: File): MatDialogRef<AvatarCropDialogComponent, AvatarCropResult> {
    return dialog.open(AvatarCropDialogComponent, {
      data: file,
      width: '100vw',
      height: '100dvh',
      maxWidth: '100vw',
      maxHeight: '100dvh',
      panelClass: 'avatar-crop-panel',
      hasBackdrop: false,
      autoFocus: false,
    });
  }

  onCropped(event: ImageCroppedEvent): void {
    this.blob = event.blob ?? null;
  }

  onReady(): void {
    this.ready = true;
    this.cdr.markForCheck();
  }

  onLoadFailed(): void {
    this.dialogRef.close('invalid');
  }

  rotate(delta: -1 | 1): void {
    this.canvasRotation += delta;
  }

  confirm(): void {
    if (this.blob) this.dialogRef.close(this.blob);
  }

  cancel(): void {
    this.dialogRef.close();
  }
}
