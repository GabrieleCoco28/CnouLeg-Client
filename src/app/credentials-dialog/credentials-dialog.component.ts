import { Component, ChangeDetectionStrategy, ElementRef, ViewChild, inject } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { CnouLegAPIService } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { isAuthError, isPermissionDenied } from '../api-error.interceptor';

export type CredentialsChange = 'email' | 'password';

/**
 * Cambio dell'email o della password dell'account, con la password attuale.
 * Si chiude con il tipo di cambio riuscito, o undefined se annullato.
 * Cambiando la password il server invalida le altre sessioni e restituisce un
 * token nuovo: lo si salva subito, così su questo dispositivo si resta connessi.
 */
@Component({
  selector: 'app-credentials-dialog',
  templateUrl: './credentials-dialog.component.html',
  styleUrl: './credentials-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class CredentialsDialogComponent {
  readonly mode = inject<CredentialsChange>(MAT_DIALOG_DATA);
  readonly translator = inject(TranslatorService);
  private readonly api = inject(CnouLegAPIService);
  private readonly dialogRef = inject<MatDialogRef<CredentialsDialogComponent, CredentialsChange>>(MatDialogRef);

  @ViewChild('currentPasswordRef') currentPasswordRef?: ElementRef<HTMLInputElement>;
  @ViewChild('emailRef') emailRef?: ElementRef<HTMLInputElement>;

  readonly email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
  readonly currentPassword = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly newPassword = new FormControl('', { nonNullable: true, validators: [Validators.required] });

  readonly form = new FormGroup(
    this.mode === 'email'
      ? { email: this.email, currentPassword: this.currentPassword }
      : { currentPassword: this.currentPassword, newPassword: this.newPassword }
  );

  hideCurrent = true;
  hideNew = true;
  saving = false;

  get emailError(): string {
    if (this.email.hasError('required')) return this.translator.t('emailRequired');
    if (this.email.hasError('email')) return this.translator.t('invaildEmail');
    if (this.email.hasError('exists')) return this.translator.t('emailAlreadyExists');
    return '';
  }

  get currentPasswordError(): string {
    if (this.currentPassword.hasError('required')) return this.translator.t('currentPasswordRequired');
    if (this.currentPassword.hasError('wrong')) return this.translator.t('wrongPassword');
    return '';
  }

  get newPasswordError(): string {
    if (this.newPassword.hasError('required')) return this.translator.t('newPasswordRequired');
    if (this.newPassword.hasError('same')) return this.translator.t('samePassword');
    return '';
  }

  submit(): void {
    if (this.saving) return;
    if (this.mode === 'password' && this.newPassword.value && this.newPassword.value === this.currentPassword.value) {
      this.newPassword.setErrors({ same: true });
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.setSaving(true);
    const request: Observable<{ token?: string; email?: string }> =
      this.mode === 'email'
        ? this.api.changeEmail(this.email.value.trim(), this.currentPassword.value)
        : this.api.changePassword(this.currentPassword.value, this.newPassword.value);

    request.subscribe({
      next: (response) => {
        // Il vecchio token non vale più: senza quello nuovo si finirebbe disconnessi
        if (response?.token) localStorage.setItem('access_token', response.token);
        this.setSaving(false);
        this.dialogRef.close(this.mode);
      },
      error: (err) => {
        this.setSaving(false);
        if (isPermissionDenied(err)) {
          this.currentPassword.setErrors({ wrong: true });
          this.currentPasswordRef?.nativeElement.select();
        } else if (err?.status === 409) {
          this.email.setErrors({ exists: true });
          this.emailRef?.nativeElement.select();
        } else if (isAuthError(err)) {
          // Sessione non più valida: l'intercettore ha già tolto il token, se ne occupa chi ha aperto il dialog
          this.dialogRef.close();
        }
        // Gli altri errori li segnala l'intercettore; i campi restano compilati
      },
    });
  }

  close(): void {
    if (!this.saving) this.dialogRef.close();
  }

  private setSaving(saving: boolean): void {
    this.saving = saving;
    // Durante la richiesta il dialog non si chiude (Esc o clic fuori)
    this.dialogRef.disableClose = saving;
  }

  /** Apre il dialog; emette il tipo di cambio riuscito, undefined se annullato */
  static open(dialog: MatDialog, mode: CredentialsChange): Observable<CredentialsChange | undefined> {
    return dialog
      .open<CredentialsDialogComponent, CredentialsChange, CredentialsChange>(CredentialsDialogComponent, {
        data: mode,
        autoFocus: 'first-tabbable',
      })
      .afterClosed();
  }
}
