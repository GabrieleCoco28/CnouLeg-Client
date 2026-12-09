import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { TranslatorService } from '../../translator.service';
import { MAX_BAN_DAYS } from '../../cnou-leg-api.service';
import { AdminPanelService } from '../admin-panel.service';

/** Valori scritti nel dialog, passati all'azione */
export interface ModerationInput {
  reason: string;
  password: string;
  /** Solo per il blocco */
  days: number;
  permanent: boolean;
}

export interface ModerationDialogData {
  title: string;
  /** Spiegazione dell'azione, sotto il titolo */
  message?: string;
  /** Testo del pulsante di conferma */
  confirm: string;
  /** Pulsante rosso, per le azioni che non si possono annullare */
  destructive?: boolean;
  /** Motivo obbligatorio o facoltativo */
  reason: 'required' | 'optional';
  /** Password sempre richiesta (eliminazione di un account, ruoli) */
  password?: boolean;
  /** Durata del blocco: giorni o definitivo (che richiede la password) */
  ban?: boolean;
  /** Azione da eseguire: il dialog resta aperto finché non risponde */
  run: (input: ModerationInput) => Observable<unknown>;
}

/** Esito: fatto, o contenuto non più esistente (la pagina lo toglie). undefined se annullato */
export type ModerationResult = { done: true; response: unknown } | { gone: true; message: string };

const MAX_REASON = 500;

/**
 * Conferma di un'azione di moderazione con motivo, password e durata del blocco.
 * La richiesta parte dal dialog: gli errori del server (400, 403, 409) restano
 * qui, sotto i campi, per correggere e riprovare.
 */
@Component({
  selector: 'app-moderation-dialog',
  templateUrl: './moderation-dialog.component.html',
  styleUrl: './moderation-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ModerationDialogComponent {
  readonly data = inject<ModerationDialogData>(MAT_DIALOG_DATA);
  readonly translator = inject(TranslatorService);
  private readonly panel = inject(AdminPanelService);
  private readonly dialogRef = inject<MatDialogRef<ModerationDialogComponent, ModerationResult>>(MatDialogRef);

  readonly maxReason = MAX_REASON;
  readonly maxBanDays = MAX_BAN_DAYS;
  /** Durate proposte; le altre si scrivono nel campo (1-3650) */
  readonly banPresets = [1, 7, 30];

  reason = '';
  password = '';
  hidePassword = true;
  days = 7;
  permanent = false;

  error = '';
  /** Campi mancanti, mostrati dopo il primo tentativo */
  submitted = false;
  wrongPassword = false;
  running = false;

  get needsPassword(): boolean {
    return !!this.data.password || (!!this.data.ban && this.permanent);
  }

  get reasonMissing(): boolean {
    return this.data.reason === 'required' && !this.reason.trim();
  }

  get passwordMissing(): boolean {
    return this.needsPassword && !this.password;
  }

  get daysInvalid(): boolean {
    return !!this.data.ban && !this.permanent &&
      !(Number.isInteger(this.days) && this.days >= 1 && this.days <= MAX_BAN_DAYS);
  }

  /** Pulsanti −/+ al posto delle frecce native del campo numerico */
  canStepDays(delta: 1 | -1): boolean {
    const days = Math.round(Number(this.days)) || 0;
    return delta < 0 ? days > 1 : days < MAX_BAN_DAYS;
  }

  stepDays(delta: 1 | -1): void {
    const days = Math.round(Number(this.days)) || 0;
    this.days = Math.min(MAX_BAN_DAYS, Math.max(1, days + delta));
  }

  submit(): void {
    if (this.running) return;
    this.submitted = true;
    if (this.reasonMissing || this.passwordMissing || this.daysInvalid) return;

    this.setRunning(true);
    this.error = '';
    this.wrongPassword = false;
    this.data.run({
      reason: this.reason.trim(),
      password: this.needsPassword ? this.password : '',
      days: this.days,
      permanent: this.permanent,
    }).subscribe({
      next: (response) => {
        this.setRunning(false);
        this.dialogRef.close({ done: true, response });
      },
      error: (err) => {
        this.panel.actionError(err).subscribe((outcome) => {
          this.setRunning(false);
          if (outcome.kind === 'message') {
            this.error = outcome.message;
            this.wrongPassword = !!outcome.wrongPassword;
            // Password da riscrivere: basta il messaggio "Password errata", non anche "manca la password"
            if (this.wrongPassword) {
              this.password = '';
              this.submitted = false;
            }
          } else if (outcome.kind === 'gone') {
            this.dialogRef.close({ gone: true, message: outcome.message });
          } else if (outcome.kind === 'left') {
            this.dialogRef.close();
          }
          // 'other': messaggio dell'intercettore, il dialog resta aperto per riprovare
        });
      },
    });
  }

  close(): void {
    if (!this.running) this.dialogRef.close();
  }

  private setRunning(running: boolean): void {
    this.running = running;
    this.dialogRef.disableClose = running;
  }

  static open(dialog: MatDialog, data: ModerationDialogData): Observable<ModerationResult | undefined> {
    return dialog
      .open<ModerationDialogComponent, ModerationDialogData, ModerationResult>(ModerationDialogComponent, {
        data,
        autoFocus: 'first-tabbable',
      })
      .afterClosed();
  }
}
