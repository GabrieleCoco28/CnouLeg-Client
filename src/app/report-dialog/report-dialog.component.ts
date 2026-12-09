import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable } from 'rxjs';
import { CnouLegAPIService, REPORT_REASONS, ReportReason, ReportTarget } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { isAuthError } from '../api-error.interceptor';
import { AccessDialogComponent } from '../access-dialog/access-dialog.component';
import { serverErrorText } from '../server-messages';

export interface ReportDialogData {
  type: ReportTarget;
  id: string;
}

/** Massimo di caratteri dei dettagli, come sul server */
export const REPORT_DETAILS_MAX = 500;

/**
 * Segnalazione di una nota, di un commento o di un utente: motivo e dettagli
 * (obbligatori con "Altro"). Si chiude con true se la segnalazione è stata inviata.
 */
@Component({
  selector: 'app-report-dialog',
  templateUrl: './report-dialog.component.html',
  styleUrl: './report-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ReportDialogComponent {
  readonly data = inject<ReportDialogData>(MAT_DIALOG_DATA);
  readonly translator = inject(TranslatorService);
  private readonly api = inject(CnouLegAPIService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialogRef = inject<MatDialogRef<ReportDialogComponent, boolean>>(MatDialogRef);

  readonly reasons = REPORT_REASONS;
  readonly detailsMax = REPORT_DETAILS_MAX;

  reason: ReportReason | null = null;
  details = '';
  /** Messaggio d'errore mostrato nel dialog */
  error = '';
  /** "Altro" senza dettagli: mostrato dopo il primo tentativo di invio */
  detailsMissing = false;
  sending = false;

  get title(): string {
    const key = { note: 'reportNoteTitle', comment: 'reportCommentTitle', user: 'reportUserTitle' }[this.data.type];
    return this.translator.t(key);
  }

  /** Etichetta del motivo (reportSpam, reportOffensive, ...) */
  reasonLabel(reason: ReportReason): string {
    return this.translator.t('report' + reason[0].toUpperCase() + reason.slice(1));
  }

  reasonHint(reason: ReportReason): string {
    return this.translator.t('report' + reason[0].toUpperCase() + reason.slice(1) + 'Hint');
  }

  get canSend(): boolean {
    return !!this.reason && !this.sending;
  }

  send(): void {
    if (!this.reason || this.sending) return;
    const details = this.details.trim();
    this.detailsMissing = this.reason === 'other' && !details;
    if (this.detailsMissing) return;

    this.setSending(true);
    this.error = '';
    this.api.report(this.data.type, this.data.id, this.reason, details).subscribe({
      next: () => {
        this.setSending(false);
        this.dialogRef.close(true);
        this.snackBar.open(this.translator.t('reportSent'), undefined, { duration: 3000 });
      },
      error: (err: HttpErrorResponse) => {
        this.setSending(false);
        if (isAuthError(err)) {
          // Sessione non più valida: il messaggio è dell'intercettore
          this.dialogRef.close(false);
          this.dialog.open(AccessDialogComponent);
        } else if (err.status === 404) {
          this.error = this.translator.t('reportTargetGone');
        } else if (err.status === 429) {
          this.error = this.translator.t('reportTooMany');
        } else if ([400, 403, 409].includes(err.status)) {
          // Messaggio del server, tradotto se noto (es. "non puoi segnalare te stesso")
          this.error = serverErrorText(this.translator, err);
        }
        // Gli altri errori li segnala l'intercettore; il dialog resta aperto per riprovare
      },
    });
  }

  close(): void {
    if (!this.sending) this.dialogRef.close(false);
  }

  private setSending(sending: boolean): void {
    this.sending = sending;
    this.dialogRef.disableClose = sending;
  }

  /**
   * Apre il dialog; senza sessione apre invece quello di accesso.
   * Emette true se la segnalazione è stata inviata.
   */
  static open(dialog: MatDialog, type: ReportTarget, id: string): Observable<boolean | undefined> {
    if (!localStorage.getItem('access_token')) {
      return dialog.open(AccessDialogComponent).afterClosed();
    }
    return dialog
      .open<ReportDialogComponent, ReportDialogData, boolean>(ReportDialogComponent, {
        data: { type, id },
        autoFocus: 'dialog',
      })
      .afterClosed();
  }
}
