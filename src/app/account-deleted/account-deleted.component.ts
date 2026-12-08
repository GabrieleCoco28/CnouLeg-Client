import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';
import { TranslatorService } from '../translator.service';

@Component({
    selector: 'app-account-deleted',
    templateUrl: './account-deleted.component.html',
    styleUrl: './account-deleted.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class AccountDeletedComponent {
  private nav = inject(NavigationHistoryService);

  constructor(public translator: TranslatorService) {}

  /** Alla ricerca, senza lasciare questa pagina nella cronologia */
  goHome(): void {
    this.nav.leaveTo('/');
  }
}
