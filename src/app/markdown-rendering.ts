/**
 * Rendering markdown in stile Obsidian condiviso tra la pagina della nota e
 * l'anteprima dell'editor: pre-elaborazione del testo (callout, formule,
 * ==evidenziato==, #tag, a capo) e ritocchi del DOM dopo il rendering.
 */

import { normalizeTreeViewFrontmatter, normalizeTreeViewIconLine } from './treeview-icons/resolve-icon';

declare const renderMathInElement: any;

/** Icone Material Symbols dei callout di Obsidian (i titoli sono nel TranslatorService) */
export const CALLOUT_ICONS: Record<string, string> = {
  NOTE: 'edit',
  ABSTRACT: 'assignment',
  SUMMARY: 'assignment',
  TLDR: 'assignment',
  INFO: 'info',
  TODO: 'check_circle',
  TIP: 'local_fire_department',
  HINT: 'local_fire_department',
  SUCCESS: 'check',
  CHECK: 'check',
  DONE: 'check',
  QUESTION: 'help',
  HELP: 'help',
  FAQ: 'help',
  IMPORTANT: 'local_fire_department',
  WARNING: 'warning',
  CAUTION: 'warning',
  ATTENTION: 'warning',
  FAILURE: 'close',
  FAIL: 'close',
  MISSING: 'close',
  DANGER: 'bolt',
  ERROR: 'bolt',
  BUG: 'bug_report',
  EXAMPLE: 'list',
  QUOTE: 'format_quote',
  CITE: 'format_quote',
};

/**
 * Restituisce un formattatore che ricorda l'ultimo risultato: i template lo
 * richiamano a ogni change detection, ma il testo va rielaborato solo quando cambia.
 */
export function createMarkdownFormatter(
  calloutTitle: (type: string) => string | null
): (content: string | null | undefined) => string {
  let lastInput: string | null | undefined;
  let lastOutput = '';
  return (content) => {
    if (content !== lastInput) {
      lastInput = content;
      lastOutput = formatObsidianMarkdown(content, calloutTitle);
    }
    return lastOutput;
  };
}

export function formatObsidianMarkdown(
  content: string | null | undefined,
  calloutTitle: (type: string) => string | null
): string {
  if (!content) return '';

  const normalized = prepareTableMath(prepareMermaidBlocks(content.replace(/\r\n?/g, '\n')));

  // Supporta anche i callout pieghevoli di Obsidian: [!NOTE]- e [!NOTE]+
  const calloutHeaderRegex =
    /^[ \t]*>[ \t]*\[!([A-Z0-9_-]+)\][+-]?[ \t]*(.*)$/i;

  const withCalloutsAndMath = normalized
    // 1. Mantiene unito il callout anche se tra due paragrafi c'è una riga vuota senza '>'
    .replace(
      /(^[ \t]*>[ \t]*\[![A-Z0-9_-]+\][^\n]*(?:\n[ \t]*>[^\n]*)*)\n[ \t]*\n(?=[ \t]*>(?![ \t]*\[![A-Z0-9_-]+\]))/gim,
      '$1\n>\n'
    )
    // 2. Formatta i blocchi $$...$$ interni a citazioni/callout preservando il LaTeX grezzo (incluse matrici con \\)
    .replace(
      /(```[\s\S]*?```)|(^|\n)([ \t]*>[ \t]*)(?:([^\n$]*?)[ \t]*)?\$\$([\s\S]+?)\$\$(?:[ \t]*([^\n]*))?/g,
      (
        match,
        codeBlock,
        lineBreak,
        quotePrefix,
        textBefore,
        mathBlock,
        textAfter
      ) => {
        if (codeBlock) return codeBlock;
        // Formula in una cella di tabella: resta in linea, sennò la tabella si spezza
        if (textBefore?.trimStart().startsWith('|')) return match;

        const cleanMath = trimMath(
          mathBlock
            .split('\n')
            .map((line: string) => line.replace(/^[ \t]*>[ \t]?/, ''))
            .join('\n')
        );

        const quotedMathLines = cleanMath
          .split('\n')
          .map((line: string) => `${quotePrefix}${line}`)
          .join('\n');

        const before = textBefore?.trim()
          ? `${lineBreak}${quotePrefix}${textBefore.trim()}\n${quotePrefix}\n`
          : `${lineBreak}${quotePrefix}\n`;

        const after = textAfter?.trim()
          ? `\n${quotePrefix}\n${quotePrefix}${textAfter.trim()}`
          : `\n${quotePrefix}`;

        return `${before}${quotePrefix}$$\n${quotedMathLines}\n${quotePrefix}$$${after}`;
      }
    )
    // 3. Converte l'intestazione [!TYPE] usando classi CSS
    .replace(
      /(```[\s\S]*?```)|((?:^[ \t]*>[^\n]*(?:\n|$))+)/gm,
      (match, codeBlock, quoteBlock) => {
        if (codeBlock) return codeBlock;

        const rawLines = quoteBlock.replace(/\n$/, '').split('\n');
        if (!calloutHeaderRegex.test(rawLines[0])) return match;

        const sections: string[][] = [];
        for (const line of rawLines) {
          if (calloutHeaderRegex.test(line)) {
            sections.push([line]);
          } else if (sections.length > 0) {
            sections[sections.length - 1].push(line);
          }
        }

        return (
          sections
            .map((sectionLines) => {
              const headerMatch = sectionLines[0].match(calloutHeaderRegex)!;
              const type = headerMatch[1].toUpperCase();
              const icon = CALLOUT_ICONS[type] ?? 'info';
              const title =
                headerMatch[2].trim() ||
                calloutTitle(type) ||
                type.charAt(0) + type.slice(1).toLowerCase();
              const bodyLines = sectionLines.slice(1);

              const headerLine =
                `> <span class="md-callout-header md-callout-${type.toLowerCase()}">` +
                `<span class="material-symbols-rounded md-callout-icon">${icon}</span>` +
                `<span>${title}</span>` +
                `</span>`;

              if (bodyLines.length === 0) {
                return headerLine;
              }

              return `${headerLine}\n>\n${bodyLines.join('\n')}`;
            })
            .join('\n\n') + '\n'
        );
      }
    )
    // 4. Isola i blocchi $$...$$ fuori dalle citazioni mantenendo il LaTeX grezzo
    .replace(
      /(```[\s\S]*?```)|\$\$([\s\S]+?)\$\$/g,
      (match, codeBlock, mathBlock, offset: number, text: string) => {
        if (codeBlock || /\n[ \t]*>/.test(mathBlock)) return match;
        // Formula in una cella di tabella: resta in linea, sennò la tabella si spezza
        const lineStart = text.lastIndexOf('\n', offset - 1) + 1;
        if (TABLE_ROW.test(text.slice(lineStart, offset))) return match;
        const cleanMath = trimMath(mathBlock);
        return `\n\n$$\n${cleanMath}\n$$\n\n`;
      }
    )
    // 4b. Link interni di Obsidian alla stessa nota: [[#Titolo]] e [[#Titolo|testo]]
    //     diventano link Markdown a #Titolo (gestiti da observeAnchorLinks)
    .replace(
      /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)\$)|\[\[#([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g,
      (match, protectedBlock, target: string | undefined, alias: string | undefined) => {
        if (protectedBlock || target === undefined) return match;
        // Con [[#A#B]] Obsidian punta al titolo B dentro A: conta l'ultimo
        const heading = target.split('#').pop()!.trim();
        const text = (alias ?? heading).trim().replace(/[[\]]/g, '\\$&');
        return `[${text}](#${encodeURIComponent(heading)})`;
      }
    )
    // 5. Converte ==testo== in <mark>testo</mark> ignorando codice e formule matematiche
    .replace(
      /(```[\s\S]*?```|`[^`\n]+`|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)\$)|==([^\s=](?:[^=\n]*?[^\s=])?)==/g,
      (match, protectedBlock, highlightedText) => {
        if (protectedBlock) return protectedBlock;
        if (highlightedText !== undefined) {
          return `<mark>${highlightedText}</mark>`;
        }
        return match;
      }
    )
    // 6. Converte i #tag in stile Obsidian ignorando codice, formule e tag HTML
    .replace(
      /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)\$|<[^>\n]+>)|(^|[ \t])#([\p{L}\p{N}_\/-]*[\p{L}_\/-][\p{L}\p{N}_\/-]*)/gmu,
      (match, protectedBlock, lead, tag) => {
        if (protectedBlock) return protectedBlock;
        if (tag === undefined) return match;
        return `${lead}<span class="md-tag">#${tag}</span>`;
      }
    );

  // 7. Preserva i singoli ritorni a capo nel testo semplice (fuori da codice, math, tabelle, liste)
  const lines = withCalloutsAndMath.split('\n');
  let inCodeFence = false;
  let inDisplayMath = false;

  const isBlockStart = (text: string): boolean =>
    /^(?:#{1,6}(?:\s|$)|(?:[-*_]\s*){3,}$|(?:[-*+]|\d+[.)])\s+|```|~~~|\$\$|\|)/.test(
      text
    );

  return lines
    .map((line, idx) => {
      const stripped = line.replace(/^[ \t]*(?:>[ \t]*)*/, '').trim();

      if (/^(?:```|~~~)/.test(stripped)) {
        inCodeFence = !inCodeFence;
        return line;
      }

      if (!inCodeFence && stripped === '$$') {
        inDisplayMath = !inDisplayMath;
        return line;
      }

      if (inCodeFence || inDisplayMath || idx === lines.length - 1) {
        return line;
      }

      const nextLine = lines[idx + 1];
      const nextStripped = nextLine
        .replace(/^[ \t]*(?:>[ \t]*)*/, '')
        .trim();

      if (
        stripped === '' ||
        nextStripped === '' ||
        line.endsWith('  ') ||
        // A capo già indicato con "\" a fine riga (es. da pandoc): con gli spazi
        // in più la barra non sarebbe più un a capo e comparirebbe nel testo
        /(?<!\\)(?:\\\\)*\\$/.test(line) ||
        isBlockStart(stripped) ||
        isBlockStart(nextStripped) ||
        /\|[ \t]*$/.test(stripped)
      ) {
        return line;
      }

      const currIsQuote = /^[ \t]*>/.test(line);
      const nextIsQuote = /^[ \t]*>/.test(nextLine);
      if (currIsQuote !== nextIsQuote) {
        return line;
      }

      return `${line}  `;
    })
    .join('\n');
}

/**
 * Link alla stessa nota ([testo](#titolo), [[#Titolo]]): con <base href="/">
 * il browser li aprirebbe come "/#titolo", cioè la home. Qui il clic viene
 * intercettato e la pagina scorre fino al punto indicato:
 * - un elemento con quell'id (o name), es. <span id="nota1"></span>;
 * - altrimenti il titolo il cui testo corrisponde, sia nello stile di GitHub
 *   (#teorema-del-ritardo) sia in quello di Obsidian (#Teorema del ritardo).
 * Tutti gli altri link del markdown si aprono in una nuova scheda, per non
 * lasciare la nota (o l'editor, con le modifiche non salvate).
 * `stickyOffset` restituisce l'altezza da lasciare libera in alto (barre fisse).
 * Restituisce una funzione di cleanup.
 */
export function observeAnchorLinks(
  host: HTMLElement,
  stickyOffset: () => number = () => 0
): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0) return;
    // Ctrl/Cmd/Shift+clic: il browser apre già in un'altra scheda o finestra
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const link = (event.target as Element | null)?.closest?.('a[href]');
    const content = link?.closest('markdown');
    if (!link || !content || !host.contains(content)) return;

    const href = link.getAttribute('href')!;
    if (!href.startsWith('#')) {
      openInNewTab(event, href);
      return;
    }

    // In ogni caso non si lascia andare il browser alla home
    event.preventDefault();
    const fragment = safeDecode(href.slice(1));
    const target = findAnchorTarget(content, fragment);
    if (!target) return;

    target.style.scrollMarginTop = `${stickyOffset() + ANCHOR_SCROLL_GAP}px`;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  };

  host.addEventListener('click', onClick);
  return () => host.removeEventListener('click', onClick);
}

/** Protocolli dei link che si aprono in una nuova scheda (gli altri restano al browser) */
const NEW_TAB_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Apre il link in una nuova scheda senza dare alla pagina aperta accesso a
 * questa (noopener) né l'indirizzo della nota (noreferrer). mailto:, tel: e
 * simili restano al browser, che li passa all'app di sistema.
 */
function openInNewTab(event: MouseEvent, href: string): void {
  let url: URL;
  try {
    url = new URL(href, document.baseURI);
  } catch {
    return;
  }
  if (!NEW_TAB_PROTOCOLS.has(url.protocol)) return;

  event.preventDefault();
  window.open(url.href, '_blank', 'noopener,noreferrer');
}

/** Spazio sopra il punto raggiunto, oltre alle eventuali barre fisse */
const ANCHOR_SCROLL_GAP = 12;

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Forma confrontabile di un titolo: minuscolo, solo lettere/cifre, spazi e trattini come "-" */
function anchorSlug(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/[\s_-]+/g, '-');
}

function findAnchorTarget(content: Element, fragment: string): HTMLElement | null {
  if (!fragment) return null;
  const byId = content.querySelector<HTMLElement>(
    `[id="${CSS.escape(fragment)}"], [name="${CSS.escape(fragment)}"]`
  );
  if (byId) return byId;

  // [[#A#B]] o (#A#B): il titolo B dentro A
  const wanted = anchorSlug(fragment.split('#').pop() ?? '');
  if (!wanted) return null;
  const headings = [...content.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')];
  return headings.find((h) => anchorSlug(headingText(h)) === wanted) ?? null;
}

/** Testo del titolo senza le copie MathML di KaTeX (resta il sorgente LaTeX) */
function headingText(heading: HTMLElement): string {
  const clone = heading.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.katex').forEach((k) => {
    k.replaceWith(k.querySelector('annotation')?.textContent ?? '');
  });
  return clone.textContent ?? '';
}

/**
 * Toglie gli spazi attorno a una formula, compreso uno spazio di controllo
 * finale ("\ ", es. "\omega_{CG}\ $$" da pandoc): senza lo spazio, tolto anche
 * dall'estensione KaTeX, resterebbe un "\" isolato e la formula non sarebbe valida.
 */
function trimMath(math: string): string {
  return math.trim().replace(/(?<!\\)((?:\\\\)*)\\$/, '$1').trimEnd();
}

/** Inizio di una riga di tabella, anche dentro una citazione o un callout */
const TABLE_ROW = /^[ \t]*(?:>[ \t]*)*\|/;
/** Formule $$...$$ e $...$ (non precedute da \) */
const MATH_SPAN = /(?<!\\)\$\$[\s\S]+?(?<!\\)\$\$|(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)\$/g;
/** Righe oltre cui una formula di tabella rimasta aperta non viene più cercata */
const TABLE_MATH_MAX_LINES = 30;

/**
 * Formule dentro le tabelle (es. quelle convertite da Word con pandoc):
 * - una formula $$...$$ che va a capo (matrici, \begin{...}) spezzerebbe la riga
 *   della tabella: le sue righe vengono riunite, i \\ di LaTeX restano validi;
 * - un | nella formula (|A|, \left| ... \right|) verrebbe preso per un separatore
 *   di colonna: diventa \vert (e \| diventa \Vert), che KaTeX disegna uguale.
 */
export function prepareTableMath(markdown: string): string {
  const lines = markdown.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  const unquote = (line: string) => line.replace(/^[ \t]*(?:>[ \t]*)*/, '');
  const openDisplayMath = (line: string) => (line.match(/(?<!\\)\$\$/g)?.length ?? 0) % 2 === 1;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const fenceMatch = unquote(line).match(/^(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1].startsWith(fence)) fence = null;
      out.push(line);
      continue;
    }
    if (fence || !TABLE_ROW.test(line)) {
      out.push(line);
      continue;
    }

    if (openDisplayMath(line)) {
      let joined = line;
      let end = i;
      while (openDisplayMath(joined) && end + 1 < lines.length && end - i < TABLE_MATH_MAX_LINES) {
        joined += ' ' + unquote(lines[++end]).trim();
      }
      // Riunisce solo se la formula si chiude davvero, sennò lascia il testo com'è
      if (!openDisplayMath(joined)) {
        line = joined;
        i = end;
      }
    }

    out.push(
      line.replace(MATH_SPAN, (math) =>
        math.replace(/\\\|/g, '\\Vert{}').replace(/(?<!\\)\|/g, '\\vert{}')
      )
    );
  }
  return out.join('\n');
}

/** Elementi per riga nei diagrammi C4, se l'autore non li indica (come Obsidian) */
const C4_SHAPES_PER_ROW = 2;
const C4_HEADER = /^C4(?:Context|Container|Component|Dynamic|Deployment)$/;

/**
 * Ritocchi al sorgente dei diagrammi Mermaid prima del rendering:
 * - le mindmap usano il loro layout radiale: la configurazione globale impone dagre
 *   (per flowchart e simili), che le disegnerebbe come un albero dall'alto in basso;
 * - i C4 dispongono gli elementi su righe da C4_SHAPES_PER_ROW, salvo un
 *   UpdateLayoutConfig dell'autore (Mermaid ne affianca 4: troppo larghi per una nota).
 */
export function prepareMermaidBlocks(markdown: string): string {
  return markdown.replace(
    /^([ \t>]*)(```|~~~)[ \t]*mermaid[^\n]*\n([\s\S]*?)^\1\2[ \t]*$/gm,
    (block: string, prefix: string, fence: string, body: string) => {
      const lines = body.split('\n');
      const strip = (line: string) => line.slice(prefix.length).trim();

      // Intestazione: prima riga utile, dopo frontmatter e direttive %%
      let i = 0;
      if (strip(lines[0] ?? '') === '---') {
        i = lines.findIndex((line, idx) => idx > 0 && strip(line) === '---') + 1;
        if (i === 0) return block;
      }
      while (i < lines.length && (strip(lines[i]) === '' || strip(lines[i]).startsWith('%%'))) i++;
      const header = strip(lines[i] ?? '');

      if (/^mindmap\b/.test(header) && !/\blayout\b/.test(body)) {
        lines.splice(i, 0, `${prefix}%%{init: {"layout": "cose-bilkent"}}%%`);
      } else if (C4_HEADER.test(header) && !/\bUpdateLayoutConfig\s*\(/.test(body)) {
        lines.splice(
          i + 1,
          0,
          `${prefix}UpdateLayoutConfig($c4ShapeInRow="${C4_SHAPES_PER_ROW}", $c4BoundaryInRow="${C4_SHAPES_PER_ROW}")`
        );
      } else if (/^treeView-beta\b/.test(header)) {
        const original = lines.join('\n');
        // Icone di pacchetti non registrati (logos:, devicon:…) -> equivalenti del sito
        for (let j = i + 1; j < lines.length; j++) lines[j] = normalizeTreeViewIconLine(lines[j]);
        // La radice "/" è implicita: una riga "/" la duplicherebbe con una cartella senza nome
        const first = lines.findIndex((line, idx) => idx > i && strip(line) !== '' && !strip(line).startsWith('%%'));
        const hasChildren = lines.slice(first + 1).some((line) => strip(line) !== '');
        if (first > 0 && hasChildren && /^\/(?:[ \t]+icon\([^)]*\))?$/.test(strip(lines[first]))) lines.splice(first, 1);
        // Configurazione nel frontmatter (defaultIconPack, filenameIcons, extensionIcons)
        if (strip(lines[0]) === '---') {
          const end = lines.findIndex((line, idx) => idx > 0 && strip(line) === '---');
          const yaml = lines.slice(1, end).map((line) => line.slice(prefix.length));
          const fixed = normalizeTreeViewFrontmatter(yaml).map((line) => prefix + line);
          lines.splice(1, end - 1, ...fixed);
        }
        if (lines.join('\n') === original) return block;
      } else {
        return block;
      }
      return `${prefix}${fence}mermaid\n${lines.join('\n')}${prefix}${fence}`;
    }
  );
}

/**
 * Comandi di plain TeX che Obsidian (MathJax) accetta e KaTeX no:
 * \cases{...}, \matrix{...}, \pmatrix{...} ecc. diventano i rispettivi ambienti
 * (\begin{cases}...\end{cases}), con le righe separate da \\ o \cr.
 * Usati sia dall'estensione KaTeX di marked (app.module) sia da renderMath.
 */
export const KATEX_MACROS: Record<string, string> = {
  '\\cases': '\\begin{cases}#1\\end{cases}',
  '\\matrix': '\\begin{matrix}#1\\end{matrix}',
  '\\pmatrix': '\\begin{pmatrix}#1\\end{pmatrix}',
  '\\bmatrix': '\\begin{bmatrix}#1\\end{bmatrix}',
  '\\Bmatrix': '\\begin{Bmatrix}#1\\end{Bmatrix}',
  '\\vmatrix': '\\begin{vmatrix}#1\\end{vmatrix}',
  '\\Vmatrix': '\\begin{Vmatrix}#1\\end{Vmatrix}',
};

/** Rende le formule LaTeX con KaTeX (auto-render) dentro il contenitore. */
export function renderMath(container: HTMLElement | undefined): void {
  setTimeout(() => {
    if (typeof renderMathInElement !== 'function' || !container) return;
    renderMathInElement(container, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true },
      ],
      // I blocchi Mermaid vengono letti da mermaid.run uno alla volta, anche dopo
      // questo timeout: un "$" nel sorgente (es. UpdateLayoutConfig($c4ShapeInRow...)
      // dei C4) diventerebbe una formula e il diagramma non sarebbe più valido
      ignoredClasses: ['mermaid'],
      // Copia: KaTeX vi aggiunge le definizioni \gdef dell'autore
      macros: { ...KATEX_MACROS },
      throwOnError: false,
    });
  });
}
