import { Component, ElementRef, ViewChild, ChangeDetectionStrategy, AfterViewInit } from '@angular/core';
import { TranslatorService } from '../translator.service';
import { CnouLegAPIService } from '../cnou-leg-api.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-search-header',
  templateUrl: './search-header.component.html',
  styleUrl: './search-header.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class SearchHeaderComponent implements AfterViewInit {
  @ViewChild('themeIcon') themeIcon!: ElementRef<HTMLElement>;
  @ViewChild('avatar') avatar!: ElementRef<HTMLElement>;
  @ViewChild('buttons') buttons!: ElementRef<HTMLElement>;

  public isAuthenticated = false;

  constructor(
    public translator: TranslatorService,
    public cnoulegAPIService: CnouLegAPIService,
    public router: Router
  ) { }

  ngAfterViewInit(): void {
    this.auth();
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
            if (v.users[0].profile_pic_url === '') {
              this.avatar.nativeElement.style.backgroundImage = `url(../../assets/default.svg)`;
            } else {
              this.avatar.nativeElement.style.backgroundImage = `url(${this.cnoulegAPIService.apiUrl}/profile_pics/${v.users[0].profile_pic_url})`;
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
    this.cnoulegAPIService.logout(this.router);
  }
}