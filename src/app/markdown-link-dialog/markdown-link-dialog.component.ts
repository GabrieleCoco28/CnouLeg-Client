import { Component, Inject, ChangeDetectionStrategy } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MarkdownEditorComponent } from '../markdown-editor/markdown-editor.component';
import { TranslatorService } from '../translator.service';

export interface LinkDialogData {
  text: string;
  link: string;
  /** Adatta titolo ed etichette: link (predefinito) o immagine */
  mode?: 'link' | 'image';
  /** Immagine: si può anche caricare dal dispositivo (diventa un allegato della nota) */
  upload?: boolean;
  /** Restituiti chiudendo: immagini scelte dal dispositivo, al posto del link */
  files?: File[];
  /** Immagine: allegati della nota che il testo può richiamare (nome e miniatura) */
  attachments?: AttachmentChoice[];
  /** Restituito chiudendo: nome dell'allegato scelto, al posto del link */
  attachment?: string;
}

export interface AttachmentChoice {
  name: string;
  thumb: string;
}

@Component({
    selector: 'app-markdown-link-dialog',
    templateUrl: './markdown-link-dialog.component.html',
    styleUrl: './markdown-link-dialog.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class MarkdownLinkDialogComponent {
  constructor(
    public dialogRef: MatDialogRef<MarkdownEditorComponent>,
    @Inject(MAT_DIALOG_DATA) public data: LinkDialogData,
    public translator: TranslatorService
  ) {
    this.data.text ??= '';
    this.data.link ??= '';
  }

  get isImage(): boolean {
    return this.data.mode === 'image';
  }

  get canUpload(): boolean {
    return this.isImage && !!this.data.upload;
  }

  get attachmentChoices(): AttachmentChoice[] {
    return this.isImage ? (this.data.attachments ?? []) : [];
  }

  /** Allegato già sulla nota: il dialog si chiude e l'editor lo richiama nel testo */
  chooseAttachment(name: string): void {
    this.dialogRef.close({ ...this.data, link: '', attachment: name });
  }

  /** Immagini scelte dal dispositivo: il dialog si chiude e l'editor le carica */
  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.dialogRef.close({ ...this.data, link: '', files });
  }

  /** Invio (anche con Enter da tastiera): chiude solo se c'è un URL */
  submit(): void {
    if (!this.data.link.trim()) return;
    this.dialogRef.close(this.data);
  }

  onNoClick(): void {
    this.dialogRef.close();
  }
}
