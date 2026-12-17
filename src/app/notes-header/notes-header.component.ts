import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationHistoryService } from '../navigation-history.service';

import { CnouLegAPIService, Note, avatarBackground } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SnackBarCopiedToClipboardComponent } from '../snack-bar-copied-to-clipboard/snack-bar-copied-to-clipboard.component';
import { MatDialog } from '@angular/material/dialog';
import { SessionService } from '../session.service';
import { ReportDialogComponent } from '../report-dialog/report-dialog.component';

@Component({
    selector: 'app-notes-header',
    templateUrl: './notes-header.component.html',
    styleUrl: './notes-header.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class NotesHeaderComponent {
  private nav = inject(NavigationHistoryService);
  private dialog = inject(MatDialog);
  readonly session = inject(SessionService);
  @Input() data!: Note;
  /** "Esporta in PDF": lo gestisce la pagina della nota, che ha il markdown disegnato */
  @Output() exportPdf = new EventEmitter<void>();
  public isCurrentUser = false;
  /** Segnala: con una sessione, le note degli altri */
  public canReport = false;

  @ViewChild('themeIcon', { read: ElementRef })
  themeIcon!: ElementRef<HTMLElement>;
  @ViewChild('avatar', { read: ElementRef }) avatar!: ElementRef<HTMLElement>;
  @ViewChild('buttons', { read: ElementRef }) buttons!: ElementRef<HTMLElement>;

  constructor(
    public cnoulegAPIService: CnouLegAPIService,
    public translator: TranslatorService,
    public router: Router,
    private snackBar: MatSnackBar
  ) {
    // Foto cambiata dal profilo (anche a salvataggio finito dopo il cambio di pagina)
    this.cnoulegAPIService.avatarChanged$.pipe(takeUntilDestroyed()).subscribe((url) => {
      if (this.avatar) this.avatar.nativeElement.style.backgroundImage = avatarBackground(url);
    });
  }
  
  ngOnChanges() {
    if(this.data) {
      const userId = this.cnoulegAPIService.getUserIdFromJWT();
      this.isCurrentUser = this.data.author_id === userId;
      this.canReport = !!userId && !!this.data._id && !this.isCurrentUser;
    }
  }

  report() {
    ReportDialogComponent.open(this.dialog, 'note', this.data._id);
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
  ngAfterViewInit() {
    this.auth();
  }

  auth() {
    if (localStorage.getItem('access_token')) {
      this.cnoulegAPIService.auth().subscribe({
        next: (v) => {
          this.avatar.nativeElement.style.display = 'block';
          this.buttons.nativeElement.style.display = 'none';
          this.cnoulegAPIService.getUserByJwt().subscribe((v) => {
            if (!v.users[0]?.profile_pic_url)
              this.avatar.nativeElement.style.backgroundImage = avatarBackground(null);
            else
              this.avatar.nativeElement.style.backgroundImage = avatarBackground(this.cnoulegAPIService.profilePicUrl(v.users[0].profile_pic_url));
          });
        },
        error: (v) => {
          this.avatar.nativeElement.style.display = 'none';
          this.buttons.nativeElement.style.display = 'block';
        },
      });
    }
  }

  copyUrlToClipboard() {
    navigator.clipboard.writeText(document.location.href);
    this.snackBar.openFromComponent(SnackBarCopiedToClipboardComponent, {
      duration: 2000,
    });
  }

  downloadMarkdown() {
    if (!this.data?.markdown) return;

    // Spazi -> "_", rimossi i caratteri non validi nei nomi file
    const fileName =
      (this.data.title ?? '')
        .trim()
        .replace(/\s+/g, '_')
        .replace(/[\\/:*?"<>|]/g, '') || 'note';

    const blob = new Blob([this.data.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName}.md`;
    link.click();
    // Revoca differita: alcuni browser avviano il download in modo asincrono
    setTimeout(() => URL.revokeObjectURL(url));
  }

  back() {
    this.nav.back('/');
  }
}
