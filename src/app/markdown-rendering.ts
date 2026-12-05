/**
 * Rendering markdown in stile Obsidian condiviso tra la pagina della nota e
 * l'anteprima dell'editor: pre-elaborazione del testo (callout, formule,
 * ==evidenziato==, #tag, a capo) e ritocchi del DOM dopo il rendering.
 */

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

  const normalized = prepareMermaidBlocks(content.replace(/\r\n?/g, '\n'));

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

        const cleanMath = mathBlock
          .split('\n')
          .map((line: string) => line.replace(/^[ \t]*>[ \t]?/, ''))
          .join('\n')
          .trim();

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
      (match, codeBlock, mathBlock) => {
        if (codeBlock || /\n[ \t]*>/.test(mathBlock)) return match;
        const cleanMath = mathBlock.trim();
        return `\n\n$$\n${cleanMath}\n$$\n\n`;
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

/** Elementi per riga nei diagrammi C4, se l'autore non li indica (come Obsidian) */
const C4_SHAPES_PER_ROW = 2;
const C4_HEADER = /^C4(?:Context|Container|Component|Dynamic|Deployment)$/;

/**
 * Ritocchi al sorgente dei diagrammi Mermaid prima del rendering:
 * - gitGraph senza orientamento diventa esplicitamente LR: Mermaid 10 non azzera
 *   l'orientamento tra un diagramma e l'altro, quindi dopo un gitGraph TB anche
 *   quelli successivi verrebbero disegnati in verticale;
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

      if (/^gitGraph\s*:?$/.test(header)) {
        lines[i] = `${prefix}gitGraph LR:`;
      } else if (C4_HEADER.test(header) && !/\bUpdateLayoutConfig\s*\(/.test(body)) {
        lines.splice(
          i + 1,
          0,
          `${prefix}UpdateLayoutConfig($c4ShapeInRow="${C4_SHAPES_PER_ROW}", $c4BoundaryInRow="${C4_SHAPES_PER_ROW}")`
        );
      } else {
        return block;
      }
      return `${prefix}${fence}mermaid\n${lines.join('\n')}${prefix}${fence}`;
    }
  );
}

/** Aggiunge i pallini sui vertici delle linee dei grafici XY di Mermaid. */
export function renderXyLineDots(host: HTMLElement): void {
  requestAnimationFrame(() => {
    const lineGroups = host.querySelectorAll(
      'svg[aria-roledescription="xychart"] g[class^="line-plot-"]'
    );

    lineGroups.forEach((group) => {
      if (group.querySelector('.xy-line-dot')) return;

      const path = group.querySelector('path');
      const d = path?.getAttribute('d');
      if (!d) return;

      const stroke = path?.getAttribute('stroke') || '#10b981';
      const coords = [...d.matchAll(/[ML]\s*([\d.+-]+)[,\s]+([\d.+-]+)/g)];

      coords.forEach(([, cx, cy]) => {
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', cx);
        circle.setAttribute('cy', cy);
        circle.setAttribute('r', '4.5');
        circle.setAttribute('class', 'xy-line-dot');
        circle.style.fill = stroke;
        circle.style.stroke = stroke;
        group.appendChild(circle);
      });
    });
  });
}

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
      throwOnError: false,
    });
  });
}
