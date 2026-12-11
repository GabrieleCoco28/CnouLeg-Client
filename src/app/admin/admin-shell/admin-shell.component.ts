import { Component, ChangeDetectionStrategy, ViewEncapsulation, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CnouLegAPIService } from '../../cnou-leg-api.service';
import { AdminPanelService } from '../admin-panel.service';
import { NavigationHistoryService } from '../../navigation-history.service';
import { SessionService } from '../../session.service';
import { TranslatorService } from '../../translator.service';

/**
 * Cornice del pannello: barra in alto, schede (Segnalazioni, Utenti e, per
 * l'amministratore, Registro) e la pagina scelta. I suoi stili (admin.scss)
 * valgono per tutte le pagine del pannello, sotto .admin-panel.
 */
@Component({
  selector: 'app-admin-shell',
  templateUrl: './admin-shell.component.html',
  styleUrl: './admin.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AdminShellComponent implements OnInit {
  private readonly nav = inject(NavigationHistoryService);
  private readonly api = inject(CnouLegAPIService);
  private readonly panel = inject(AdminPanelService);
  readonly router = inject(Router);
  readonly session = inject(SessionService);
  readonly translator = inject(TranslatorService);

  /** Chi è nel pannello (il guard lo apre solo allo staff con una sessione valida) */
  readonly userId: string | undefined = this.api.getUserIdFromJWT();
  /** Immagine profilo nell'avatar in alto; quella predefinita finché non arriva */
  avatarUrl = `url(${this.panel.avatarUrl(null)})`;

  ngOnInit(): void {
    if (!this.userId) return;
    this.api.getUserByJwt().subscribe((res) => {
      this.avatarUrl = `url(${this.panel.avatarUrl(res.users[0]?.profile_pic_url)})`;
    });
  }

  back(): void {
    this.nav.back('/');
  }

  toggleTheme(): void {
    const theme = document.body.className.includes('light-theme') ? 'dark-theme' : 'light-theme';
    document.body.className = `mat-typography ${theme}`;
    localStorage.setItem('cnouleg-theme', theme);
  }

  getTheme(): string {
    return document.body.className.includes('dark-theme') ? 'dark_mode' : 'light_mode';
  }
}
