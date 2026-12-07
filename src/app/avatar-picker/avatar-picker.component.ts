import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { AvatarCropDialogComponent } from '../avatar-crop-dialog/avatar-crop-dialog.component';
import { TranslatorService } from '../translator.service';

/** Sagoma mostrata quando l'utente non ha un'immagine del profilo */
export const DEFAULT_AVATAR_URL = 'assets/default.svg';

/**
 * Immagine del profilo con il pulsante per cambiarla, uguale nella modifica
 * del profilo e nella registrazione: menu con "Scatta foto" (solo su
 * telefoni e tablet), "Carica immagine" ed "Elimina immagine", poi il
 * ritaglio circolare a pagina intera.
 */
@Component({
  selector: 'app-avatar-picker',
  templateUrl: './avatar-picker.component.html',
  styleUrls: ['./avatar-picker.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AvatarPickerComponent {
  /** Immagine mostrata (URL del server, blob: di un ritaglio o la sagoma predefinita) */
  @Input() src: string = DEFAULT_AVATAR_URL;
  /** Mostra il pulsante per cambiare l'immagine */
  @Input() editable = true;
  /** Mostra "Elimina immagine" nel menu */
  @Input() canDelete = false;

  /** Immagine ritagliata e confermata (JPEG 256×256) */
  @Output() cropped = new EventEmitter<Blob>();
  @Output() deleted = new EventEmitter<void>();
  /** Il file scelto non è un'immagine leggibile */
  @Output() invalid = new EventEmitter<void>();

  readonly defaultAvatarUrl = DEFAULT_AVATAR_URL;
  /** Fotocamera diretta solo dove ha senso (telefoni e tablet), come nella scansione */
  readonly showCamera =
    typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

  constructor(
    public translator: TranslatorService,
    private dialog: MatDialog,
  ) {}

  onFilePicked(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.invalid.emit();
      return;
    }
    AvatarCropDialogComponent.open(this.dialog, file)
      .afterClosed()
      .subscribe((result) => {
        if (result === 'invalid') this.invalid.emit();
        else if (result) this.cropped.emit(result);
      });
  }

  /** Immagine non raggiungibile (es. file rimosso dal server): si mostra la sagoma */
  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.src.endsWith(DEFAULT_AVATAR_URL)) img.src = DEFAULT_AVATAR_URL;
  }
}
