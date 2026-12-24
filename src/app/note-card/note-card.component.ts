import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core';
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
export class NoteCardComponent implements OnDestroy {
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

  /** Descrizione aperta per intero */
  descriptionExpanded = false;
  /** La descrizione supera le righe mostrate da chiusa: serve il pulsante */
  descriptionOverflows = false;

  private descriptionEl?: HTMLElement;
  private resizeObserver?: ResizeObserver;

  constructor(public translator: TranslatorService, private zone: NgZone) {}

  /**
   * Da chiusa la descrizione mostra 3 righe (vedi lo scss). Se ne ha di più compare
   * "Mostra tutto": lo si ricontrolla quando cambia la sua dimensione, cioè al primo
   * disegno, con un testo diverso o con la finestra più stretta o più larga.
   */
  @ViewChild('description') set descriptionRef(ref: ElementRef<HTMLElement> | undefined) {
    this.resizeObserver?.disconnect();
    this.descriptionEl = ref?.nativeElement;
    if (!this.descriptionEl || typeof ResizeObserver === 'undefined') return;
    // ResizeObserver lavora fuori da Angular: measure() rientra solo se qualcosa cambia
    this.resizeObserver = new ResizeObserver(() => this.measureDescription());
    this.resizeObserver.observe(this.descriptionEl);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  /** Apre o chiude la descrizione senza aprire la nota (la card intera è un link) */
  toggleDescription(e: Event): void {
    e.stopPropagation();
    e.preventDefault();
    this.descriptionExpanded = !this.descriptionExpanded;
    if (this.descriptionExpanded) return;
    // Richiusa: se l'inizio della card è salito sopra lo schermo, ci si torna
    const card = this.descriptionEl?.closest('article');
    if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' });
  }

  private measureDescription(): void {
    const el = this.descriptionEl;
    if (!el || this.descriptionExpanded) return;
    const overflows = el.scrollHeight > el.clientHeight + 1;
    if (overflows !== this.descriptionOverflows) {
      this.zone.run(() => (this.descriptionOverflows = overflows));
    }
  }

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
