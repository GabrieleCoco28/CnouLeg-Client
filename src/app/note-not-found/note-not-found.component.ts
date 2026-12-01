import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TranslatorService } from '../translator.service';

@Component({
    selector: 'app-note-not-found',
    templateUrl: './note-not-found.component.html',
    styleUrl: './note-not-found.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class NoteNotFoundComponent {
  constructor(public translator: TranslatorService) {}
}
