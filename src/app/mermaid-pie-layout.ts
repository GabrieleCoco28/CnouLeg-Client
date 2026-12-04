/**
 * Ri-impagina i grafici a torta generati da Mermaid 10.x.
 *
 * Mermaid posiziona la legenda a 216px fissi dal centro della torta e usa come
 * viewBox la larghezza del contenitore: su schermi stretti la legenda finisce
 * fuori dall'area visibile e le etichette lunghe vengono tagliate.
 *
 * Qui la legenda viene riposizionata (a destra se c'è spazio, altrimenti sotto),
 * le etichette lunghe vanno a capo e il viewBox viene ricalcolato sul contenuto
 * reale, così nulla viene più tagliato.
 */

const PIE_SELECTOR = 'svg[aria-roledescription="pie"]';
const PROCESSED_ATTR = 'data-pie-layout';
const SVG_NS = 'http://www.w3.org/2000/svg';

const SWATCH = 18;
const SWATCH_GAP = 8;
const ROW_GAP = 8;
const LEGEND_GAP = 32;
const PADDING = 12;
const MIN_SIDE_TEXT_WIDTH = 160;

/**
 * Osserva un elemento host e ri-impagina ogni grafico a torta Mermaid che vi
 * compare (ngx-markdown non attende mermaid.run(), quindi l'evento `ready`
 * arriva prima che gli SVG esistano). Restituisce una funzione di cleanup.
 */
export function observeMermaidPies(host: HTMLElement): () => void {
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      layoutMermaidPies(host);
    });
  };

  const observer = new MutationObserver(schedule);
  observer.observe(host, { childList: true, subtree: true });
  schedule();

  return () => observer.disconnect();
}

export function layoutMermaidPies(host: HTMLElement): void {
  host
    .querySelectorAll<SVGSVGElement>(`${PIE_SELECTOR}:not([${PROCESSED_ATTR}])`)
    .forEach((svg) => {
      try {
        layoutPie(svg);
      } catch (e) {
        console.warn('Pie chart layout failed', e);
      }
    });
}

function layoutPie(svg: SVGSVGElement): void {
  // Mermaid inserisce sempre un <g> vuoto come primo figlio dell'SVG:
  // il gruppo reale è quello che contiene le fette
  const slices = svg.querySelectorAll<SVGPathElement>('path.pieCircle');
  const root = slices[0]?.parentElement as SVGGElement | null;
  const container = svg.parentElement;
  if (!root || !slices.length || !container) return;

  // SVG non ancora misurabile (es. anteprima nascosta): si riprova al prossimo giro
  const available = container.clientWidth;
  if (available === 0) return;
  svg.setAttribute(PROCESSED_ATTR, '');

  const radius = Array.from(slices).reduce((r, path) => {
    const b = path.getBBox();
    return Math.max(r, -b.x, -b.y, b.x + b.width, b.y + b.height);
  }, 0);

  const legends = Array.from(root.querySelectorAll<SVGGElement>('g.legend'));
  const texts = legends
    .map((g) => g.querySelector('text'))
    .filter((t): t is SVGTextElement => !!t);

  const longest = texts.reduce(
    (w, t) => Math.max(w, t.getComputedTextLength()),
    0
  );

  const pieWidth = radius * 2;
  const itemOffset = SWATCH + SWATCH_GAP;
  const sideTextWidth =
    available - pieWidth - LEGEND_GAP - itemOffset - PADDING * 2;
  const sideLayout =
    sideTextWidth >= Math.min(longest, MIN_SIDE_TEXT_WIDTH) && legends.length > 0;

  const maxTextWidth = sideLayout
    ? sideTextWidth
    : Math.max(available - itemOffset - PADDING * 2, 100);

  // Righe della legenda con testo a capo quando troppo lungo
  const rowHeights = legends.map((g) => {
    const text = g.querySelector('text');
    const rect = g.querySelector('rect');
    rect?.setAttribute('width', String(SWATCH));
    rect?.setAttribute('height', String(SWATCH));
    if (!text) return SWATCH;
    const fontSize = parseFloat(getComputedStyle(text).fontSize) || 14;
    const lineHeight = fontSize * 1.3;
    const lines = wrapText(text, maxTextWidth, fontSize, lineHeight);
    return Math.max(SWATCH, lines * lineHeight);
  });
  const legendHeight =
    rowHeights.reduce((a, b) => a + b, 0) +
    ROW_GAP * Math.max(legends.length - 1, 0);

  let legendX: number;
  let legendY: number;
  if (sideLayout) {
    legendX = radius + LEGEND_GAP;
    legendY = -legendHeight / 2;
  } else {
    const blockWidth = Math.min(longest, maxTextWidth) + itemOffset;
    legendX = -Math.min(blockWidth, available - PADDING * 2) / 2;
    legendY = radius + LEGEND_GAP * 0.75;
  }

  let y = legendY;
  legends.forEach((g, i) => {
    g.setAttribute('transform', `translate(${legendX}, ${y})`);
    y += rowHeights[i] + ROW_GAP;
  });

  // Il titolo va appena sopra la torta invece che a una distanza fissa
  const title = root.querySelector<SVGTextElement>('.pieTitleText');
  if (title) {
    if (title.textContent?.trim()) {
      title.setAttribute('y', String(-radius - 20));
    } else {
      title.remove();
    }
  }

  // Ricalcola il viewBox sul contenuto reale
  root.removeAttribute('transform');
  const box = root.getBBox();
  const vbX = box.x - PADDING;
  const vbY = box.y - PADDING;
  const vbW = box.width + PADDING * 2;
  const vbH = box.height + PADDING * 2;

  svg.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
  svg.setAttribute('width', '100%');
  svg.removeAttribute('height');
  svg.style.maxWidth = `${vbW}px`;
}

/** Spezza il testo in più <tspan>, restituisce il numero di righe. */
function wrapText(
  text: SVGTextElement,
  maxWidth: number,
  fontSize: number,
  lineHeight: number
): number {
  const content = (text.textContent ?? '').trim();
  const x = text.getAttribute('x') ?? String(SWATCH + SWATCH_GAP);
  text.setAttribute('x', x);
  text.setAttribute('y', '0');

  // Baseline della prima riga centrata verticalmente sul quadratino colorato
  const firstBaseline = SWATCH / 2 + fontSize * 0.35;

  text.textContent = '';
  const probe = document.createElementNS(SVG_NS, 'tspan');
  text.appendChild(probe);
  const measure = (s: string) => {
    probe.textContent = s;
    return probe.getComputedTextLength();
  };

  const lines: string[] = [];
  let current = '';
  for (const word of content.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    // Parola singola più lunga dello spazio: spezzata per caratteri
    current = '';
    for (const ch of word) {
      if (current && measure(current + ch) > maxWidth) {
        lines.push(current);
        current = ch;
      } else {
        current += ch;
      }
    }
  }
  if (current) lines.push(current);
  probe.remove();

  lines.forEach((line, i) => {
    const tspan = document.createElementNS(SVG_NS, 'tspan');
    tspan.setAttribute('x', x);
    tspan.setAttribute('y', String(firstBaseline + i * lineHeight));
    tspan.textContent = line;
    text.appendChild(tspan);
  });

  if (lines.length > 0) {
    const titleEl = document.createElementNS(SVG_NS, 'title');
    titleEl.textContent = content;
    text.appendChild(titleEl);
  }

  return Math.max(lines.length, 1);
}
