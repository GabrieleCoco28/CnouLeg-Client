import { TREEVIEW_EXTENSION_ICONS, TREEVIEW_ICON_NAMES, TREEVIEW_ICON_PACK_NAME } from './icon-map';

/*
 * Icone dei treeView di Mermaid scritte nel diagramma: annotazioni
 * `icon(...)` (es. `App.tsx icon(logos:react)`) e configurazione nel
 * frontmatter (defaultIconPack, filenameIcons, extensionIcons).
 * Nell'app è registrato solo il pacchetto "cnouleg": un'icona di un altro
 * pacchetto (material-icon-theme, logos, devicon, vscode-icons, mdi…)
 * diventerebbe un "?". Qui viene ricondotta all'icona equivalente del nostro
 * pacchetto oppure, se non c'è, tolta: vale allora l'icona ricavata
 * dall'estensione del file.
 */

/** Pacchetto interno di Mermaid, sempre registrato */
const MERMAID_PACK = 'mermaid-treeview';
const MERMAID_ICONS = new Set(['folder', 'file']);

/** Nomi usati dagli altri pacchetti -> icona del nostro pacchetto */
const ALIASES: Record<string, string> = {
  html5: 'html', 'html-5': 'html', css3: 'css', 'css-3': 'css',
  js: 'javascript', ts: 'typescript', 'typescript-def': 'typescript', 'react-ts': 'react', 'react-js': 'react',
  reactjs: 'react', reactts: 'react', jsx: 'react', tsx: 'react',
  node: 'nodejs', 'node-js': 'nodejs', golang: 'go', 'go-mod': 'go', py: 'python', md: 'markdown', mdx: 'markdown',
  'c-sharp': 'csharp', cplusplus: 'cpp', 'c-plusplus': 'cpp', 'f-sharp': 'fsharp',
  vuejs: 'vue', 'vue-js': 'vue', angularjs: 'angular', dartlang: 'dart', flutter: 'dart',
  scss: 'sass', tex: 'latex', 'objective-c': 'objectivec', objc: 'objectivec',
  'visual-studio-code': 'vscode', vscodium: 'vscode', 'visual-studio': 'visualstudio',
  'adobe-photoshop': 'photoshop', 'adobe-illustrator': 'illustrator',
  acrobat: 'pdf', 'adobe-acrobat': 'pdf', 'adobe-acrobat-reader': 'pdf',
  word: 'document', 'microsoft-word': 'document', excel: 'spreadsheet', 'microsoft-excel': 'spreadsheet', table: 'spreadsheet',
  powerpoint: 'presentation', 'microsoft-powerpoint': 'presentation',
  postgres: 'postgresql', mongo: 'mongodb', sqlite: 'database', sql: 'database', k8s: 'kubernetes',
  bash: 'terminal', shell: 'terminal', console: 'terminal', 'gnu-bash': 'terminal',
  zip: 'archive', photo: 'image', picture: 'image', favicon: 'image', movie: 'video', film: 'video', music: 'audio',
  microsoft: 'windows', 'microsoft-windows': 'windows', macos: 'apple',
  'git-scm': 'git', github: 'git', gitlab: 'git', pnpm: 'npm',
  env: 'secret', dotenv: 'secret', key: 'secret', lock: 'secret', certificate: 'secret',
  readme: 'markdown', txt: 'text', tune: 'settings', config: 'settings', gear: 'settings',
};

const PREFIXES = /^(file-type-|folder-type-|file-|type-)/;
const SUFFIXES = /-(icon|original|plain|wordmark|light|dark|alt|official|colored|color|logo|line|outline|outlined|fill|filled|square|circle|rounded|misc|open)$/;

/** Icona del nostro pacchetto equivalente a un nome di un altro pacchetto, se esiste */
function equivalentIcon(name: string): string | undefined {
  let candidate = name.toLowerCase().replace(/_/g, '-').replace(PREFIXES, '');
  for (;;) {
    if (TREEVIEW_ICON_NAMES.has(candidate)) return candidate;
    const alias = ALIASES[candidate];
    if (alias && TREEVIEW_ICON_NAMES.has(alias)) return alias;
    // Nomi come "file-type-pdf" o "tsx": icona dell'estensione
    const byExtension = TREEVIEW_EXTENSION_ICONS[candidate];
    if (byExtension) return byExtension.split(':')[1];
    const shorter = candidate.replace(SUFFIXES, '');
    if (shorter === candidate) return undefined;
    candidate = shorter;
  }
}

/**
 * Riferimento completo (pacchetto:nome) per un'icona scritta nel diagramma,
 * `undefined` se non ha un equivalente disponibile.
 */
function resolveIconRef(icon: string): string | undefined {
  const [pack, name] = icon.includes(':') ? icon.split(':', 2) : [undefined, icon];
  if (!name) return undefined;
  if (pack === TREEVIEW_ICON_PACK_NAME && TREEVIEW_ICON_NAMES.has(name)) return icon;
  if (pack === MERMAID_PACK && MERMAID_ICONS.has(name)) return icon;
  if (!pack && MERMAID_ICONS.has(name)) return `${MERMAID_PACK}:${name}`;
  const lower = name.toLowerCase();
  // Cartelle dei temi di icone (folder-src, folder-open…)
  if (lower === 'folder' || lower.startsWith('folder-') || lower.startsWith('folder_')) return `${MERMAID_PACK}:folder`;
  const equivalent = equivalentIcon(name);
  return equivalent ? `${TREEVIEW_ICON_PACK_NAME}:${equivalent}` : undefined;
}

const ICON_ANNOTATION = /([ \t]+)icon\(([\w-]*(?::[\w-]+)?)\)/;

/**
 * Riscrive l'annotazione icon(...) di una riga di un treeView con il
 * riferimento completo all'icona equivalente, o la toglie se non esiste.
 * `icon()` (nessuna icona) resta com'è.
 */
export function normalizeTreeViewIconLine(line: string): string {
  // Solo prima della descrizione (## ...), che è testo libero
  const descStart = line.indexOf('##');
  const head = descStart >= 0 ? line.slice(0, descStart) : line;
  const tail = descStart >= 0 ? line.slice(descStart) : '';

  const fixed = head.replace(ICON_ANNOTATION, (annotation, space: string, icon: string) => {
    if (!icon || icon === 'none') return annotation;
    const ref = resolveIconRef(icon);
    return ref ? `${space}icon(${ref})` : '';
  });
  return fixed + tail;
}

/** Valore di filenameIcons/extensionIcons riscritto; `undefined` = voce da togliere */
function normalizeIconValue(value: string): string | undefined {
  return value === 'none' ? value : resolveIconRef(value);
}

const indentOf = (line: string) => line.length - line.trimStart().length;
const unquote = (text: string) => text.trim().replace(/^(["'])(.*)\1$/, '$2');

/**
 * Riscrive la configurazione treeView nel frontmatter YAML (righe senza
 * l'eventuale prefisso di citazione, senza i delimitatori ---): pacchetto
 * predefinito e icone per nome/estensione portati sul pacchetto del sito.
 */
export function normalizeTreeViewFrontmatter(lines: string[]): string[] {
  const result: string[] = [];
  let treeViewIndent = -1;
  let mapIndent = -1;

  for (const line of lines) {
    const indent = indentOf(line);
    const blank = line.trim() === '' || line.trim().startsWith('#');
    if (!blank && mapIndent >= 0 && indent <= mapIndent) mapIndent = -1;
    if (!blank && treeViewIndent >= 0 && indent <= treeViewIndent) treeViewIndent = -1;

    if (blank) {
      result.push(line);
      continue;
    }
    if (/^treeView:\s*$/.test(line.trim())) {
      treeViewIndent = indent;
      result.push(line);
      continue;
    }
    if (treeViewIndent < 0) {
      result.push(line);
      continue;
    }

    // Voce di una mappa di icone: "chiave: valore"
    if (mapIndent >= 0) {
      const entry = /^(\s*)(["']?[^:]+?["']?)\s*:\s*(.+?)\s*$/.exec(line);
      if (!entry) {
        result.push(line);
        continue;
      }
      const value = normalizeIconValue(unquote(entry[3]));
      if (value) result.push(`${entry[1]}${entry[2]}: ${value}`);
      continue;
    }

    const option = /^(\s*)(\w+)\s*:\s*(.*?)\s*$/.exec(line);
    if (!option) {
      result.push(line);
      continue;
    }
    const [, space, key, value] = option;
    if (key === 'defaultIconPack') {
      result.push(`${space}defaultIconPack: ${TREEVIEW_ICON_PACK_NAME}`);
    } else if ((key === 'filenameIcons' || key === 'extensionIcons') && value === '') {
      mapIndent = indent;
      result.push(line);
    } else if ((key === 'filenameIcons' || key === 'extensionIcons') && /^\{.*\}$/.test(value)) {
      // Mappa in linea: { .ts: typescript, Dockerfile: docker }
      const entries = value
        .slice(1, -1)
        .split(',')
        .filter((pair) => pair.includes(':'))
        // Le chiavi (nomi di file, estensioni) non contengono ":", i valori sì (pacchetto:nome)
        .map((pair) => [pair.slice(0, pair.indexOf(':')).trim(), normalizeIconValue(unquote(pair.slice(pair.indexOf(':') + 1)))] as const)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}: ${v}`);
      result.push(`${space}${key}: {${entries.join(', ')}}`);
    } else {
      result.push(line);
    }
  }
  return result;
}
