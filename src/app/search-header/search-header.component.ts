import { Component, ElementRef, ViewChild, ChangeDetectionStrategy, AfterViewInit } from '@angular/core';
import { TranslatorService } from '../translator.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CnouLegAPIService, avatarBackground } from '../cnou-leg-api.service';
import { Router } from '@angular/router';
import { SessionService } from '../session.service';

@Component({
  selector: 'app-search-header',
  templateUrl: './search-header.component.html',
  styleUrl: './search-header.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class SearchHeaderComponent implements AfterViewInit {
  @ViewChild('avatar') avatar!: ElementRef<HTMLElement>;
  @ViewChild('buttons') buttons!: ElementRef<HTMLElement>;

  public isAuthenticated = false;

  constructor(
    public translator: TranslatorService,
    public cnoulegAPIService: CnouLegAPIService,
    public router: Router,
    public session: SessionService
  ) {
    // Foto cambiata dal profilo (anche a salvataggio finito dopo il cambio di pagina)
    this.cnoulegAPIService.avatarChanged$.pipe(takeUntilDestroyed()).subscribe((url) => {
      if (this.avatar) this.avatar.nativeElement.style.backgroundImage = avatarBackground(url);
    });
  }

  ngAfterViewInit(): void {
    this.auth();
  }

  // L'icona si aggiorna da sola tramite {{getTheme()}} nel template
  toggleTheme() {
    const theme = document.body.className.includes('light-theme') ? 'dark-theme' : 'light-theme';
    document.body.className = `mat-typography ${theme}`;
    localStorage.setItem('cnouleg-theme', theme);
  }

  getTheme() {
    return document.body.className.includes('dark-theme') ? 'dark_mode' : 'light_mode';
  }

  auth() {
    if (localStorage.getItem('access_token')) {
      this.cnoulegAPIService.auth().subscribe({
        next: () => {
          this.isAuthenticated = true;
          this.avatar.nativeElement.style.display = 'block';
          this.buttons.nativeElement.style.display = 'none';

          this.cnoulegAPIService.getUserByJwt().subscribe((v) => {
            if (!v.users[0]?.profile_pic_url) {
              this.avatar.nativeElement.style.backgroundImage = avatarBackground(null);
            } else {
              this.avatar.nativeElement.style.backgroundImage = avatarBackground(this.cnoulegAPIService.profilePicUrl(v.users[0].profile_pic_url));
            }
          });
        },
        error: () => {
          this.isAuthenticated = false;
          this.avatar.nativeElement.style.display = 'none';
          this.buttons.nativeElement.style.display = 'block';
        }
      });
    } else {
      this.isAuthenticated = false;
    }
  }

  logout(): void {
    this.isAuthenticated = false;
    this.avatar.nativeElement.style.display = 'none';
    this.buttons.nativeElement.style.display = 'block';
    this.session.logout(this.router);
  }
}