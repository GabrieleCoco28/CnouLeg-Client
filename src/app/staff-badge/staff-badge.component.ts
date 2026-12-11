import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { StaffRole } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';

/**
 * Etichetta "Moderatore" / "Amministratore" accanto al nome di un utente
 * (pagina utente, nota, card dei risultati). Per gli utenti normali, o se il
 * server non indica il ruolo, non mostra niente.
 * Con la classe "compact-on-mobile" sugli schermi stretti resta solo l'icona
 * (il ruolo rimane come title e per i lettori di schermo).
 */
@Component({
  selector: 'app-staff-badge',
  template: `
    @if (role === 'moderator' || role === 'admin') {
    <span [class]="'staff-badge is-' + role" [attr.title]="translator.t('staffRole_' + role)">
      <mat-icon class="material-symbols-rounded" aria-hidden="true">{{role === 'admin' ? 'admin_panel_settings' : 'shield_person'}}</mat-icon>
      <span class="staff-badge-label">{{translator.t('staffRole_' + role)}}</span>
    </span>
    }
  `,
  styleUrl: './staff-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class StaffBadgeComponent {
  @Input() role?: StaffRole | null;

  constructor(public translator: TranslatorService) {}
}
