import { Component, ElementRef, ViewChild, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';

import { ActivatedRoute, Router } from '@angular/router';
import { CnouLegAPIService, DEFAULT_AVATAR_URL, DEFAULT_NOTE_SORT, Note, NoteSort, User, parseNoteSort } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { FormControl, Validators } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SnackBarCopiedToClipboardComponent } from '../snack-bar-copied-to-clipboard/snack-bar-copied-to-clipboard.component';
import { MatDialog } from '@angular/material/dialog';
import { AccessDialogComponent } from '../access-dialog/access-dialog.component';
import { isAuthError } from '../api-error.interceptor';
import { ConfirmDialogComponent } from '../confirm-dialog/confirm-dialog.component';
import { ReportDialogComponent } from '../report-dialog/report-dialog.component';
import { SessionService } from '../session.service';
import { CredentialsChange, CredentialsDialogComponent } from '../credentials-dialog/credentials-dialog.component';
import { Subscription } from 'rxjs';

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
  private cdr = inject(ChangeDetectorRef);
  readonly session = inject(SessionService);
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
  public readonly defaultAvatarUrl = DEFAULT_AVATAR_URL;
  /** Data di nascita al massimo oggi: il calendario non permette date future */
  readonly today = new Date();
  public currentAvatarUrl = DEFAULT_AVATAR_URL;
  public lastSavedAvatarUrl = DEFAULT_AVATAR_URL;
  /** Immagine ritagliata non ancora salvata (si invia con "Salva") */
  private pendingAvatar: Blob | null = null;
  /** URL blob: dell'immagine ritagliata, da liberare quando non serve più */
  private pendingAvatarUrl: string | null = null;

  public noteInfo: Note[] = [{} as Note];
  /** Ordine delle note dell'utente (?sort=), deciso dal server */
  public sort: NoteSort = DEFAULT_NOTE_SORT;
  /** Richiesta delle note in corso: un nuovo ordine la sostituisce */
  private notesRequest?: Subscription;
  /** Eliminazione dell'account in corso: pulsante disattivato */
  public deletingAccount = false;
  
  constructor(
    public route: ActivatedRoute,
    public cnoulegAPIService: CnouLegAPIService,
    private el: ElementRef,
    private router: Router,
    public translator: TranslatorService,
    private snackBar: MatSnackBar
  ) {
    setTimeout(() => {
      // Prima dei parametri: al primo caricamento l'ordine è già quello dell'URL
      this.route.queryParamMap.subscribe((query) => {
        const sort = parseNoteSort(query.get('sort'));
        if (sort === this.sort) return;
        this.sort = sort;
        if (this.userInfo?._id) this.loadNotes(this.userInfo._id);
      });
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
            this.currentAvatarUrl = cnoulegAPIService.profilePicUrl(this.userInfo.profile_pic_url);

            this.roleValue = this.userInfo.role;
            this.genderValue = this.userInfo.gender ?? '';
            this.lastSavedAvatarUrl = this.currentAvatarUrl;

            this.loadNotes(this.userInfo._id);

          },
          // Con un errore di rete o un timeout resta qui: il messaggio lo mostra l'intercettore
          error: (err) => {
            if (err?.status !== 0) router.navigateByUrl('/userNotFound', { replaceUrl: true });
          },
        });
      });
    });
  }

  private loadNotes(userId: string) {
    this.notesRequest?.unsubscribe();
    this.notesRequest = this.cnoulegAPIService.getArticlesByUserId(userId, this.sort).subscribe((response) => {
      this.noteInfo = response.notes;
    });
  }

  /**
   * Nuovo ordine: solo nell'URL (il predefinito non si scrive); le note si ricaricano
   * da queryParamMap. Sostituisce la voce della cronologia: la freccia indietro del
   * profilo deve uscire dalla pagina, non ripercorrere gli ordini scelti
   */
  setSort(sort: NoteSort) {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { sort: sort === DEFAULT_NOTE_SORT ? null : sort },
      queryParamsHandling: 'merge',
      replaceUrl: true,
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

  /** Il campo "subject" del profilo: materia insegnata per i docenti, percorso di studi per gli altri */
  get subjectLabelKey(): string {
    return this.roleValue === 'teacher' ? 'profileTaughtSubject' : 'profileStudyPath';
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

  onAvatarCropped(blob: Blob) {
    this.setPendingAvatar(blob);
    this.currentAvatarUrl = this.pendingAvatarUrl!;
  }

  removeAvatar() {
    this.setPendingAvatar(null);
    this.currentAvatarUrl = this.defaultAvatarUrl;
  }

  private setPendingAvatar(blob: Blob | null) {
    // L'URL già salvato resta in uso (anteprime delle note): si libera solo il precedente non salvato
    if (this.pendingAvatarUrl && this.pendingAvatarUrl !== this.lastSavedAvatarUrl) {
      URL.revokeObjectURL(this.pendingAvatarUrl);
    }
    this.pendingAvatar = blob;
    this.pendingAvatarUrl = blob ? URL.createObjectURL(blob) : null;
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
    // Anteprima (URL blob:) inviata con questo salvataggio
    const sentPreviewUrl = this.pendingAvatarUrl;
    this.cnoulegAPIService
      .updateUser(
        this.currentAvatarUrl !== this.defaultAvatarUrl ? this.pendingAvatar : null,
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
        // Salvato: al posto dell'anteprima l'immagine del server, col nome nuovo
        next: (res) => {
          const savedUrl = this.cnoulegAPIService.profilePicUrl(res.profile_pic_url);
          if (this.userInfo) this.userInfo.profile_pic_url = res.profile_pic_url ?? '';
          // Se intanto si è scelta un'altra immagine da salvare, l'anteprima resta quella
          if (this.currentAvatarUrl === this.lastSavedAvatarUrl) this.currentAvatarUrl = savedUrl;
          this.lastSavedAvatarUrl = savedUrl;
          // L'anteprima inviata non serve più: si libera la memoria del blob
          if (this.pendingAvatarUrl === sentPreviewUrl) this.setPendingAvatar(null);
          else if (sentPreviewUrl) URL.revokeObjectURL(sentPreviewUrl);
          this.cnoulegAPIService.avatarChanged$.next(savedUrl);
          // La risposta arriva fuori dal giro di aggiornamento di Angular: si chiede di ridisegnare
          this.cdr.markForCheck();
        },
        // Modifiche non salvate: il profilo torna com'era (messaggio dall'intercettore)
        error: (err) => {
          this.userInfo = previousInfo;
          this.roleValue = previousInfo.role;
          this.genderValue = previousInfo.gender;
          this.currentAvatarUrl = previousAvatarUrl;
          this.lastSavedAvatarUrl = previousAvatarUrl;
          this.cdr.markForCheck();
          if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
        },
      });
    // Inviata: alla prossima modifica si ricarica solo se ne viene scelta un'altra
    this.pendingAvatar = null;
    this.toggleEdit();
  }

  revertChanges() {
    this.setPendingAvatar(null);
    this.currentAvatarUrl = this.lastSavedAvatarUrl;
    this.toggleEdit();
  }

  /** Eliminare una nota non si può annullare: prima si chiede conferma */
  confirmDeleteNote(note: Note) {
    ConfirmDialogComponent.ask(this.dialog, {
      message: this.translator.t('deleteNoteConfirm').replace('{title}', note.title),
      confirm: this.translator.t('delete'),
      destructive: true,
    }).subscribe((confirmed) => {
      if (confirmed) this.deleteNote(note._id);
    });
  }

  private deleteNote(id: string) {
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

  /**
   * Accesso e sicurezza: cambio di email o password in un dialog, subito e a parte
   * rispetto al salvataggio del profilo. Con la password il dialog salva già il token nuovo
   */
  changeCredentials(mode: CredentialsChange) {
    if (!this.isCurrentUser) return;
    CredentialsDialogComponent.open(this.dialog, mode).subscribe((changed) => {
      if (changed) {
        this.snackBar.open(this.translator.t(changed === 'email' ? 'emailChanged' : 'passwordChanged'), undefined, { duration: 4000 });
      } else if (!localStorage.getItem('access_token')) {
        // Chiuso perché la sessione non vale più (l'intercettore ha tolto il token)
        this.dialog.open(AccessDialogComponent);
      }
    });
  }

  /**
   * Zona pericolosa: elimina l'account dopo una conferma in cui va scritto lo
   * username. Poi la sessione finisce e si torna alla pagina iniziale
   */
  confirmDeleteAccount() {
    if (!this.isCurrentUser || this.deletingAccount) return;
    const username = this.userInfo?.username?.trim();
    ConfirmDialogComponent.ask(this.dialog, {
      message: this.translator.t('deleteAccountConfirm'),
      confirm: this.translator.t('deleteAccount'),
      destructive: true,
      typeToConfirm: username
        ? { text: username, label: this.translator.t('typeUsernameToConfirm').replace('{username}', username) }
        : undefined,
    }).subscribe((confirmed) => {
      if (confirmed) this.deleteAccount();
    });
  }

  private deleteAccount() {
    this.deletingAccount = true;
    this.cnoulegAPIService.deleteAccount().subscribe({
      next: () => {
        localStorage.removeItem('access_token');
        // Un eventuale errore di un tentativo precedente non ha più senso
        this.snackBar.dismiss();
        this.router.navigateByUrl('/accountDeleted', { replaceUrl: true });
      },
      // L'account resta; il messaggio è dell'intercettore
      error: (err) => {
        this.deletingAccount = false;
        if (isAuthError(err)) this.dialog.open(AccessDialogComponent);
      },
    });
  }

  back() {
    this.nav.back('/');
  }

  /** Segnala: con una sessione, i profili degli altri */
  get canReport(): boolean {
    return !!this.cnoulegAPIService.getUserIdFromJWT() && !!this.userInfo?._id && !this.isCurrentUser;
  }

  report() {
    if (this.userInfo?._id) ReportDialogComponent.open(this.dialog, 'user', this.userInfo._id);
  }

  copyUrlToClipboard() {
    navigator.clipboard.writeText(document.location.href);
    this.snackBar.openFromComponent(SnackBarCopiedToClipboardComponent, {
      duration: 2000,
    });
  }
}
