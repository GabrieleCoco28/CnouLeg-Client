import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { DEFAULT_NOTE_SORT, NOTE_SORTS, NoteSort } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';

/**
 * "Ordina per" sopra un elenco di note (ricerca e pagina utente).
 * Emette solo la scelta: è la pagina a scriverla nell'URL e a ricaricare
 * le note, già ordinate dal server.
 */
@Component({
  selector: 'app-note-sort',
  templateUrl: './note-sort.component.html',
  styleUrl: './note-sort.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class NoteSortComponent {
  @Input() value: NoteSort = DEFAULT_NOTE_SORT;
  /** Solo un pulsante con icona e menu (barra di ricerca); altrimenti la pillola con l'ordine scritto */
  @Input() compact = false;
  @Output() valueChange = new EventEmitter<NoteSort>();

  readonly sorts = NOTE_SORTS;
  readonly defaultSort = DEFAULT_NOTE_SORT;

  constructor(public translator: TranslatorService) {}

  /** "Ordina per: Titolo (A-Z)": nel pulsante compatto l'ordine scelto si legge qui */
  get tooltip(): string {
    return `${this.translator.t('sortBy')}: ${this.translator.t('sort_' + this.value)}`;
  }

  select(sort: NoteSort): void {
    if (sort === this.value) return;
    this.value = sort;
    this.valueChange.emit(sort);
  }
}
