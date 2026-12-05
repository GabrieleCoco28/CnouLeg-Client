/**
 * Sistemazioni dei diagrammi Mermaid 10.x dopo il rendering.
 *
 * Grafici a torta: Mermaid posiziona la legenda a 216px fissi dal centro della torta e usa come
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
 * foglie delle mindmap. Restituisce una funzione di cleanup.
 */
export function observeMermaidDiagrams(host: HTMLElement): () => void {
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      layoutMermaidPies(host);
      // Prima della resa fluida, che legge le dimensioni finali di questi diagrammi
      layoutMermaidTimelines(host);
      layoutMermaidC4(host);
      layoutMermaidVerticalGitGraphs(host);
      layoutMermaidFluidDiagrams(host);
      layoutMermaidMindmapLeaves(host);
    });
  };

  const observer = new MutationObserver(schedule);
  observer.observe(host, { childList: true, subtree: true });
  schedule();

  return () => observer.disconnect();
}

/**
 * Diagrammi che Mermaid disegna a larghezza fissa in pixel, con la frazione della
 * larghezza naturale fino a cui possono restringersi prima che il contenitore scorra.
 */
const FLUID_DIAGRAMS: Record<string, number> = {
  sequence: 0.65,
  timeline: 0.6,
  gitGraph: 0.65,
  c4: 0.7,
};
/**
 * Flowchart (tutte le direzioni): stessa logica. Mermaid li adatta al contenitore
 * senza limiti e su telefono il testo dei nodi diventava illeggibile; sotto
 * questa frazione (testo a circa 11-12px) il contenitore scorre.
 */
const FLOWCHART_MIN_SCALE = 0.8;
const FLUID_ATTR = 'data-fluid-layout';
const FLUID_SELECTOR = [
  ...Object.keys(FLUID_DIAGRAMS).map(
    (type) => `svg[aria-roledescription="${type}"]:not([${FLUID_ATTR}])`
  ),
  // "flowchart-v2" con il renderer predefinito, "flowchart" con quello legacy
  `svg[aria-roledescription^="flowchart"]:not([${FLUID_ATTR}])`,
].join(', ');

/**
 * Rende fluidi i diagrammi a larghezza fissa (sequenza, timeline, git graph) e i
 * flowchart: occupano al massimo la loro larghezza naturale, si
 * restringono con lo schermo fino alla frazione minima indicata e solo oltre il
 * contenitore inizia a scorrere orizzontalmente.
 */
export function layoutMermaidFluidDiagrams(host: HTMLElement): void {
  host.querySelectorAll<SVGSVGElement>(FLUID_SELECTOR).forEach((svg) => {
    const type = svg.getAttribute('aria-roledescription') ?? '';
    // La timeline va resa fluida solo dopo essere stata compattata
    if (type === 'timeline' && !svg.hasAttribute(TIMELINE_ATTR)) return;
    const minScale = type.startsWith('flowchart')
      ? FLOWCHART_MIN_SCALE
      : FLUID_DIAGRAMS[type];
    const widthAttr = svg.getAttribute('width') ?? '';
    // Con useMaxWidth Mermaid mette width="100%" e la larghezza vera nel viewBox
    const natural = widthAttr.endsWith('%')
      ? svg.viewBox.baseVal?.width ?? 0
      : parseFloat(widthAttr) || svg.viewBox.baseVal?.width || 0;
    if (!natural || !minScale) return;

    svg.setAttribute(FLUID_ATTR, '');
    svg.removeAttribute('height');
    svg.style.width = '100%';
    svg.style.maxWidth = `${natural}px`;
    svg.style.minWidth = `${Math.round(natural * minScale)}px`;
  });
}

const LEAF_SELECTOR = 'svg[aria-roledescription="mindmap"] path.node-no-border';
const LEAF_RADIUS = 8;

/**
 * Nelle mindmap Mermaid disegna le foglie (nodi senza forma) con un tracciato
 * arrotondato solo in alto. Qui viene sostituito da un rettangolo con tutti gli
 * angoli arrotondati, stilizzato in _markdown-obsidian.scss (classe leaf-box).
 */
export function layoutMermaidMindmapLeaves(host: HTMLElement): void {
  host.querySelectorAll<SVGPathElement>(LEAF_SELECTOR).forEach((path) => {
    const box = path.getBBox();
    // SVG non ancora misurabile (es. anteprima nascosta): si riprova al prossimo giro
    if (!box.width || !box.height) return;

    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(box.x));
    rect.setAttribute('y', String(box.y));
    rect.setAttribute('width', String(box.width));
    rect.setAttribute('height', String(box.height));
    rect.setAttribute('rx', String(LEAF_RADIUS));
    rect.setAttribute('ry', String(LEAF_RADIUS));
    rect.setAttribute('class', 'node-bkg leaf-box');
    path.replaceWith(rect);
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

const C4_ATTR = 'data-c4-layout';
const C4_SELECTOR = `svg[aria-roledescription="c4"]:not([${C4_ATTR}])`;
/** Spazio liberato in cima al blocco della persona togliendo l'icona */
const C4_PERSON_ICON_SPACE = 44;
const C4_HEAD_RADIUS = 13;
const C4_RADIUS = 10;
const C4_LABEL_PAD_X = 5;
const C4_LABEL_PAD_Y = 2;

/**
 * Diagrammi C4 in stile Obsidian (colori in _markdown-obsidian.scss):
 * - ogni blocco riceve classi per tipo (persona, esterno, database) e per riga
 *   di testo (stereotipo, nome, tecnologia, descrizione);
 * - stereotipi come «container» invece di <<container>> compresso;
 * - la persona ha una "testa" sopra il blocco al posto dell'icona;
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
  const shapes = Array.from(svg.querySelectorAll<SVGGElement>(':scope > g.person-man'));
  // SVG non ancora misurabile (es. anteprima nascosta): si riprova al prossimo giro
  if (!shapes.length || !shapes[0].getBBox().width) return;
  svg.setAttribute(C4_ATTR, '');

  shapes.forEach(styleC4Shape);

  Array.from(svg.querySelectorAll<SVGGElement>(':scope > g')).forEach((g) => {
    if (g.querySelector(':scope > rect[stroke-dasharray]')) {
      styleC4Boundary(g);
    } else if (g.querySelector(':scope > line[marker-end], :scope > path[marker-end], :scope > path[marker-start]')) {
      styleC4Relations(g);
    }
  });

  layoutC4Title(svg, shapes);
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
  const texts = Array.from(g.querySelectorAll<SVGTextElement>(':scope > text'));
  const stereo = texts.find((t) => t.hasAttribute('textLength'));
  const type = stereo?.textContent?.replace(/[<>«»]/g, '').trim() ?? '';
  const body = g.querySelector<SVGGraphicsElement>(':scope > rect, :scope > path');
  if (!stereo || !body) return;

  g.classList.add('c4-shape');
  if (type.startsWith('external_')) g.classList.add('c4-external');
  if (type.includes('person')) g.classList.add('c4-person');
  if (/_db$/.test(type)) g.classList.add('c4-db');
  if (/_queue$/.test(type)) g.classList.add('c4-queue');

  const box = body.getBBox();
  const centerX = box.x + box.width / 2;

  // «tipo» centrato, senza la compressione di textLength
  stereo.textContent = `«${type.replace(/_/g, ' ')}»`;
  ['textLength', 'lengthAdjust', 'font-style', 'font-size', 'font-family'].forEach((a) =>
    stereo.removeAttribute(a)
  );
  stereo.setAttribute('x', String(centerX));
  stereo.setAttribute('text-anchor', 'middle');
  stereo.classList.add('c4-stereo');

  // Nome, tecnologia (in corsivo per Mermaid) e descrizione
  const groups = groupTextsByY(texts.filter((t) => t !== stereo));
  groups.forEach((group, i) => {
    const italic = group[0].getAttribute('font-style') === 'italic';
    const cls = i === 0 ? 'c4-name' : italic ? 'c4-tech' : 'c4-descr';
    group.forEach((t) => {
      t.classList.add(cls);
      t.removeAttribute('font-style');
    });
  });

  if (body instanceof SVGRectElement) {
    body.setAttribute('rx', String(C4_RADIUS));
    body.setAttribute('ry', String(C4_RADIUS));
  }

  // Persona: niente icona, il blocco parte più in basso e sopra c'è la "testa"
  const icon = g.querySelector(':scope > image');
  if (g.classList.contains('c4-person') && icon && body instanceof SVGRectElement) {
    icon.remove();
    const top = box.y + C4_PERSON_ICON_SPACE;
    body.setAttribute('y', String(top));
    body.setAttribute('height', String(box.height - C4_PERSON_ICON_SPACE));
    stereo.setAttribute('y', String(parseFloat(stereo.getAttribute('y') ?? '0') + C4_PERSON_ICON_SPACE));

    const head = document.createElementNS(SVG_NS, 'circle');
    head.setAttribute('cx', String(centerX));
    head.setAttribute('cy', String(top - C4_HEAD_RADIUS - 3));
    head.setAttribute('r', String(C4_HEAD_RADIUS));
    head.setAttribute('class', 'c4-head');
    g.insertBefore(head, body);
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

/** Linee delle relazioni e relative etichette, con uno sfondo dietro ogni etichetta */
function styleC4Relations(g: SVGGElement): void {
  g.classList.add('c4-rels');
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
      const bg = document.createElementNS(SVG_NS, 'rect');
      bg.setAttribute('x', String(x));
      bg.setAttribute('y', String(y));
      bg.setAttribute('width', String(Math.max(...boxes.map((b) => b.x + b.width)) + C4_LABEL_PAD_X - x));
      bg.setAttribute('height', String(Math.max(...boxes.map((b) => b.y + b.height)) + C4_LABEL_PAD_Y - y));
      bg.setAttribute('rx', '4');
      bg.setAttribute('class', 'c4-rel-bg');
      g.insertBefore(bg, labels[0]);
    }
    labels = [];
  };

  Array.from(g.children).forEach((child) => {
    if (child instanceof SVGTextElement) {
      labels.push(child);
    } else {
      flush();
    }
  });
  flush();

  // Linee dietro ai blocchi (che le coprono dove li attraversano), etichette
  // con il loro sfondo sopra a tutto
  const svg = g.ownerSVGElement;
  const firstShape = svg?.querySelector(':scope > g.person-man');
  if (!svg || !firstShape) return;
  const lineLayer = document.createElementNS(SVG_NS, 'g');
  lineLayer.setAttribute('class', 'c4-rels c4-rel-lines');
  Array.from(g.children)
    .filter((c) => !(c instanceof SVGTextElement) && !c.classList.contains('c4-rel-bg'))
    .forEach((line) => lineLayer.appendChild(line));
  svg.insertBefore(lineLayer, firstShape);
}

/** Titolo centrato subito sopra il contenuto e viewBox ristretto in verticale */
function layoutC4Title(svg: SVGSVGElement, shapes: SVGGElement[]): void {
  const title = Array.from(svg.children).find(
    (c): c is SVGTextElement => c instanceof SVGTextElement
  );
  const viewBox = svg.viewBox.baseVal;
  if (!viewBox?.width) return;

  const content = Array.from(svg.querySelectorAll<SVGGElement>(':scope > g'))
    .map((g) => g.getBBox())
    .filter((b) => b.width && b.height);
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
