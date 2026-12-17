import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { Note, avatarBackground } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';

export interface NoteCardChipFilter {
  type: 'subject' | 'school' | 'tag';
  value: string;
}

/**
 * Card di anteprima di una nota, usata nella home (risultati di ricerca)
 * e nella pagina utente. Le azioni extra (es. menu modifica/elimina)
 * si proiettano con l'attributo [cardActions].
 */
@Component({
  selector: 'app-note-card',
  templateUrl: './note-card.component.html',
  styleUrls: ['./note-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class NoteCardComponent {
  @Input({ required: true }) note!: Note;
  /** Nome dell'autore (se omesso si usa note.author_name) */
  @Input() authorName?: string;
  /** Immagine profilo già nota; altrimenti la imposta il genitore tramite la classe "_<author_id>" */
  @Input() avatarUrl?: string;
  /** Il nome dell'autore porta al suo profilo (inutile nella pagina dell'utente stesso) */
  @Input() linkAuthor = true;
  /** Materia e scuola diventano cliccabili (solo nella pagina di ricerca) */
  @Input() chipsClickable = false;

  /** Click su una chip: il genitore la usa come unico filtro di ricerca */
  @Output() chipFilter = new EventEmitter<NoteCardChipFilter>();

  /** Immagine dell'autore con la sagoma sotto, se non si carica */
  readonly avatarBackground = avatarBackground;

  constructor(public translator: TranslatorService) {}

  get hasRatings(): boolean {
    return (this.note.no_of_ratings ?? 0) > 0 || this.note.avg_rating > 0;
  }

  /** Media con un decimale, con la virgola in italiano: 4,6 */
  get ratingValue(): string {
    return this.translator.formatRating(this.note.avg_rating);
  }

  /** Numero di voti accanto alla stella: con l'ordine per voto spiega perché 4,6 sta sopra 5,0 */
  get ratingCount(): number {
    return this.note.no_of_ratings ?? 0;
  }

  get ratingLabel(): string {
    if (!this.hasRatings) return this.translator.t('noRatings');
    const value = this.translator.t('ratingOutOfFive').replace('{x}', this.ratingValue);
    const count = this.translator
      .t(this.ratingCount === 1 ? 'ratingsCountOne' : 'ratingsCount')
      .replace('{n}', String(this.ratingCount));
    return `${value} · ${count}`;
  }

  onChipClick(e: Event, type: NoteCardChipFilter['type'], value: string): void {
    if (!this.chipsClickable) return;
    // La chip non deve aprire la nota
    e.stopPropagation();
    e.preventDefault();
    this.chipFilter.emit({ type, value });
  }

  /** Tag aggiunti dall'autore (senza vuoti e duplicati) */
  get noteTags(): string[] {
    return Array.from(new Set((this.note.tags ?? []).map((t) => t?.trim()).filter(Boolean)));
  }

  /** Invio sulla card (non sui pulsanti/link interni) apre la nota */
  openFromKeyboard(e: Event): void {
    if (e.target === e.currentTarget) (e.currentTarget as HTMLElement).click();
  }
}
