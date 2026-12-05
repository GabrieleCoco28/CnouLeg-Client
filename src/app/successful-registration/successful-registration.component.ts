import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';
import { TranslatorService } from '../translator.service';

@Component({
    selector: 'app-successful-registration',
    templateUrl: './successful-registration.component.html',
    styleUrl: './successful-registration.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SuccessfulRegistrationComponent {
  private nav = inject(NavigationHistoryService);

  constructor(public translator: TranslatorService) {}

  goBack(): void {
    this.nav.leaveAuthFlow('/');
  }
}
