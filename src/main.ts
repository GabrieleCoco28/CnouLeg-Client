import { provideZoneChangeDetection } from "@angular/core";
import { platformBrowser } from '@angular/platform-browser';

import { AppModule } from './app/app.module';
import { patchMermaidC4Layout } from './app/mermaid-obsidian-config';

declare const Prism: any;

// Evidenziazione del codice per tutti i linguaggi supportati da Prism (~300):
// le grammatiche non incluse in angular.json vengono scaricate al bisogno da
// assets/prism-components (copiate da node_modules/prismjs/components).
if (typeof Prism !== 'undefined' && Prism.plugins?.autoloader) {
  Prism.plugins.autoloader.languages_path = new URL(
    'assets/prism-components/',
    document.baseURI
  ).href;
}

patchMermaidC4Layout();

platformBrowser()
  .bootstrapModule(AppModule, {
    applicationProviders: [provideZoneChangeDetection()],
  })
  .catch((err) => console.error(err));
