/**
 * Sistemazioni dei diagrammi Mermaid 12.x dopo il rendering.
 *
 * Grafici a torta: Mermaid posiziona la legenda a 216px fissi dal centro della torta e usa come
 * viewBox la larghezza del contenitore: su schermi stretti la legenda finisce
 * fuori dall'area visibile e le etichette lunghe vengono tagliate.
 *
 * Qui la legenda viene riposizionata (a destra se c'è spazio, altrimenti sotto),
 * le etichette lunghe vanno a capo e il viewBox viene ricalcolato sul contenuto
 * reale, così nulla viene più tagliato.
 */

import { MermaidZoom, MermaidZoomLabel } from './mermaid-zoom';

const PIE_SELECTOR = 'svg[aria-roledescription="pie"]';
const PROCESSED_ATTR = 'data-pie-layout';
const SVG_NS = 'http://www.w3.org/2000/svg';

const SWATCH = 12;
const SWATCH_GAP = 8;
const ROW_GAP = 8;
const LEGEND_GAP = 32;
const PADDING = 12;
const MIN_SIDE_TEXT_WIDTH = 160;

/**
 * Osserva un elemento host e sistema ogni diagramma Mermaid che vi compare
 * (ngx-markdown non attende mermaid.run(), quindi l'evento `ready` arriva prima
 * che gli SVG esistano): ri-impagina i grafici a torta e rende fluidi i
 * diagrammi a larghezza fissa (sequenza, timeline, git graph) e incornicia le
 * foglie delle mindmap. Con `label` aggiunge anche zoom e trascinamento
 * (mermaid-zoom.ts). Restituisce una funzione di cleanup.
 */
export function observeMermaidDiagrams(host: HTMLElement, label?: (key: MermaidZoomLabel) => string): () => void {
  const zoom = label ? new MermaidZoom(label) : null;
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      layoutMermaidPies(host);
      layoutMermaidRadars(host);
      layoutMermaidSankeys(host);
      layoutMermaidKanbans(host);
      layoutMermaidVenns(host);
      addXyChartLineDots(host);
      addWardleyEvolvedNodes(host);
      // Prima della resa fluida, che legge le dimensioni finali di questi diagrammi
      layoutMermaidTimelines(host);
      layoutMermaidC4(host);
      layoutMermaidVerticalGitGraphs(host);
      layoutMermaidAgentFlows(host);
      layoutMermaidFluidDiagrams(host);
      // Dopo la resa fluida, che fissa le dimensioni dei diagrammi
      zoom?.attach(host);
    });
  };

  const observer = new MutationObserver(schedule);
  observer.observe(host, { childList: true, subtree: true });
  schedule();

  return () => {
    observer.disconnect();
    zoom?.destroy();
  };
}

/**
 * Frazione della larghezza naturale fino a cui ogni diagramma si restringe con lo
 * schermo: oltre, il contenitore scorre orizzontalmente invece di rimpicciolire
 * ancora il testo. Vale per tutti i tipi; qui solo le eccezioni.
 */
const FLUID_MIN_SCALE = 0.65;
const FLUID_MIN_SCALE_BY_TYPE: Record<string, number> = {
  // Testo dei nodi già piccolo: sotto questa frazione (11-12px) diventa illeggibile
  flowchart: 0.8,
  'flowchart-v2': 0.8,
  timeline: 0.6,
  c4: 0.7,
};
/**
 * Diagrammi ricomposti da questo file prima della resa fluida, che deve leggerne
 * le dimensioni finali: si aspetta l'attributo messo a fine ricomposizione.
 */
const FLUID_WAIT_FOR: Record<string, string> = {
  pie: 'data-pie-layout',
  radar: 'data-radar-layout',
  sankey: 'data-sankey-layout',
  kanban: 'data-kanban-layout',
  venn: 'data-venn-layout',
  timeline: 'data-timeline-layout',
  c4: 'data-c4-layout',
  gitGraph: 'data-git-tb-layout',
};
const FLUID_ATTR = 'data-fluid-layout';
const FLUID_SELECTOR = `.mermaid > svg:not([${FLUID_ATTR}])`;

/**
 * Rende fluidi tutti i diagrammi: occupano al massimo la loro larghezza naturale,
 * si restringono con lo schermo fino alla frazione minima e solo oltre il
 * contenitore inizia a scorrere orizzontalmente.
 */
export function layoutMermaidFluidDiagrams(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(FLUID_SELECTOR).forEach((svg) => {
    const type = svg.getAttribute('aria-roledescription') ?? '';
    const waitFor = FLUID_WAIT_FOR[type];
    if (waitFor && !svg.hasAttribute(waitFor)) return;
    const viewBox = svg.viewBox.baseVal;
    // Senza viewBox l'SVG non si può scalare (es. il diagramma "info")
    if (!viewBox?.width || !viewBox.height) return;
    const widthAttr = svg.getAttribute('width') ?? '';
    // Con useMaxWidth Mermaid mette width="100%" e la larghezza vera nel viewBox
    const natural = widthAttr.endsWith('%') || !widthAttr ? viewBox.width : parseFloat(widthAttr) || viewBox.width;
    const minScale = FLUID_MIN_SCALE_BY_TYPE[type] ?? FLUID_MIN_SCALE;

    svg.setAttribute(FLUID_ATTR, '');
    svg.removeAttribute('height');
    svg.style.width = '100%';
    svg.style.maxWidth = `${natural}px`;
    svg.style.minWidth = `${Math.round(natural * minScale)}px`;
  });
}

const TIMELINE_ATTR = 'data-timeline-layout';
const TIMELINE_SELECTOR = `svg[aria-roledescription="timeline"]:not([${TIMELINE_ATTR}])`;
/** Spazio tra intestazioni di sezione e periodi */
const TL_SECTION_GAP = 14;
/** Spazio tra periodi e asse, e tra asse ed eventi */
const TL_AXIS_GAP = 18;
const TL_EVENT_GAP = 8;
const TL_PADDING = 16;
const TL_PERIOD_RADIUS = 12;
const TL_EVENT_RADIUS = 8;

/**
 * Timeline: Mermaid usa distanze fisse molto ampie (eventi ~140px sotto i periodi)
 * e riquadri arrotondati solo in alto. Qui i riquadri diventano rettangoli
 * arrotondati (stile mindmap, vedi _markdown-obsidian.scss), gli spazi vuoti
 * vengono ridotti e il viewBox ricalcolato sul contenuto.
 */
export function layoutMermaidTimelines(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(TIMELINE_SELECTOR).forEach((svg) => {
    try {
      layoutTimeline(svg);
    } catch (e) {
      console.warn('Timeline layout failed', e);
    }
  });
}

function layoutTimeline(svg: SVGSVGElement): void {
  const children = Array.from(svg.children);
  const groups = children.filter((el): el is SVGGElement => el instanceof SVGGElement);
  const tasks = groups.filter((g) => g.classList.contains('taskWrapper'));
  const events = groups.filter((g) => g.classList.contains('eventWrapper'));
  const lines = groups
    .filter((g) => g.classList.contains('lineWrapper'))
    .map((g) => g.querySelector('line'))
    .filter((l): l is SVGLineElement => !!l);
  const connectors = lines.filter((l) => l.hasAttribute('stroke-dasharray'));
  const axis = lines.find((l) => !l.hasAttribute('stroke-dasharray'));
  const sections = groups.filter(
    (g) => !g.classList.length && g.firstElementChild?.classList.contains('timeline-node')
  );
  const title = children.find((el): el is SVGTextElement => el instanceof SVGTextElement);

  if (!tasks.length) return;
  // SVG non ancora misurabile (es. anteprima nascosta): si riprova al prossimo giro
  if (!tasks[0].getBBox().height) return;
  svg.setAttribute(TIMELINE_ATTR, '');

  // Riquadri con tutti gli angoli arrotondati
  const rounded = (wrapper: SVGGElement, radius: number) => {
    const path = wrapper.querySelector<SVGPathElement>('path.node-bkg');
    if (!path) return;
    const box = path.getBBox();
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(box.x));
    rect.setAttribute('y', String(box.y));
    rect.setAttribute('width', String(box.width));
    rect.setAttribute('height', String(box.height));
    rect.setAttribute('rx', String(radius));
    rect.setAttribute('ry', String(radius));
    rect.setAttribute('class', 'node-bkg timeline-box');
    path.replaceWith(rect);
  };
  sections.forEach((g) => rounded(g, TL_PERIOD_RADIUS));
  tasks.forEach((g) => rounded(g, TL_PERIOD_RADIUS));
  events.forEach((g) => rounded(g, TL_EVENT_RADIUS));

  const pos = (g: SVGGElement) => {
    const m = /translate\(\s*([-\d.e]+)[\s,]+([-\d.e]+)/.exec(g.getAttribute('transform') ?? '');
    return { x: m ? parseFloat(m[1]) : 0, y: m ? parseFloat(m[2]) : 0 };
  };
  const move = (g: SVGGElement, x: number, y: number) =>
    g.setAttribute('transform', `translate(${x}, ${y})`);
  const height = (g: SVGGElement) => g.querySelector<SVGGraphicsElement>('.node-bkg')?.getBBox().height ?? 0;
  const width = (g: SVGGElement) => g.querySelector<SVGGraphicsElement>('.node-bkg')?.getBBox().width ?? 0;

  // Periodi subito sotto le intestazioni di sezione
  const sectionBottom = sections.length
    ? Math.max(...sections.map((g) => pos(g).y + height(g)))
    : null;
  const taskTop = Math.min(...tasks.map((g) => pos(g).y));
  const targetTop = sectionBottom !== null ? sectionBottom + TL_SECTION_GAP : taskTop;
  tasks.forEach((g) => {
    const p = pos(g);
    move(g, p.x, p.y - taskTop + targetTop);
  });

  const taskBottom = Math.max(...tasks.map((g) => pos(g).y + height(g)));
  const axisY = taskBottom + TL_AXIS_GAP;

  // Eventi impilati sotto l'asse, colonna per colonna
  const columns = new Map<number, SVGGElement[]>();
  events.forEach((g) => {
    const x = Math.round(pos(g).x);
    columns.set(x, [...(columns.get(x) ?? []), g]);
  });
  const firstEventTop = new Map<number, number>();
  columns.forEach((column, x) => {
    let y = axisY + TL_AXIS_GAP;
    firstEventTop.set(x, y);
    column
      .sort((a, b) => pos(a).y - pos(b).y)
      .forEach((g) => {
        move(g, pos(g).x, y);
        y += height(g) + TL_EVENT_GAP;
      });
  });

  // Collegamenti periodo -> primo evento
  connectors.forEach((line) => {
    const x = parseFloat(line.getAttribute('x1') ?? '0');
    const column = tasks.find((g) => Math.abs(pos(g).x + width(g) / 2 - x) < 1);
    const columnX = column ? Math.round(pos(column).x) : NaN;
    const end = firstEventTop.get(columnX);
    line.setAttribute('y1', String(taskBottom));
    if (end === undefined) {
      line.parentElement?.remove();
    } else {
      line.setAttribute('y2', String(end - 3));
    }
  });

  // Asse orizzontale limitato al contenuto
  const boxes = [...sections, ...tasks];
  const left = Math.min(...boxes.map((g) => pos(g).x));
  const right = Math.max(...boxes.map((g) => pos(g).x + width(g)));
  if (axis) {
    axis.setAttribute('x1', String(left - 12));
    axis.setAttribute('x2', String(right + 16));
    axis.setAttribute('y1', String(axisY));
    axis.setAttribute('y2', String(axisY));
  }

  // Titolo centrato appena sopra il contenuto
  if (title) {
    if (title.textContent?.trim()) {
      const top = sectionBottom !== null ? Math.min(...sections.map((g) => pos(g).y)) : targetTop;
      title.setAttribute('x', String((left + right) / 2));
      title.setAttribute('y', String(top - 16));
      title.setAttribute('text-anchor', 'middle');
    } else {
      title.remove();
    }
  }

  // viewBox sull'unione dei soli elementi visibili (Mermaid lascia un <g> vuoto in 0,0)
  const parts: { x: number; y: number; w: number; h: number }[] = [];
  [...sections, ...tasks, ...events].forEach((g) => {
    const p = pos(g);
    const b = g.getBBox();
    parts.push({ x: p.x + b.x, y: p.y + b.y, w: b.width, h: b.height });
  });
  [axis, title?.isConnected ? title : null].forEach((el) => {
    if (!el) return;
    const b = el.getBBox();
    parts.push({ x: b.x, y: b.y, w: b.width, h: b.height });
  });
  const minX = Math.min(...parts.map((b) => b.x)) - TL_PADDING;
  const minY = Math.min(...parts.map((b) => b.y)) - TL_PADDING;
  const vbW = Math.max(...parts.map((b) => b.x + b.w)) + TL_PADDING - minX;
  const vbH = Math.max(...parts.map((b) => b.y + b.h)) + TL_PADDING - minY;
  svg.setAttribute('viewBox', `${minX} ${minY} ${vbW} ${vbH}`);
  svg.setAttribute('width', String(vbW));
  svg.setAttribute('height', String(vbH));
  svg.style.maxWidth = `${vbW}px`;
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
  // Mermaid inserisce sempre un <g> vuoto come primo figlio dell'SVG: il gruppo
  // reale è il figlio diretto che contiene le fette (in Mermaid 12 le fette sono in
  // un sotto-gruppo, mentre legenda e titolo restano nel gruppo principale)
  const slices = svg.querySelectorAll<SVGPathElement>('path.pieCircle');
  const root = Array.from(svg.children).find(
    (c): c is SVGGElement => c instanceof SVGGElement && c.contains(slices[0] ?? null)
  ) ?? null;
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
  placeLegend(legends, { left: -radius, right: radius, top: -radius, bottom: radius }, available);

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

interface ChartBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Legenda di torta e radar: a destra del grafico se c'è spazio, altrimenti sotto e
 * centrata; il testo troppo lungo va a capo. Ogni voce è un <g> con quadratino
 * (rect) e testo, spostata con translate nelle coordinate del grafico.
 */
function placeLegend(legends: SVGGElement[], chart: ChartBox, available: number): void {
  if (!legends.length) return;
  const texts = legends
    .map((g) => g.querySelector('text'))
    .filter((t): t is SVGTextElement => !!t);
  const longest = texts.reduce((w, t) => Math.max(w, t.getComputedTextLength()), 0);

  const chartWidth = chart.right - chart.left;
  const itemOffset = SWATCH + SWATCH_GAP;
  const sideTextWidth = available - chartWidth - LEGEND_GAP - itemOffset - PADDING * 2;
  const sideLayout = sideTextWidth >= Math.min(longest, MIN_SIDE_TEXT_WIDTH);
  const maxTextWidth = sideLayout
    ? sideTextWidth
    : Math.max(available - itemOffset - PADDING * 2, 100);

  // Righe della legenda con testo a capo quando troppo lungo
  const rowHeights = legends.map((g) => {
    const text = g.querySelector('text');
    const rect = g.querySelector('rect');
    rect?.setAttribute('x', '0');
    rect?.setAttribute('y', '0');
    rect?.setAttribute('width', String(SWATCH));
    rect?.setAttribute('height', String(SWATCH));
    if (!text) return SWATCH;
    const fontSize = parseFloat(getComputedStyle(text).fontSize) || 14;
    const lineHeight = fontSize * 1.3;
    const lines = wrapText(text, maxTextWidth, fontSize, lineHeight);
    return Math.max(SWATCH, lines * lineHeight);
  });
  const legendHeight =
    rowHeights.reduce((a, b) => a + b, 0) + ROW_GAP * Math.max(legends.length - 1, 0);

  let legendX: number;
  let legendY: number;
  if (sideLayout) {
    legendX = chart.right + LEGEND_GAP;
    legendY = (chart.top + chart.bottom) / 2 - legendHeight / 2;
  } else {
    const blockWidth = Math.min(Math.min(longest, maxTextWidth) + itemOffset, available - PADDING * 2);
    legendX = (chart.left + chart.right) / 2 - blockWidth / 2;
    legendY = chart.bottom + LEGEND_GAP * 0.75;
  }

  let y = legendY;
  legends.forEach((g, i) => {
    g.setAttribute('transform', `translate(${legendX}, ${y})`);
    y += rowHeights[i] + ROW_GAP;
  });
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

const RADAR_ATTR = 'data-radar-layout';
const RADAR_SELECTOR = `svg[aria-roledescription="radar"]:not([${RADAR_ATTR}])`;

/**
 * Radar: stessa tecnica dei grafici a torta. Mermaid mette la legenda in un punto
 * fisso in alto a destra e usa un viewBox fisso: qui la legenda va a destra del
 * grafico se c'è spazio, altrimenti sotto, e il viewBox segue il contenuto reale.
 * Colori di curve e legenda in _markdown-obsidian.scss.
 */
export function layoutMermaidRadars(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(RADAR_SELECTOR).forEach((svg) => {
    try {
      layoutRadar(svg);
    } catch (e) {
      console.warn('Radar chart layout failed', e);
    }
  });
}

function layoutRadar(svg: SVGSVGElement): void {
  const graticule = svg.querySelector('.radarGraticule');
  const root = Array.from(svg.children).find(
    (c): c is SVGGElement => c instanceof SVGGElement && c.contains(graticule)
  ) ?? null;
  const container = svg.parentElement;
  if (!root || !graticule || !container) return;

  const available = container.clientWidth;
  if (available === 0) return;
  svg.setAttribute(RADAR_ATTR, '');

  // Area del grafico: griglia, assi con le etichette e curve
  const parts = root.querySelectorAll<SVGGraphicsElement>(
    '.radarGraticule, .radarAxisLine, .radarAxisLabel, path[class^="radarCurve"]'
  );
  const chart = Array.from(parts).reduce<ChartBox>(
    (acc, el) => {
      const b = el.getBBox();
      return {
        left: Math.min(acc.left, b.x),
        right: Math.max(acc.right, b.x + b.width),
        top: Math.min(acc.top, b.y),
        bottom: Math.max(acc.bottom, b.y + b.height),
      };
    },
    { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
  );
  if (!isFinite(chart.left)) return;

  const legends = Array.from(root.querySelectorAll<SVGTextElement>('text.radarLegendText'))
    .map((t) => {
      // Testo subito dopo il quadratino, come nella torta
      t.removeAttribute('x');
      return t.parentNode;
    })
    .filter((g): g is SVGGElement => g instanceof SVGGElement && g !== root);
  placeLegend(legends, chart, available);

  const title = root.querySelector<SVGTextElement>('.radarTitle');
  if (title) {
    if (title.textContent?.trim()) {
      title.setAttribute('x', String((chart.left + chart.right) / 2));
      title.setAttribute('y', String(chart.top - 28));
    } else {
      title.remove();
    }
  }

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

const SANKEY_ATTR = 'data-sankey-layout';
const SANKEY_SELECTOR = `svg[aria-roledescription="sankey"]:not([${SANKEY_ATTR}])`;
/** Ordine dei colori dei nodi come in Obsidian (blu, arancio, verde, rosso, ciano, giallo, viola, rosa) */
const SANKEY_COLOR_ORDER = [1, 2, 3, 4, 6, 7, 5, 8];
/** Tolleranza nel riconoscere a quale nodo si attacca un collegamento */
const SANKEY_TOLERANCE = 1.5;

/**
 * Sankey in stile Obsidian (resto in _markdown-obsidian.scss): nodi con i colori
 * della palette al posto di quelli fissi di Mermaid, collegamenti sfumati dal
 * colore del nodo di partenza a quello di arrivo e valore in grigio dopo il nome.
 */
export function layoutMermaidSankeys(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(SANKEY_SELECTOR).forEach((svg) => {
    svg.setAttribute(SANKEY_ATTR, '');
    try {
      styleSankey(svg);
    } catch (e) {
      console.warn('Sankey layout failed', e);
    }
  });
}

interface SankeyNode {
  box: DOMRect;
  color: string;
}

function styleSankey(svg: SVGSVGElement): void {
  const nodes: SankeyNode[] = [];
  svg.querySelectorAll<SVGGElement>('g.nodes > g.node').forEach((g, i) => {
    const rect = g.querySelector('rect');
    if (!rect) return;
    const color = `var(--mm-c${SANKEY_COLOR_ORDER[i % SANKEY_COLOR_ORDER.length]})`;
    rect.style.fill = color;
    rect.removeAttribute('stroke');
    const m = g.transform.baseVal.consolidate()?.matrix;
    const b = rect.getBBox();
    nodes.push({ box: new DOMRect(b.x + (m?.e ?? 0), b.y + (m?.f ?? 0), b.width, b.height), color });
  });

  const inside = (y: number, box: DOMRect) =>
    y >= box.y - SANKEY_TOLERANCE && y <= box.y + box.height + SANKEY_TOLERANCE;

  // Collegamenti: il gradiente va dal nodo il cui lato destro tocca l'inizio del
  // tracciato a quello il cui lato sinistro ne tocca la fine
  svg.querySelectorAll<SVGGElement>('g.links > g.link').forEach((link) => {
    const path = link.querySelector('path');
    const stops = link.querySelectorAll('linearGradient stop');
    const nums = (path?.getAttribute('d') ?? '').match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number);
    if (!nums || nums.length < 4 || stops.length < 2) return;
    const [x0, y0] = nums;
    const [x1, y1] = nums.slice(-2);
    const source = nodes.find(
      (n) => Math.abs(n.box.right - x0) <= SANKEY_TOLERANCE && inside(y0, n.box)
    );
    const target = nodes.find(
      (n) => Math.abs(n.box.left - x1) <= SANKEY_TOLERANCE && inside(y1, n.box)
    );
    if (source) (stops[0] as SVGStopElement).style.stopColor = source.color;
    if (target) (stops[stops.length - 1] as SVGStopElement).style.stopColor = target.color;
  });

  // Etichette "Nome\nValore": il valore diventa un <tspan> grigio dopo il nome
  svg.querySelectorAll<SVGTextElement>('g.node-labels > text').forEach((text) => {
    const content = text.textContent ?? '';
    const split = content.lastIndexOf('\n');
    if (split < 0) return;
    const value = content.slice(split + 1).trim();
    text.textContent = content.slice(0, split).trim();
    if (!value) return;
    const tspan = document.createElementNS(SVG_NS, 'tspan');
    tspan.setAttribute('class', 'sankey-value');
    tspan.setAttribute('dx', '0.4em');
    tspan.textContent = value;
    text.appendChild(tspan);
  });
}

const KANBAN_ATTR = 'data-kanban-layout';
const KANBAN_SELECTOR = `svg[aria-roledescription="kanban"]:not([${KANBAN_ATTR}])`;
/** Spazio in più tra le colonne (Mermaid le mette a 5px) */
const KANBAN_EXTRA_GAP = 7;
/** Margine interno della colonna attorno a titolo e conteggio */
const KANBAN_PAD_X = 12;
const KANBAN_TITLE_TOP = 10;
/** Spostamento verso il basso delle schede, per staccarle dal titolo */
const KANBAN_CARDS_SHIFT = 14;
const KANBAN_PAD_BOTTOM = 8;

/**
 * Kanban in stile Obsidian (colori in _markdown-obsidian.scss): colonne neutre
 * tutte alte uguali e un po' più distanziate, titolo a sinistra con il numero di
 * schede a destra e viewBox ricalcolato sul contenuto.
 */
export function layoutMermaidKanbans(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(KANBAN_SELECTOR).forEach((svg) => {
    if (!svg.parentElement?.clientWidth) return;
    svg.setAttribute(KANBAN_ATTR, '');
    try {
      layoutKanban(svg);
    } catch (e) {
      console.warn('Kanban layout failed', e);
    }
  });
}

interface KanbanColumn {
  g: SVGGElement;
  rect: SVGRectElement;
  box: DOMRect;
  cards: SVGGElement[];
}

function translateOf(el: SVGGraphicsElement): { x: number; y: number } {
  const m = el.transform.baseVal.consolidate()?.matrix;
  return { x: m?.e ?? 0, y: m?.f ?? 0 };
}

function layoutKanban(svg: SVGSVGElement): void {
  const columns: KanbanColumn[] = [];
  svg.querySelectorAll<SVGGElement>('g.sections > g.cluster').forEach((g) => {
    const rect = g.querySelector<SVGRectElement>(':scope > rect');
    if (rect) columns.push({ g, rect, box: rect.getBBox(), cards: [] });
  });
  if (!columns.length) return;

  svg.querySelectorAll<SVGGElement>('g.items > g.node').forEach((card) => {
    const { x } = translateOf(card);
    columns.find((c) => x >= c.box.x && x <= c.box.x + c.box.width)?.cards.push(card);
  });

  // Fondo comune a tutte le colonne: sotto la scheda più in basso
  let bottom = -Infinity;
  columns.forEach((col, i) => {
    const dx = i * KANBAN_EXTRA_GAP;
    if (dx) col.g.setAttribute('transform', `translate(${dx}, 0)`);
    col.cards.forEach((card) => {
      const { x, y } = translateOf(card);
      card.setAttribute('transform', `translate(${x + dx}, ${y + KANBAN_CARDS_SHIFT})`);
      const body = card.querySelector<SVGRectElement>(':scope > rect');
      const b = body?.getBBox();
      if (b) bottom = Math.max(bottom, y + KANBAN_CARDS_SHIFT + b.y + b.height);
    });
  });
  if (!isFinite(bottom)) bottom = Math.max(...columns.map((c) => c.box.y + c.box.height));

  columns.forEach((col) => {
    const { box } = col;
    col.rect.setAttribute('height', String(bottom + KANBAN_PAD_BOTTOM - box.y));

    // Titolo a sinistra, conteggio delle schede a destra sulla stessa riga
    const label = col.g.querySelector<SVGGElement>(':scope > g.cluster-label');
    const fo = label?.querySelector('foreignObject');
    if (!label || !fo) return;
    const titleY = box.y + KANBAN_TITLE_TOP;
    const titleHeight = parseFloat(fo.getAttribute('height') ?? '') || 21;
    label.setAttribute('transform', `translate(${box.x + KANBAN_PAD_X}, ${titleY})`);
    // Più spazio del testo misurato da Mermaid: il titolo in grassetto è più largo
    fo.setAttribute('width', String(box.width - KANBAN_PAD_X * 2 - 24));

    const count = document.createElementNS(SVG_NS, 'text');
    count.setAttribute('class', 'kanban-count');
    count.setAttribute('x', String(box.x + box.width - KANBAN_PAD_X));
    count.setAttribute('y', String(titleY + titleHeight / 2));
    count.setAttribute('text-anchor', 'end');
    count.setAttribute('dominant-baseline', 'central');
    count.textContent = String(col.cards.length);
    col.g.appendChild(count);
  });

  const box = svg.getBBox();
  const pad = 2;
  const vbW = box.width + pad * 2;
  svg.setAttribute('viewBox', `${box.x - pad} ${box.y - pad} ${vbW} ${box.height + pad * 2}`);
  svg.setAttribute('width', '100%');
  svg.removeAttribute('height');
  svg.style.maxWidth = `${vbW}px`;
}

const VENN_ATTR = 'data-venn-layout';
const VENN_SELECTOR = `svg[aria-roledescription="venn"]:not([${VENN_ATTR}])`;
/** Distanza tra la base del titolo e i cerchi */
const VENN_TITLE_GAP = 16;

/**
 * Venn: Mermaid dà al titolo una dimensione in proporzione al diagramma, ma il suo
 * stesso CSS la forza a 32px, così il titolo esce dal bordo superiore e viene
 * tagliato. Qui il titolo (stile in _markdown-obsidian.scss) va subito sopra i
 * cerchi e il viewBox segue il contenuto reale, come nei grafici a torta.
 */
export function layoutMermaidVenns(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(VENN_SELECTOR).forEach((svg) => {
    if (!svg.parentElement?.clientWidth) return;
    svg.setAttribute(VENN_ATTR, '');
    try {
      layoutVenn(svg);
    } catch (e) {
      console.warn('Venn layout failed', e);
    }
  });
}

function layoutVenn(svg: SVGSVGElement): void {
  const content = Array.from(svg.children).find(
    (c): c is SVGGElement => c instanceof SVGGElement && !!c.querySelector('.venn-area')
  );
  if (!content) return;

  const title = svg.querySelector<SVGTextElement>(':scope > text.venn-title');
  if (title) {
    const b = content.getBBox();
    const { x, y } = translateOf(content);
    title.removeAttribute('font-size');
    title.setAttribute('dominant-baseline', 'auto');
    title.setAttribute('x', String(x + b.x + b.width / 2));
    title.setAttribute('y', String(y + b.y - VENN_TITLE_GAP));
  }

  const box = svg.getBBox();
  const vbW = box.width + PADDING * 2;
  svg.setAttribute(
    'viewBox',
    `${box.x - PADDING} ${box.y - PADDING} ${vbW} ${box.height + PADDING * 2}`
  );
  svg.setAttribute('width', '100%');
  svg.removeAttribute('height');
  svg.style.maxWidth = `${vbW}px`;
}

const XY_DOT_CLASS = 'xy-line-dot';
/** Le coppie di coordinate (x,y) dopo ogni comando M o L del tracciato */
const XY_PATH_POINT = /[ML]\s*([\d.+-]+)[,\s]+([\d.+-]+)/g;

/**
 * Pallini sui vertici delle linee dei grafici XY (stile in _markdown-obsidian.scss).
 * Va fatto qui, a ogni comparsa di un SVG: mermaid.run finisce dopo l'evento
 * `ready` di ngx-markdown, quindi farlo lì a volte non trovava ancora il grafico.
 */
export function addXyChartLineDots(host: HTMLElement): void {
  host
    .querySelectorAll<SVGGElement>('svg[aria-roledescription="xychart"] g[class^="line-plot-"]')
    .forEach((group) => {
      if (group.querySelector(`.${XY_DOT_CLASS}`)) return;
      const path = group.querySelector('path');
      const d = path?.getAttribute('d');
      if (!path || !d) return;

      const color = path.getAttribute('stroke') || 'currentColor';
      for (const [, cx, cy] of d.matchAll(XY_PATH_POINT)) {
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('cx', cx);
        circle.setAttribute('cy', cy);
        circle.setAttribute('r', '4.5');
        circle.setAttribute('class', XY_DOT_CLASS);
        circle.style.fill = color;
        circle.style.stroke = color;
        group.appendChild(circle);
      }
    });
}

const WARDLEY_EVOLVED_ATTR = 'data-wardley-evolved';
/** Distanza dell'etichetta dal centro del componente, come in Mermaid (nodeLabelOffset) */
const WARDLEY_LABEL_OFFSET = 8;

/**
 * Mappe di Wardley: con `evolve` Mermaid disegna solo la freccia tratteggiata,
 * accorciata di raggio + 2 così da fermarsi sul bordo di un componente che però
 * non disegna. Qui si aggiunge il componente evoluto (cerchio ed etichetta,
 * viola in _markdown-obsidian.scss) nel punto di arrivo.
 */
export function addWardleyEvolvedNodes(host: HTMLElement): void {
  host.querySelectorAll<SVGLineElement>('.mermaid > svg line.wardley-trend').forEach((trend) => {
    if (trend.hasAttribute(WARDLEY_EVOLVED_ATTR)) return;
    trend.setAttribute(WARDLEY_EVOLVED_ATTR, '');
    const svg = trend.ownerSVGElement;
    const nodes = svg?.querySelector('.wardley-nodes');
    if (!svg || !nodes) return;

    const num = (el: Element, name: string) => parseFloat(el.getAttribute(name) ?? '');
    const x1 = num(trend, 'x1');
    const y1 = num(trend, 'y1');
    const x2 = num(trend, 'x2');
    const y2 = num(trend, 'y2');
    if ([x1, y1, x2, y2].some(Number.isNaN)) return;

    // Il componente di partenza ha un cerchio centrato sull'inizio della freccia
    const origin = [...nodes.querySelectorAll<SVGGElement>(':scope > .wardley-node')].find((node) =>
      [...node.querySelectorAll('circle')].some(
        (c) => Math.abs(num(c, 'cx') - x1) < 0.5 && Math.abs(num(c, 'cy') - y1) < 0.5
      )
    );
    const label = origin?.querySelector('.wardley-node-label')?.textContent ?? '';
    const plain = origin?.querySelector<SVGCircleElement>('circle:not([class])');
    const radius = (plain && num(plain, 'r')) || 6;

    // Punto di arrivo: la fine della freccia prolungata di raggio + 2
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    const shorten = radius + 2;
    const cx = length ? x2 + (dx / length) * shorten : x2;
    const cy = length ? y2 + (dy / length) * shorten : y2;

    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', 'wardley-node wardley-node--evolved');
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', `${cx}`);
    circle.setAttribute('cy', `${cy}`);
    circle.setAttribute('r', `${radius}`);
    group.appendChild(circle);
    if (label) {
      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('class', 'wardley-node-label');
      text.setAttribute('x', `${cx + WARDLEY_LABEL_OFFSET}`);
      text.setAttribute('y', `${cy - WARDLEY_LABEL_OFFSET}`);
      text.textContent = label;
      group.appendChild(text);
    }
    nodes.appendChild(group);
  });
}

const C4_ATTR = 'data-c4-layout';
const C4_SELECTOR = `svg[aria-roledescription="c4"]:not([${C4_ATTR}])`;
const C4_HEAD_RADIUS = 13;
const C4_HEAD_GAP = 3;
const C4_RADIUS = 10;
const C4_LABEL_PAD_X = 5;
const C4_LABEL_PAD_Y = 2;

/**
 * Diagrammi C4 in stile Obsidian (colori in _markdown-obsidian.scss):
 * - via i colori inline di Mermaid (con !important), così valgono quelli del tema;
 * - la persona ha una "testa" piccola sopra il blocco al posto del cerchio enorme;
 * - le etichette delle relazioni hanno uno sfondo, così le linee non le attraversano;
 * - titolo centrato, subito sopra il contenuto.
 */
export function layoutMermaidC4(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(C4_SELECTOR).forEach((svg) => {
    try {
      layoutC4(svg);
    } catch (e) {
      console.warn('C4 layout failed', e);
    }
  });
}

function layoutC4(svg: SVGSVGElement): void {
  const shapes = Array.from(svg.querySelectorAll<SVGGElement>('g.c4-shape'));
  // SVG non ancora misurabile (es. anteprima nascosta): si riprova al prossimo giro
  if (!shapes.length || !shapes[0].getBBox().width) return;
  svg.setAttribute(C4_ATTR, '');

  shapes.forEach(styleC4Shape);

  const labels: C4RelLabel[] = [];
  Array.from(svg.querySelectorAll<SVGGElement>(':scope > g')).forEach((g) => {
    if (g.querySelector(':scope > rect[stroke-dasharray]')) {
      styleC4Boundary(g);
    } else if (g.querySelector(':scope > line[marker-end], :scope > path[marker-end], :scope > path[marker-start]')) {
      labels.push(...styleC4Relations(g));
    }
  });

  // Ostacoli: blocchi e titoli dei confini, già in coordinate dell'SVG
  const obstacles = [
    ...shapes.map((s) => c4ChildBox(s.parentNode as SVGGElement)),
    ...Array.from(svg.querySelectorAll<SVGTextElement>('.c4-boundary > text')).map((t) => t.getBBox()),
  ].filter((b): b is DOMRect => !!b && !!b.width);
  placeC4RelLabels(labels, obstacles);

  layoutC4Title(svg);
}

/** Testi raggruppati per riga logica: Mermaid crea un <text> per ogni riga andata a capo */
function groupTextsByY(texts: SVGTextElement[]): SVGTextElement[][] {
  const groups: SVGTextElement[][] = [];
  texts.forEach((text) => {
    const last = groups[groups.length - 1];
    if (last && last[0].getAttribute('y') === text.getAttribute('y')) {
      last.push(text);
    } else {
      groups.push([text]);
    }
  });
  return groups;
}

function styleC4Shape(g: SVGGElement): void {
  // Colori, bordi e raggi inline (con !important) lasciano il posto al CSS del tema
  g.querySelectorAll<SVGElement>('[style]').forEach((el) =>
    ['fill', 'stroke', 'color', 'rx', 'ry'].forEach((prop) => el.style.removeProperty(prop))
  );

  const head = g.querySelector<SVGCircleElement>('.label-container > circle');
  const body = g.querySelector<SVGRectElement>('rect.label-container, .label-container > rect');
  if (body) {
    body.setAttribute('rx', String(C4_RADIUS));
    body.setAttribute('ry', String(C4_RADIUS));
  }

  // Persona: Mermaid disegna una testa grande quasi quanto il blocco
  if (head && body) {
    g.classList.add('c4-person');
    head.classList.add('c4-head');
    head.setAttribute('r', String(C4_HEAD_RADIUS));
    head.setAttribute(
      'cy',
      String(parseFloat(body.getAttribute('y') ?? '0') - C4_HEAD_RADIUS - C4_HEAD_GAP)
    );
  }
}

function styleC4Boundary(g: SVGGElement): void {
  g.classList.add('c4-boundary');
  const rect = g.querySelector<SVGRectElement>(':scope > rect');
  rect?.setAttribute('rx', String(C4_RADIUS + 2));
  rect?.setAttribute('ry', String(C4_RADIUS + 2));
  const groups = groupTextsByY(Array.from(g.querySelectorAll<SVGTextElement>(':scope > text')));
  groups.forEach((group, i) =>
    group.forEach((t) => t.classList.add(i === 0 ? 'c4-boundary-title' : 'c4-boundary-type'))
  );
}

interface C4RelLabel {
  line: SVGGeometryElement | null;
  nodes: SVGGraphicsElement[];
  box: DOMRect;
}

/**
 * Linee delle relazioni e relative etichette, con uno sfondo dietro ogni etichetta.
 * Restituisce le etichette insieme alla linea a cui appartengono.
 */
function styleC4Relations(g: SVGGElement): C4RelLabel[] {
  g.classList.add('c4-rels');
  const result: C4RelLabel[] = [];
  let line: SVGGeometryElement | null = null;
  let labels: SVGTextElement[] = [];
  const flush = () => {
    if (!labels.length) return;
    labels.forEach((t) => {
      t.classList.add(t.getAttribute('font-style') === 'italic' ? 'c4-rel-tech' : 'c4-rel-label');
      t.removeAttribute('font-style');
    });
    const boxes = labels.map((t) => t.getBBox()).filter((b) => b.width && b.height);
    if (boxes.length) {
      const x = Math.min(...boxes.map((b) => b.x)) - C4_LABEL_PAD_X;
      const y = Math.min(...boxes.map((b) => b.y)) - C4_LABEL_PAD_Y;
      const width = Math.max(...boxes.map((b) => b.x + b.width)) + C4_LABEL_PAD_X - x;
      const height = Math.max(...boxes.map((b) => b.y + b.height)) + C4_LABEL_PAD_Y - y;
      const bg = document.createElementNS(SVG_NS, 'rect');
      bg.setAttribute('x', String(x));
      bg.setAttribute('y', String(y));
      bg.setAttribute('width', String(width));
      bg.setAttribute('height', String(height));
      bg.setAttribute('rx', '4');
      bg.setAttribute('class', 'c4-rel-bg');
      g.insertBefore(bg, labels[0]);
      result.push({ line, nodes: [bg, ...labels], box: new DOMRect(x, y, width, height) });
    }
    labels = [];
  };

  Array.from(g.children).forEach((child) => {
    if (child instanceof SVGTextElement) {
      labels.push(child);
    } else {
      flush();
      if (child instanceof SVGGeometryElement) line = child;
    }
  });
  flush();

  // Linee dietro ai blocchi (che le coprono dove li attraversano), etichette
  // con il loro sfondo sopra a tutto
  const svg = g.ownerSVGElement;
  const firstShape = Array.from(svg?.children ?? []).find((c) => c.querySelector('.c4-shape'));
  if (!svg || !firstShape) return result;
  const lineLayer = document.createElementNS(SVG_NS, 'g');
  lineLayer.setAttribute('class', 'c4-rels c4-rel-lines');
  Array.from(g.children)
    .filter((c) => !(c instanceof SVGTextElement) && !c.classList.contains('c4-rel-bg'))
    .forEach((child) => lineLayer.appendChild(child));
  svg.insertBefore(lineLayer, firstShape);
  return result;
}

/** Posizioni provate lungo la linea, dal centro verso gli estremi */
const C4_LABEL_STOPS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82];

function boxesOverlap(a: DOMRect, b: DOMRect, margin = 2): boolean {
  return (
    a.x < b.x + b.width + margin &&
    b.x < a.x + a.width + margin &&
    a.y < b.y + b.height + margin &&
    b.y < a.y + a.height + margin
  );
}

/**
 * Mermaid mette le etichette delle relazioni a metà linea senza guardare cosa c'è
 * sotto: se ne coprono una già piazzata, un blocco o il titolo di un confine,
 * scorrono lungo la propria linea fino al primo punto libero.
 */
function placeC4RelLabels(labels: C4RelLabel[], obstacles: DOMRect[]): void {
  const placed: DOMRect[] = [];
  labels.forEach((label) => {
    const taken = [...obstacles, ...placed];
    let box = label.box;
    if (label.line && taken.some((o) => boxesOverlap(box, o))) {
      const length = label.line.getTotalLength();
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      for (const stop of C4_LABEL_STOPS) {
        const p = label.line.getPointAtLength(length * stop);
        const candidate = new DOMRect(p.x - box.width / 2, p.y - box.height / 2, box.width, box.height);
        if (!taken.some((o) => boxesOverlap(candidate, o))) {
          const dx = candidate.x + box.width / 2 - cx;
          const dy = candidate.y + box.height / 2 - cy;
          label.nodes.forEach((n) => n.setAttribute('transform', `translate(${dx}, ${dy})`));
          box = candidate;
          break;
        }
      }
    }
    placed.push(box);
  });
}

/** Riquadro di un figlio diretto dell'SVG, compresa la sua traslazione */
function c4ChildBox(g: SVGGElement): DOMRect | null {
  const box = g.getBBox();
  if (!box.width || !box.height) return null;
  const m = g.transform.baseVal.consolidate()?.matrix;
  return m ? new DOMRect(box.x + m.e, box.y + m.f, box.width, box.height) : box;
}

/** Titolo centrato subito sopra il contenuto e viewBox ristretto in verticale */
function layoutC4Title(svg: SVGSVGElement): void {
  const title = Array.from(svg.children).find(
    (c): c is SVGTextElement => c instanceof SVGTextElement
  );
  const viewBox = svg.viewBox.baseVal;
  if (!viewBox?.width) return;

  const content = Array.from(svg.querySelectorAll<SVGGElement>(':scope > g'))
    .map(c4ChildBox)
    .filter((b): b is DOMRect => !!b);
  if (!content.length) return;
  const contentTop = Math.min(...content.map((b) => b.y));
  const contentBottom = Math.max(...content.map((b) => b.y + b.height));

  let top = contentTop - 16;
  if (title?.textContent?.trim()) {
    title.classList.add('c4-title');
    title.setAttribute('x', String(viewBox.x + viewBox.width / 2));
    title.setAttribute('text-anchor', 'middle');
    title.setAttribute('y', String(contentTop - 28));
    top = title.getBBox().y - 16;
  }
  const height = contentBottom + 16 - top;
  svg.setAttribute('viewBox', `${viewBox.x} ${top} ${viewBox.width} ${height}`);
}

const AGENT_FLOW_ATTR = 'data-agentflow-layout';

/**
 * Agent flow: il flusso più esterno ("flow ... end" che racchiude tutto) è disegnato
 * come un riquadro con bordo, che faceva sembrare il diagramma una scheda staccata
 * dalla nota. Qui i flussi non contenuti in nessun altro ricevono la classe
 * af-outer-flow, che in _markdown-obsidian.scss ne toglie la cornice (il titolo resta).
 * I flussi annidati mantengono il bordo: separano i singoli agenti.
 */
export function layoutMermaidAgentFlows(host: HTMLElement): void {
  host
    .querySelectorAll<SVGSVGElement>(`svg[aria-roledescription="agentflow"]:not([${AGENT_FLOW_ATTR}])`)
    .forEach((svg) => {
      const flows = Array.from(svg.querySelectorAll<SVGGElement>('g.flow-cluster'));
      const boxes = flows.map((f) => f.querySelector(':scope > rect')?.getBoundingClientRect());
      // SVG non ancora misurabile (es. anteprima nascosta): si riprova al prossimo giro
      if (boxes.some((b) => !b?.width)) return;
      svg.setAttribute(AGENT_FLOW_ATTR, '');

      const contains = (a: DOMRect, b: DOMRect) =>
        a.left <= b.left + 0.5 && a.top <= b.top + 0.5 && a.right >= b.right - 0.5 && a.bottom >= b.bottom - 0.5;
      flows.forEach((flow, i) => {
        const box = boxes[i]!;
        const nested = boxes.some((other, j) => j !== i && contains(other!, box) && !contains(box, other!));
        if (!nested) flow.classList.add('af-outer-flow');
      });
    });
}

const GIT_TB_ATTR = 'data-git-tb-layout';
/** Tratto di linea tratteggiata tra le etichette dei rami e il primo commit */
const GIT_TB_LEAD = 20;

/**
 * gitGraph verticali (TB): Mermaid fa partire le linee dei rami esattamente dal
 * bordo del primo commit, quindi sotto l'etichetta del ramo principale non si vede
 * il tratto iniziale (in orizzontale l'etichetta è affiancata alla linea e il
 * problema non si nota). Qui commit, frecce ed etichette dei commit scendono di
 * GIT_TB_LEAD e le linee dei rami si allungano dello stesso tratto.
 */
export function layoutMermaidVerticalGitGraphs(host: HTMLElement): void {
  host
    .querySelectorAll<SVGSVGElement>(`svg[aria-roledescription="gitGraph"]:not([${GIT_TB_ATTR}])`)
    .forEach((svg) => {
      const lines = Array.from(svg.querySelectorAll<SVGLineElement>('line.branch'));
      if (!lines.length) return;
      svg.setAttribute(GIT_TB_ATTR, '');
      const vertical = lines.every((l) => l.getAttribute('x1') === l.getAttribute('x2'));
      if (!vertical) return;

      lines.forEach((l) =>
        l.setAttribute('y2', String(parseFloat(l.getAttribute('y2') ?? '0') + GIT_TB_LEAD))
      );
      svg
        .querySelectorAll<SVGGElement>(':scope > g.commit-arrows, :scope > g.commit-bullets, :scope > g.commit-labels')
        .forEach((g) => {
          const current = g.getAttribute('transform') ?? '';
          g.setAttribute('transform', `translate(0, ${GIT_TB_LEAD}) ${current}`.trim());
        });

      const viewBox = svg.viewBox.baseVal;
      if (viewBox?.height) {
        svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height + GIT_TB_LEAD}`);
      }
    });
}
