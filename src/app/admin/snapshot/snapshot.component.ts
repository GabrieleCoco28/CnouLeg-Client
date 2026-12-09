import { Component, ChangeDetectionStrategy, Input, inject } from '@angular/core';
import { ReportTarget } from '../../cnou-leg-api.service';
import { TranslatorService } from '../../translator.service';

/**
 * Copia di una nota, di un commento o di un profilo salvata con la segnalazione
 * (o con l'azione del registro). È testo scritto dagli utenti: solo
 * interpolazione, mai innerHTML né il renderer Markdown. Il Markdown della nota
 * si vede come sorgente.
 */
@Component({
  selector: 'app-snapshot',
  templateUrl: './snapshot.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SnapshotComponent {
  readonly translator = inject(TranslatorService);
  @Input({ required: true }) type!: ReportTarget;
  @Input() targetId: string | null = null;
  @Input() snapshot: Record<string, any> | null = null;
  /** Versione compatta (registro): solo la riga principale */
  @Input() compact = false;

  text(key: string): string {
    const value = this.snapshot?.[key];
    return typeof value === 'string' ? value : '';
  }

  get tags(): string[] {
    const tags = this.snapshot?.['tags'];
    return Array.isArray(tags) ? tags.filter((tag) => typeof tag === 'string') : [];
  }

  /** Materia e scuola della nota: codici tradotti; sconosciuti come testo */
  subjectLabel(code: string): string {
    return this.translator.subjects[code] ? this.translator.translateSubject(code) : code;
  }

  schoolLabel(code: string): string {
    return this.translator.schools?.[code] ? this.translator.translateClass(code) : code;
  }

  /** Nota del commento, per aprirlo nel suo contesto */
  get noteId(): string | null {
    const id = this.snapshot?.['note_id'];
    return typeof id === 'string' && id ? id : null;
  }
}
