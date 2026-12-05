import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { NavigationHistoryService } from '../navigation-history.service';
import { TranslatorService } from '../translator.service';

@Component({
    selector: 'app-note-not-found',
    templateUrl: './note-not-found.component.html',
    styleUrl: './note-not-found.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class NoteNotFoundComponent {
  private nav = inject(NavigationHistoryService);

  constructor(public translator: TranslatorService) {}

  goBack(): void {
    this.nav.leaveTo('/');
  }
}
