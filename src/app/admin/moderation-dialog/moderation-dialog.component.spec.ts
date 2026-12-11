import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Observable, of, throwError } from 'rxjs';
import { MAX_BAN_DAYS } from '../../cnou-leg-api.service';
import { ActionErrorOutcome, AdminPanelService } from '../admin-panel.service';
import { ModerationDialogComponent, ModerationDialogData } from './moderation-dialog.component';

describe('ModerationDialogComponent', () => {
  let close: ReturnType<typeof vi.fn>;
  let actionError: ReturnType<typeof vi.fn>;

  /** Solo la logica del dialog: il template (Material) non serve qui */
  function create(data: Partial<ModerationDialogData>): ModerationDialogComponent {
    close = vi.fn();
    actionError = vi.fn();
    TestBed.configureTestingModule({
      declarations: [ModerationDialogComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: { title: 'Blocca', confirm: 'Blocca', reason: 'required', run: () => of({ status: 200 }), ...data },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: AdminPanelService, useValue: { actionError } },
      ],
    }).overrideTemplate(ModerationDialogComponent, '');
    return TestBed.createComponent(ModerationDialogComponent).componentInstance;
  }

  describe('durata del blocco', () => {
    it('i pulsanti −/+ restano tra 1 e il massimo', () => {
      const dialog = create({ ban: true });
      dialog.days = 1;
      expect(dialog.canStepDays(-1)).toBe(false);
      dialog.stepDays(-1);
      expect(dialog.days).toBe(1);

      dialog.days = MAX_BAN_DAYS;
      expect(dialog.canStepDays(1)).toBe(false);
      dialog.stepDays(1);
      expect(dialog.days).toBe(MAX_BAN_DAYS);

      dialog.days = 7;
      dialog.stepDays(1);
      expect(dialog.days).toBe(8);
    });

    it('un campo vuoto riparte da 1', () => {
      const dialog = create({ ban: true });
      dialog.days = null as unknown as number;
      dialog.stepDays(1);
      expect(dialog.days).toBe(1);
    });

    it('accetta solo giorni interi tra 1 e il massimo', () => {
      const dialog = create({ ban: true });
      for (const days of [0, -3, 2.5, MAX_BAN_DAYS + 1]) {
        dialog.days = days;
        expect(dialog.daysInvalid, String(days)).toBe(true);
      }
      dialog.days = 30;
      expect(dialog.daysInvalid).toBe(false);
    });

    it('il blocco definitivo chiede la password e ignora i giorni', () => {
      const dialog = create({ ban: true });
      expect(dialog.needsPassword).toBe(false);
      dialog.permanent = true;
      dialog.days = 0;
      expect(dialog.needsPassword).toBe(true);
      expect(dialog.daysInvalid).toBe(false);
    });
  });

  describe('conferma', () => {
    it('senza motivo obbligatorio non parte la richiesta', () => {
      const run = vi.fn(() => of({}));
      const dialog = create({ run });
      dialog.reason = '   ';
      dialog.submit();
      expect(run).not.toHaveBeenCalled();
      expect(dialog.reasonMissing).toBe(true);
    });

    it('con i dati giusti esegue l\'azione e si chiude', () => {
      const run = vi.fn(() => of({ status: 200 }));
      const dialog = create({ ban: true, run });
      dialog.reason = '  spam ripetuto  ';
      dialog.days = 30;
      dialog.submit();
      expect(run).toHaveBeenCalledWith({ reason: 'spam ripetuto', password: '', days: 30, permanent: false });
      expect(close).toHaveBeenCalledWith({ done: true, response: { status: 200 } });
    });

    it('con la password sbagliata resta aperto e la svuota', () => {
      const dialog = create({ password: true, run: () => throwError(() => new HttpErrorResponse({ status: 403 })) });
      actionError.mockReturnValue(of<ActionErrorOutcome>({ kind: 'message', message: 'Password errata', wrongPassword: true }));
      dialog.reason = 'motivo';
      dialog.password = 'sbagliata';
      dialog.submit();
      expect(close).not.toHaveBeenCalled();
      expect(dialog.error).toBe('Password errata');
      expect(dialog.password).toBe('');
      expect(dialog.submitted).toBe(false);
      expect(dialog.running).toBe(false);
    });

    it('se il contenuto non esiste più si chiude e lo dice alla pagina', () => {
      const dialog = create({ run: () => throwError(() => new HttpErrorResponse({ status: 404 })) });
      actionError.mockReturnValue(of<ActionErrorOutcome>({ kind: 'gone', message: 'Non esiste più' }));
      dialog.reason = 'motivo';
      dialog.submit();
      expect(close).toHaveBeenCalledWith({ gone: true, message: 'Non esiste più' });
    });

    it('mentre la richiesta è in corso non si può chiudere né rimandare', () => {
      const run = vi.fn(() => new Observable<never>());
      const dialog = create({ run });
      dialog.reason = 'motivo';
      dialog.submit();
      dialog.submit();
      dialog.close();
      expect(run).toHaveBeenCalledTimes(1);
      expect(close).not.toHaveBeenCalled();
    });
  });
});
