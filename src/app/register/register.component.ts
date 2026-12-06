import { Component, ElementRef, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, map, merge } from 'rxjs';
import { TranslatorService } from '../translator.service';
import { StepperOrientation } from '@angular/cdk/stepper';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Router } from '@angular/router';
import { CnouLegAPIService, RegistrationData } from '../cnou-leg-api.service';
import { MatSelect } from '@angular/material/select';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { MatStepper } from '@angular/material/stepper';

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class RegisterComponent {
  @ViewChild('usernameRef') usernameRef!: ElementRef<HTMLInputElement>;
  @ViewChild('birthRef') birthRef!: ElementRef<HTMLInputElement>;
  public genderValue = '';
  @ViewChild('emailRef') emailRef!: ElementRef<HTMLInputElement>;
  @ViewChild('passwordRef') passwordRef!: ElementRef<HTMLInputElement>;
  public roleValue = '';
  @ViewChild('schoolRef') schoolRef!: ElementRef<HTMLInputElement>;
  @ViewChild('subjectRef') subjectRef!: ElementRef<HTMLInputElement>;
  @ViewChild('bioRef') bioRef!: ElementRef<HTMLInputElement>;

  @ViewChild('emailSpinner') emailSpinner!: ElementRef<HTMLElement>;
  @ViewChild('stepper') stepper!: MatStepper;

  username = new FormControl('', [Validators.required]);
  usernameErrorMessage = '';

  hide = true;
  password = new FormControl('', [Validators.required]);
  passwordErrorMessage = '';

  email = new FormControl('', [
    Validators.required,
    Validators.email
  ]);
  emailErrorMessage = '';

  birth = new FormControl('', [Validators.required]);
  birthErrorMessage = '';

  gender = new FormControl('', [Validators.required]);
  genderErrorMessage = '';

  usernameFormGroup = this._formBuilder.group({
    username: this.username,
  });

  emailAndPasswordFormGroup = this._formBuilder.group({
    emailControl: this.email,
    passwordControl: this.password,
  });

  birthAndGenderFormGroup = this._formBuilder.group({
    birth: this.birth,
    gender: this.gender,
  });

  public stepperOrientation: Observable<StepperOrientation>;

  constructor(
    public translator: TranslatorService,
    private _formBuilder: FormBuilder,
    private breakpointObserver: BreakpointObserver,
    private router: Router,
    private cnoulegAPIService: CnouLegAPIService
  ) {
    merge(this.username.statusChanges, this.username.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateUsernameErrorMessage());

    merge(this.birth.statusChanges, this.birth.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateBirthErrorMessage());

    merge(this.gender.statusChanges, this.gender.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateGenderErrorMessage());

    merge(this.email.statusChanges, this.email.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateEmailErrorMessage());

    merge(this.password.statusChanges, this.password.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updatePasswordErrorMessage());

    // Lo stepper mostra gli errori di un passaggio già visitato anche senza che i
    // campi cambino (es. avanti, indietro e di nuovo avanti): i testi devono esserci da subito
    this.updateUsernameErrorMessage();
    this.updateBirthErrorMessage();
    this.updateGenderErrorMessage();
    this.updateEmailErrorMessage();
    this.updatePasswordErrorMessage();

    this.stepperOrientation = breakpointObserver
      .observe('(min-width: 800px)')
      .pipe(map(({ matches }) => (matches ? 'horizontal' : 'vertical')));
  }

  updateUsernameErrorMessage() {
    if (this.username.hasError('required')) {
      this.usernameErrorMessage =
        this.translator.t('usernameRequired');
    } else {
      this.usernameErrorMessage = '';
    }
  }

  updateBirthErrorMessage() {
    if (this.birth.hasError('required')) {
      this.birthErrorMessage =
        this.translator.t('birthRequired');
    } else {
      this.birthErrorMessage = '';
    }
  }

  updateGenderErrorMessage() {
    if (this.gender.hasError('required')) {
      this.genderErrorMessage =
        this.translator.t('genderRequired');
    } else {
      this.genderErrorMessage = '';
    }
  }

  updateEmailErrorMessage() {
    if (this.email.hasError('required')) {
      this.emailErrorMessage =
        this.translator.t('emailRequired');
    } else if (this.email.hasError('email')) {
      this.emailErrorMessage =
        this.translator.t('invaildEmail');
    } else if (this.email.hasError('exists')) {
      this.emailErrorMessage =
        this.translator.t('emailAlreadyExists');
    } else {
      this.emailErrorMessage = '';
    }
  }

  checkEmailAlreadyExists() {
    if (this.email.hasError('exists')) {
      this.emailErrorMessage =
        this.translator.t('emailAlreadyExists');
    }
  }

  updatePasswordErrorMessage() {
    if (this.password.hasError('required')) {
      this.passwordErrorMessage =
        this.translator.t('passwordRequired');
    } else {
      this.passwordErrorMessage = '';
    }
  }

  sendRegistrationData() {
    const data: RegistrationData = {
      username: this.usernameRef.nativeElement.value.trim(),
      birthdate: this.birthRef.nativeElement.value,
      gender: this.genderValue,
      email: this.emailRef.nativeElement.value.trim(),
      password: this.passwordRef.nativeElement.value,
      role: this.roleValue,
      school: this.schoolRef.nativeElement.value.trim(),
      bio: this.bioRef.nativeElement.value.trim(),
      subject: this.subjectRef.nativeElement.value.trim(),
    };
    this.cnoulegAPIService.sendRegistrationData(data).subscribe({
      next: () => {
        this.router.navigateByUrl('/registrationDone', { replaceUrl: true });
        this.login();
      },
      // 409: email registrata nel frattempo, si torna al passo dell'email.
      // Gli altri errori li segnala l'intercettore e i dati restano nel form
      error: (err) => {
        if (err?.status === 409) {
          this.email.setErrors({ exists: true });
          this.updateEmailErrorMessage();
          this.stepper.selectedIndex = EMAIL_STEP_INDEX;
        }
      },
    });
  }

  login() {
    if (this.passwordRef.nativeElement.value.trim().length <= 0 || this.emailRef.nativeElement.value.trim().length <= 0) return;
    this.cnoulegAPIService
      .getJWT(
        this.emailRef.nativeElement.value,
        this.passwordRef.nativeElement.value
      )
      .subscribe({
        next: (v) => {
          localStorage.setItem('access_token', v.token);
        },
        error: (err) => {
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

  setGender(gender: string) {
    this.genderValue = gender;
  }

  setRole(role: string) {
    this.roleValue = role;
  }

  checkEmail() {
    this.emailSpinner.nativeElement.style.display = "block";
    this.cnoulegAPIService.validateEmail(this.emailRef.nativeElement.value).subscribe({
      next: (response) => {
        if (!response.exists) {
          this.stepper.next();
          this.email.setErrors({ exists: null });
          this.email.updateValueAndValidity();
        } else {
          this.email.setErrors({ exists: true });
        }
        this.emailSpinner.nativeElement.style.display = "none";
        this.updateEmailErrorMessage();
      },
      // 400: email non valida (o oltre 255 caratteri). Gli altri errori li segnala l'intercettore
      error: (err) => {
        this.emailSpinner.nativeElement.style.display = "none";
        if (err?.status === 400) {
          this.email.setErrors({ email: true });
          this.updateEmailErrorMessage();
        }
      },
    });
  }
}

/** Posizione del passo "email e password" nello stepper della registrazione */
const EMAIL_STEP_INDEX = 2;
