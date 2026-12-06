import { Component, ElementRef, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';

import { ActivatedRoute, Router } from '@angular/router';
import { CnouLegAPIService, Note, User } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import {
  Dimensions,
  ImageCroppedEvent,
  ImageTransform,
} from 'ngx-image-cropper';
import { DomSanitizer } from '@angular/platform-browser';
import { FormControl, Validators } from '@angular/forms';
import { NgxSpinnerService } from 'ngx-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SnackBarCopiedToClipboardComponent } from '../snack-bar-copied-to-clipboard/snack-bar-copied-to-clipboard.component';
import { MatDialog } from '@angular/material/dialog';
import { AccessDialogComponent } from '../access-dialog/access-dialog.component';
import { isAuthError } from '../api-error.interceptor';

@Component({
    selector: 'app-user',
    templateUrl: './user.component.html',
    styleUrl: './user.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class UserComponent {
  private nav = inject(NavigationHistoryService);
  private dialog = inject(MatDialog);
  @ViewChild('usernameRef') usernameRef!: ElementRef<HTMLInputElement>;
  @ViewChild('birthRef') birthRef!: ElementRef<HTMLInputElement>;
  @ViewChild('schoolRef') schoolRef!: ElementRef<HTMLInputElement>;
  @ViewChild('subjectRef') subjectRef!: ElementRef<HTMLInputElement>;
  @ViewChild('bioRef') bioRef!: ElementRef<HTMLInputElement>;
  @ViewChild('themeIcon', { read: ElementRef })
  themeIcon!: ElementRef<HTMLElement>;
  public roleValue = '';
  public genderValue = '';

  public parameters: any;
  public userInfo?: User;
  public isCurrentUser = false;
  public isEditMode = false;
  // Contatori caratteri del form di modifica: letti dal template, aggiornati su (input)
  public charCounts = { username: 0, bio: 0, subject: 0, school: 0 };
  public currentAvatarUrl = '../../assets/default.svg';
  public lastSavedAvatarUrl = '../../assets/default.svg';
  public defaultAvatarUrl = '../../assets/default.svg';

  // Cropper params
  imageChangedEvent: any = '';
  croppedImage: any = '';
  croppedImageBlob: Blob = new Blob();
  canvasRotation = 0;
  rotation?: number;
  aspectRatio = 1 / 1;
  showCropper = false;
  transform: ImageTransform = {
    translateUnit: 'px',
  };
  imageURL?: string;
  loading = false;
  allowMoveImage = false;
  croppedSaved = false;

  public noteInfo: Note[] = [{} as Note];
  
  constructor(
    public route: ActivatedRoute,
    public cnoulegAPIService: CnouLegAPIService,
    private el: ElementRef,
    private router: Router,
    public translator: TranslatorService,
    private sanitizer: DomSanitizer,
    public spinner: NgxSpinnerService,
    private snackBar: MatSnackBar
  ) {
    setTimeout(() => {
      this.route.params.subscribe((params) => {
        this.parameters = params;
        this.cnoulegAPIService.getUsersById([params['id']]).subscribe({
          next: (response) => {
            // Gli id non validi il server li ignora: lista vuota = utente inesistente
            if (!response.users?.length) {
              router.navigateByUrl('/userNotFound', { replaceUrl: true });
              return;
            }
            this.userInfo = response.users[0];
            this.isCurrentUser =
              cnoulegAPIService.getUserIdFromJWT() === params['id'];
            if (this.userInfo.profile_pic_url.trim().length > 0)
              this.currentAvatarUrl =
                cnoulegAPIService.apiUrl +
                '/profile_pics/' +
                this.userInfo.profile_pic_url;

            this.roleValue = this.userInfo.role;
            this.genderValue = this.userInfo.gender ?? '';
            this.lastSavedAvatarUrl = this.currentAvatarUrl;

            cnoulegAPIService.getArticlesByUserId(this.userInfo?._id as string).subscribe((response) => {
              this.noteInfo = response.notes;
            });

          },
          // Con un errore di rete o un timeout resta qui: il messaggio lo mostra l'intercettore
          error: (err) => {
            if (err?.status !== 0) router.navigateByUrl('/userNotFound', { replaceUrl: true });
          },
        });
      });
    });
  }

  toggleTheme() {
    if (document.body.className.includes('light-theme')) {
      document.body.className = 'mat-typography dark-theme';
      this.themeIcon.nativeElement.innerText = 'dark_mode';
      localStorage.setItem('cnouleg-theme', 'dark-theme');
    } else {
      document.body.className = 'mat-typography light-theme';
      this.themeIcon.nativeElement.innerText = 'light_mode';
      localStorage.setItem('cnouleg-theme', 'light-theme');
    }
  }

  getTheme() {
    return document.body.className.includes('dark-theme')
      ? 'dark_mode'
      : 'light_mode';
  }

  toggleEdit() {
    if (this.isCurrentUser) {
      this.isEditMode = !this.isEditMode;
      if (this.isEditMode) {
        // Ripartono dai valori salvati: le scelte di una modifica annullata non restano
        this.roleValue = this.userInfo?.role ?? '';
        this.genderValue = this.userInfo?.gender ?? '';
        this.charCounts = {
          username: this.userInfo?.username?.trim().length ?? 0,
          bio: this.userInfo?.bio?.trim().length ?? 0,
          subject: this.userInfo?.subject?.trim().length ?? 0,
          school: this.userInfo?.school?.trim().length ?? 0,
        };
      }
    }
  }

  updateCharCount(field: keyof typeof this.charCounts, value: string) {
    this.charCounts[field] = value.trim().length;
  }

  setRole(role: string) {
    this.roleValue = role;
  }

  setGender(gender: string) {
    this.genderValue = gender;
  }

  fileChangeEvent(event: any): void {
    this.loading = true;
    this.spinner.show();
    this.imageChangedEvent = event;
  }

  imageCropped(event: ImageCroppedEvent) {
    this.croppedImage = this.sanitizer.bypassSecurityTrustUrl(
      event.objectUrl || event.base64 || ''
    );
    this.croppedImageBlob = event.blob as Blob;
  }

  imageLoaded() {
    this.showCropper = true;
    this.croppedSaved = false;
    this.spinner.hide();
  }

  cropperReady(sourceImageDimensions: Dimensions) {
    this.loading = false;
  }

  loadImageFailed() {
    this.spinner.hide();
  }

  rotateLeft() {
    this.loading = true;
    setTimeout(() => {
      this.canvasRotation--;
    });
  }

  rotateRight() {
    this.loading = true;
    setTimeout(() => {
      this.canvasRotation++;
    });
  }

  updateRotation() {
    this.transform = {
      ...this.transform,
      rotate: this.rotation,
    };
  }

  uploadImage() {
    this.croppedSaved = true;
    this.currentAvatarUrl = this.croppedImage;
    this.showCropper = !this.showCropper;
  }

  applyChanges() {
    // Senza nome o data di nascita il server non risponde: non si invia
    if (this.usernameRef.nativeElement.value.trim().length <= 0) return;
    if (!this.birthRef.nativeElement.value) return;
    // Copia per tornare indietro se il salvataggio non riesce
    const previousInfo = { ...this.userInfo! };
    const previousAvatarUrl = this.lastSavedAvatarUrl;
    this.userInfo!.username = this.usernameRef.nativeElement.value.trim();
    this.userInfo!.bio = this.bioRef.nativeElement.value.trim();
    this.userInfo!.birthdate = this.birthRef.nativeElement.value;
    this.userInfo!.subject = this.subjectRef.nativeElement.value.trim();
    this.userInfo!.school = this.schoolRef.nativeElement.value.trim();
    this.userInfo!.role =
      this.roleValue.trim().length <= 0 ? this.userInfo!.role : this.roleValue;
    this.userInfo!.gender = this.genderValue || this.userInfo!.gender;
    this.lastSavedAvatarUrl = this.currentAvatarUrl;
    this.cnoulegAPIService
      .updateUser(
        this.lastSavedAvatarUrl !== this.defaultAvatarUrl &&
          this.croppedImage
          ? this.croppedImageBlob
          : null,
        this.userInfo!.username,
        this.userInfo!.bio,
        this.userInfo!.birthdate,
        this.userInfo!.role,
        this.userInfo!.school,
        this.userInfo!.subject,
        this.userInfo!.gender,
        this.currentAvatarUrl === this.defaultAvatarUrl
      )
      .subscribe({
        // Modifiche non salvate: il profilo torna com'era (messaggio dall'intercettore)
        error: (err) => {
          this.userInfo = previousInfo;
          this.roleValue = previousInfo.role;
          this.genderValue = previousInfo.gender;
          this.currentAvatarUrl = previousAvatarUrl;
          this.lastSavedAvatarUrl = previousAvatarUrl;
          if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
        },
      });
    this.toggleEdit();
  }

  revertChanges() {
    this.currentAvatarUrl = this.lastSavedAvatarUrl;
    this.croppedSaved = false;
    this.toggleEdit();
  }

  deleteNote(id: string) {
    this.cnoulegAPIService.deleteNote(id).subscribe({
      next: () => {
        for(let i = 0; i < this.noteInfo.length; i++) {
          if(this.noteInfo[i]._id === id) {
            this.noteInfo.splice(i, 1);
            break;
          }
        }
      },
      // La nota resta in lista; il messaggio è dell'intercettore
      error: (err) => {
        if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
      },
    });
  }

  back() {
    this.nav.back('/');
  }

  copyUrlToClipboard() {
    navigator.clipboard.writeText(document.location.href);
    this.snackBar.openFromComponent(SnackBarCopiedToClipboardComponent, {
      duration: 2000,
    });
  }
}
