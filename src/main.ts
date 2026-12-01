import { provideZoneChangeDetection } from "@angular/core";
import { platformBrowser } from '@angular/platform-browser';

import 'katex/dist/katex.min.js';
import 'katex/dist/contrib/auto-render.min.js';
import 'prismjs/prism.js';
import 'prismjs/components/prism-csharp.min.js';
import 'prismjs/components/prism-css.min.js';
import 'prismjs/components/prism-typescript.min.js';
import 'prismjs/components/prism-javascript.min.js';
import 'prismjs/components/prism-markup.min.js';
import 'prismjs/components/prism-json.min.js';
import 'prismjs/components/prism-c.min.js';
import 'prismjs/components/prism-cpp.min.js';
import 'prismjs/components/prism-java.min.js';
import 'prismjs/components/prism-bash.min.js';
import 'prismjs/components/prism-dart.min.js';
import 'prismjs/components/prism-go.min.js';
import 'prismjs/components/prism-kotlin.min.js';
import 'prismjs/components/prism-python.min.js';
import 'prismjs/components/prism-regex.min.js';
import 'prismjs/components/prism-sql.min.js';
import 'prismjs/components/prism-swift.min.js';
import 'prismjs/plugins/line-numbers/prism-line-numbers.js';
import 'prismjs/plugins/line-highlight/prism-line-highlight.js';
import 'mermaid/dist/mermaid.min.js';
import 'prismjs/plugins/command-line/prism-command-line.js';
import 'emoji-toolkit/lib/js/joypixels.min.js';
import 'clipboard/dist/clipboard.min.js';


import { AppModule } from './app/app.module';


platformBrowser()
  .bootstrapModule(AppModule, {
    applicationProviders: [provideZoneChangeDetection()],
  })
  .catch((err) => console.error(err));
