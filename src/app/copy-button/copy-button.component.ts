import {
  ChangeDetectionStrategy,
  Component,
  computed,
  OnDestroy,
  signal,
} from '@angular/core';
import { TranslatorService } from '../translator.service';

/**
 * Pulsante copia mostrato sopra i blocchi di codice del markdown.
 * La copia vera e propria è gestita da ngx-markdown (ClipboardJS sul nodo host):
 * qui si gestisce solo il feedback visivo "Copiato!".
 */
@Component({
  selector: 'app-copy-button',
  templateUrl: './copy-button.component.html',
  styleUrls: ['./copy-button.component.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class CopyButtonComponent implements OnDestroy {
  readonly copied = signal(false);
  readonly label = computed(() =>
    this.translator.t(this.copied() ? 'codeCopied' : 'copyCode')
  );
  private resetTimer?: ReturnType<typeof setTimeout>;

  constructor(private translator: TranslatorService) {}

  onCopy(): void {
    this.copied.set(true);
    clearTimeout(this.resetTimer);
    this.resetTimer = setTimeout(() => this.copied.set(false), 1800);
  }

  ngOnDestroy(): void {
    clearTimeout(this.resetTimer);
  }
}
