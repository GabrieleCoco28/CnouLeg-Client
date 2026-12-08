import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';
import { TranslatorService } from '../translator.service';

export interface ConfirmDialogData {
  message: string;
  /** Testo del pulsante di conferma */
  confirm: string;
  /** Pulsante di conferma rosso, per le azioni che non si possono annullare */
  destructive?: boolean;
  /**
   * Testo da scrivere per abilitare la conferma (es. lo username prima di eliminare
   * l'account), con l'etichetta del campo
   */
  typeToConfirm?: { text: string; label: string };
}

/** Conferma di un'azione: chiuso con true solo se si preme il pulsante di conferma */
@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ConfirmDialogComponent {
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  readonly translator = inject(TranslatorService);
  private readonly dialogRef = inject<MatDialogRef<ConfirmDialogComponent, boolean>>(MatDialogRef);

  /** Testo scritto nel campo di conferma, se richiesto */
  typed = '';

  get canConfirm(): boolean {
    const required = this.data.typeToConfirm?.text;
    return !required || this.typed.trim() === required.trim();
  }

  close(confirmed: boolean): void {
    if (confirmed && !this.canConfirm) return;
    this.dialogRef.close(confirmed);
  }

  /** Apre il dialog; emette true se l'utente conferma, false altrimenti */
  static ask(dialog: MatDialog, data: ConfirmDialogData): Observable<boolean> {
    return dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data,
        // Con il campo da compilare il cursore parte lì (cdkFocusInitial)
        autoFocus: data.typeToConfirm ? 'first-tabbable' : 'dialog',
      })
      .afterClosed()
      .pipe(map((confirmed) => confirmed === true));
  }
}
