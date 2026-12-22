import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';
import { TranslatorService } from '../translator.service';

@Component({
    selector: 'app-user-not-found',
    templateUrl: './user-not-found.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class UserNotFoundComponent {
  private nav = inject(NavigationHistoryService);

  constructor(public translator: TranslatorService) {}

  goBack(): void {
    this.nav.leaveTo('/');
  }
}
