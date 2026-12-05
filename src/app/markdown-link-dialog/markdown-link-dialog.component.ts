import { Component, Inject, ChangeDetectionStrategy } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MarkdownEditorComponent } from '../markdown-editor/markdown-editor.component';
import { TranslatorService } from '../translator.service';

export interface LinkDialogData {
  text: string;
  link: string;
  /** Adatta titolo ed etichette: link (predefinito) o immagine */
  mode?: 'link' | 'image';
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

  /** Invio (anche con Enter da tastiera): chiude solo se c'è un URL */
  submit(): void {
    if (!this.data.link.trim()) return;
    this.dialogRef.close(this.data);
  }

  onNoClick(): void {
    this.dialogRef.close();
  }
}
