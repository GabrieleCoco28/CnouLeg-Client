import { Component, ChangeDetectionStrategy, ViewEncapsulation, inject } from '@angular/core';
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
export class AdminShellComponent {
  private readonly nav = inject(NavigationHistoryService);
  readonly session = inject(SessionService);
  readonly translator = inject(TranslatorService);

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
