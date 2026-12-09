import { Component, ElementRef, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';

import { TranslatorService } from '../translator.service';
import { CnouLegAPIService } from '../cnou-leg-api.service';
import { Router } from '@angular/router';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { SessionService } from '../session.service';
import { Ban } from '../cnou-leg-api.service';

@Component({
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrl: './login.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class LoginComponent {
  private nav = inject(NavigationHistoryService);
  private session = inject(SessionService);
  /** Account bloccato: messaggio con la scadenza (o "definitivo") e il motivo */
  suspension: { message: string; reason: string } | null = null;

  @ViewChild('emailRef') emailRef!: ElementRef<HTMLInputElement>;
  @ViewChild('passwordRef') passwordRef!: ElementRef<HTMLInputElement>;

  hide = true;
  password = new FormControl('', [Validators.required]);
  passwordErrorMessage = '';

  email = new FormControl('', [Validators.required, Validators.email]);
  emailErrorMessage = '';

  emailAndPasswordFormGroup = this._formBuilder.group({
    emailControl: this.email,
    passwordControl: this.password,
  });

  constructor(
    public translator: TranslatorService,
    private cnoulegAPIService: CnouLegAPIService,
    private router: Router,
    private _formBuilder: FormBuilder
  ) {
    merge(this.email.statusChanges, this.email.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateEmailErrorMessage());

    merge(this.password.statusChanges, this.password.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updatePasswordErrorMessage());
  }

  login(e: Event) {
    if(this.passwordRef.nativeElement.value.trim().length <= 0 || this.emailRef.nativeElement.value.trim().length <= 0) return;
    this.cnoulegAPIService
      .getJWT(
        this.emailRef.nativeElement.value,
        this.passwordRef.nativeElement.value
      )
      .subscribe({
        next: (v) => {
          localStorage.setItem('access_token', v.token);
          this.suspension = null;
          // Ruolo nello staff (voce "Pannello") prima di lasciare il login
          this.session.refresh().subscribe();
          this.nav.leaveAuthFlow('/');
        },
        error: (err) => {
          this.suspension = err.status === 403 ? this.suspensionMessage(err.error) : null;
          if (
            err.status === 404 &&
            this.emailRef.nativeElement.value.trim().length > 0
          )
            this.email.setErrors({ doesntExist: true });
          else {
            this.email.setErrors({ doesntExist: null });
            this.email.updateValueAndValidity();
          }

          if (
            err.status === 401 &&
            this.passwordRef.nativeElement.value.trim().length > 0
          )
            this.password.setErrors({ doesntExist: true });
          else {
            this.password.setErrors({ doesntExist: null });
            this.password.updateValueAndValidity();
          }

          this.updateEmailErrorMessage();
          this.updatePasswordErrorMessage();
        },
      });
  }

  /** Messaggio di un account bloccato: fino a quando (data e ora locali) o per sempre */
  private suspensionMessage(ban: Partial<Ban> | null): { message: string; reason: string } {
    const until = ban?.until ? new Date(ban.until) : null;
    const message = ban?.permanent || !until || isNaN(until.getTime())
      ? this.translator.t('accountSuspendedPermanently')
      : this.translator.t('accountSuspendedUntil').replace('{until}',
          until.toLocaleString(this.translator.getLanguage(), { dateStyle: 'long', timeStyle: 'short' }));
    return { message, reason: typeof ban?.reason === 'string' ? ban.reason : '' };
  }

  updateEmailErrorMessage() {
    if (this.email.hasError('required')) {
      this.emailErrorMessage =
        this.translator.t('emailRequired');
    } else if (this.email.hasError('email')) {
      this.emailErrorMessage =
        this.translator.t('invaildEmail');
    } else if (this.email.hasError('doesntExist')) {
      this.emailErrorMessage = this.translator.t('emailDoesntExist');
    } else {
      this.emailErrorMessage = '';
    }
  }

  updatePasswordErrorMessage() {
    if (this.password.hasError('required')) {
      this.passwordErrorMessage =
        this.translator.t('passwordRequired');
    } else if (this.password.hasError('doesntExist')) {
      this.passwordErrorMessage = this.translator.t('wrongPassword');
    } else {
      this.passwordErrorMessage = '';
    }
  }
}
