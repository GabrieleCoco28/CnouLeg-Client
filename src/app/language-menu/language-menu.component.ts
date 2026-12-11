import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LANGUAGES, Language, TranslatorService } from '../translator.service';

/**
 * Pulsante per cambiare lingua, accanto a quello del tema in ogni barra.
 * Standalone perché serve sia nell'app sia nel pannello admin (modulo a parte).
 */
@Component({
  selector: 'app-language-menu',
  templateUrl: './language-menu.component.html',
  styleUrl: './language-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
})
export class LanguageMenuComponent {
  readonly languages = LANGUAGES;

  constructor(public translator: TranslatorService) {}

  get current(): Language {
    return this.translator.getLanguage();
  }

  choose(language: Language): void {
    this.translator.setLanguage(language);
  }
}
