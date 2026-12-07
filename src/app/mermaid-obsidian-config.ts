import { MermaidAPI } from 'ngx-markdown';
import {
  TREEVIEW_EXTENSION_ICONS,
  TREEVIEW_FILENAME_ICONS,
  TREEVIEW_ICON_PACK_NAME,
} from './treeview-icons/icon-map';

/*
 * Configurazione Mermaid che riproduce l'aspetto dei diagrammi di Obsidian,
 * in versione chiara e scura. Condivisa tra la pagina della nota e l'anteprima
 * dell'editor. Le regole CSS complementari sono in _markdown-obsidian.scss e
 * le variabili --mm-* per tema in styles.scss.
 */

export type MermaidTheme = 'light' | 'dark';

/**
 * Larghezza massima del testo nei blocchi dei diagrammi, oltre la quale va a capo.
 * È la stessa che Mermaid usa già per i nodi delle mindmap (maxNodeWidth).
 */
export const DIAGRAM_LABEL_MAX_WIDTH = 200;

/*
 * CSS inserito nell'SVG prima del disegno, quindi vale già quando Mermaid misura
 * le etichette (il testo a capo lo gestisce Mermaid stesso con wrappingWidth).
 */
const LABEL_WRAP_CSS = `
  /* Mindmap: il peso del testo deve valere già quando Mermaid misura le etichette,
     altrimenti il testo in pagina è più largo del blocco e l'ultima lettera viene tagliata */
  .mindmap-node foreignObject span {
    font-weight: 500;
  }
  .section-root foreignObject span,
  .section--1 foreignObject span {
    font-weight: 600;
  }
`;

interface Palette {
  /** Colori nell'ordine usato per serie, rami e sezioni */
  colors: string[];
  accent: string;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  muted: string;
  line: string;
  /** Testo sopra i colori pieni della palette */
  onColor: string;
  actorLine: string;
  signal: string;
  noteBg: string;
  noteBorder: string;
  activation: string;
  activeTask: string;
  doneBorder: string;
  grid: string;
  /** Grigi per le fette del grafico a torta oltre l'ottava */
  extraGrays: string[];
}

const PALETTES: Record<MermaidTheme, Palette> = {
  dark: {
    colors: ['#027aff', '#e9973f', '#44cf6e', '#fb464c', '#a882ff', '#53dfdd', '#e0de71', '#fa99cd'],
    accent: '#8a5cf5',
    bg: '#1e1e1e',
    surface: '#2a2a2a',
    surfaceAlt: '#242424',
    border: '#454545',
    text: '#dadada',
    muted: '#b3b3b3',
    line: '#a3a3a3',
    onColor: '#1e1e1e',
    actorLine: '#555555',
    signal: '#bfbfbf',
    noteBg: '#2f2e22',
    noteBorder: '#6b6a3a',
    activation: '#333333',
    activeTask: '#352a5a',
    doneBorder: '#5a5a5a',
    grid: '#3a3a3a',
    extraGrays: ['#8a8a8a', '#666666', '#bfbfbf', '#4a4a4a'],
  },
  light: {
    colors: ['#086ddd', '#ec7500', '#08b94e', '#e93147', '#7852ee', '#00bfbc', '#e0ac00', '#d53984'],
    accent: '#8a5cf5',
    bg: '#ffffff',
    surface: '#f6f6f6',
    surfaceAlt: '#fafafa',
    border: '#d0d0d0',
    text: '#222222',
    muted: '#5c5c5c',
    line: '#6e6e6e',
    onColor: '#1a1a1a',
    actorLine: '#c4c4c4',
    signal: '#555555',
    noteBg: '#fff8d9',
    noteBorder: '#e5d27a',
    activation: '#ececec',
    activeTask: '#e8e0fd',
    doneBorder: '#bdbdbd',
    grid: '#e4e4e4',
    // Abbastanza scuri da staccarsi dallo sfondo bianco
    extraGrays: ['#8a8a8a', '#a6a6a6', '#6e6e6e', '#b8b8b8'],
  },
};


const FONT =
  'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif';

/** Tipi di elemento C4: ognuno ha le sue impostazioni di carattere in Mermaid */
const C4_TYPES = ['person', 'system', 'container', 'component'].flatMap((base) =>
  ['', 'external_'].flatMap((ext) =>
    (base === 'person' ? [''] : ['', '_db', '_queue']).map((kind) => `${ext}${base}${kind}`)
  )
);

/**
 * C4: il carattere del tema anche per le misure, così il testo va a capo dove
 * serve (il wrap è l'opzione globale, vedi sotto). Colori e forme sono in
 * _markdown-obsidian.scss e mermaid-pie-layout.ts.
 */
const C4_CONFIG = {
  ...Object.fromEntries(
    [...C4_TYPES, 'boundary', 'message'].map((type) => [`${type}FontFamily`, FONT])
  ),
};

/** git0..git7, pie1..pie8, cScale1..cScale8 ecc. a partire dalla palette */
const indexed = (prefix: string, offset: number, values: string[]) =>
  Object.fromEntries(values.map((v, i) => [`${prefix}${i + offset}`, v]));

/** Tema attuale dell'app, letto dalla classe del body (vedi gli header) */
export function currentMermaidTheme(): MermaidTheme {
  return document.body.classList.contains('light-theme') ? 'light' : 'dark';
}

/**
 * Richiama `callback` con il nuovo tema ogni volta che l'utente lo cambia.
 * Restituisce una funzione di cleanup.
 */
export function observeMermaidTheme(callback: (theme: MermaidTheme) => void): () => void {
  let theme = currentMermaidTheme();
  const observer = new MutationObserver(() => {
    const next = currentMermaidTheme();
    if (next === theme) return;
    theme = next;
    callback(next);
  });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

export function getObsidianMermaidOptions(
  theme: MermaidTheme = currentMermaidTheme()
): MermaidAPI.MermaidConfig {
  const p = PALETTES[theme];
  const [blue, orange, green, red, purple, cyan, yellow, pink] = p.colors;
  const dark = theme === 'dark';
  registerTreeViewIcons();

  return {
    theme: dark ? 'dark' : 'default',
    // Mermaid 12 usa per default il layout ELK e l'aspetto "neo": si mantengono
    // dagre e l'aspetto classico, gli stessi di Obsidian e dei ritocchi di questo progetto
    layout: 'dagre',
    look: 'classic',
    // Etichette HTML (testo a capo, formattazione): in Mermaid 12 l'opzione è globale
    htmlLabels: true,
    themeCSS: LABEL_WRAP_CSS,
    // Testo a capo in sequenza e C4. Va messo qui e non in c4.wrap: Mermaid legge
    // c4.wrap solo dopo aver analizzato il sorgente, quindi non avrebbe effetto
    wrap: true,
    securityLevel: 'strict',
    fontFamily: FONT,
    themeVariables: {
      darkMode: dark,
      fontFamily: FONT,
      fontSize: '14px',
      background: p.bg,

      primaryColor: p.surface,
      primaryTextColor: p.text,
      primaryBorderColor: p.border,
      secondaryColor: p.surfaceAlt,
      secondaryTextColor: p.text,
      secondaryBorderColor: p.border,
      tertiaryColor: p.surfaceAlt,
      tertiaryTextColor: p.text,
      tertiaryBorderColor: p.border,
      mainBkg: p.surface,
      nodeBorder: p.border,
      nodeTextColor: p.text,
      textColor: p.text,
      lineColor: p.line,
      clusterBkg: dark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.025)',
      clusterBorder: p.border,
      titleColor: p.text,
      edgeLabelBackground: p.bg,

      /* Sequence Diagram */
      actorBkg: p.surface,
      actorBorder: p.border,
      actorTextColor: p.text,
      actorLineColor: p.actorLine,
      signalColor: p.signal,
      signalTextColor: p.text,
      labelBoxBkgColor: p.surface,
      labelBoxBorderColor: p.border,
      labelTextColor: p.text,
      loopTextColor: p.muted,
      noteBkgColor: p.noteBg,
      noteBorderColor: p.noteBorder,
      noteTextColor: p.text,
      activationBkgColor: p.activation,
      activationBorderColor: p.border,
      // Numeri dentro i cerchi colorati con signalColor
      sequenceNumberColor: dark ? p.onColor : '#ffffff',

      /* ER Diagram */
      attributeBackgroundColorOdd: p.surfaceAlt,
      attributeBackgroundColorEven: p.surface,

      /* Gantt */
      taskBkgColor: p.accent,
      taskBorderColor: p.accent,
      taskTextColor: p.onColor,
      // Mermaid lo usa (con !important) per i testi di attività attive/completate/critiche
      // e per quelli fuori dalla barra, che stanno su sfondo neutro
      taskTextDarkColor: p.text,
      taskTextLightColor: p.text,
      taskTextOutsideColor: p.muted,
      taskTextClickableColor: purple,
      activeTaskBkgColor: p.activeTask,
      activeTaskBorderColor: p.accent,
      doneTaskBkgColor: p.surface,
      doneTaskBorderColor: p.doneBorder,
      critBkgColor: red,
      critBorderColor: red,
      gridColor: p.grid,
      todayLineColor: red,
      sectionBkgColor: p.surface,
      sectionBkgColor2: p.surface,
      altSectionBkgColor: p.bg,
      excludeBkgColor: p.surfaceAlt,

      /* Git Graph */
      ...indexed('git', 0, p.colors),
      ...indexed('gitBranchLabel', 0, Array(8).fill(p.onColor)),
      ...indexed('gitInv', 0, Array(8).fill(p.bg)),
      commitLabelColor: p.muted,
      commitLabelBackground: p.bg,
      tagLabelColor: p.text,
      tagLabelBackground: p.surface,
      tagLabelBorder: p.border,

      /* Pie Chart */
      ...indexed('pie', 1, p.colors),
      ...indexed('pie', 9, p.extraGrays),
      pieOpacity: '1',
      pieStrokeColor: p.bg,
      pieStrokeWidth: '1px',
      pieOuterStrokeWidth: '0px',
      pieTitleTextSize: '16px',
      pieTitleTextColor: p.text,
      pieSectionTextSize: '13px',
      pieSectionTextColor: p.onColor,
      pieLegendTextSize: '14px',
      pieLegendTextColor: p.text,

      /* Mindmap & Timeline (cScale0 = nodo radice) */
      // Mai quasi-bianco: in timeline e mindmap è anche il colore della prima sezione
    cScale0: dark ? p.surface : '#e4e4e4',
      cScaleLabel0: p.text,
      ...indexed('cScale', 1, p.colors),
      ...indexed('cScaleLabel', 1, Array(8).fill(p.text)),

      /* XY Chart */
      xyChart: {
        backgroundColor: p.bg,
        titleColor: p.text,
        xAxisLabelColor: p.muted,
        xAxisTitleColor: p.text,
        xAxisTickColor: p.border,
        xAxisLineColor: p.border,
        yAxisLabelColor: p.muted,
        yAxisTitleColor: p.text,
        yAxisTickColor: p.border,
        yAxisLineColor: p.border,
        plotColorPalette: [blue, orange, green, red, purple, cyan, yellow, pink].join(', '),
      },
    },
    flowchart: {
      curve: 'basis',
      // Mermaid 12 usa padding * 2 come margine orizzontale e padding come verticale
      // (la 10 usava padding in totale): con 8 i blocchi restano compatti come prima
      padding: 8,
      // Mermaid 12 impone 120px di larghezza minima: blocchi larghi quanto il testo
      minNodeWidth: 0,
      useMaxWidth: true,
      // Testo delle "markdown strings" (`"`testo`"`): stesso limite delle altre etichette
      wrappingWidth: DIAGRAM_LABEL_MAX_WIDTH,
      // minNodeWidth è nuovo in Mermaid 12: i tipi di ngx-markdown non lo conoscono ancora
    } as MermaidAPI.MermaidConfig['flowchart'],
    mindmap: {
      maxNodeWidth: DIAGRAM_LABEL_MAX_WIDTH,
    },
    sequence: {
      // Messaggi, note e partecipanti lunghi vanno a capo invece di allargare il diagramma
      wrap: true,
      diagramMarginX: 25,
      diagramMarginY: 20,
      bottomMarginAdj: 20,
      actorMargin: 50,
      messageMargin: 36,
      mirrorActors: true,
      useMaxWidth: false,
    },
    gantt: {
      // Larghezza logica fissa: su schermi stretti il diagramma scorre
      // orizzontalmente invece di essere schiacciato
      useWidth: 860,
      useMaxWidth: true,
      barHeight: 24,
      barGap: 6,
      fontSize: 12,
      sectionFontSize: 12,
      leftPadding: 90,
    },
    gitGraph: {
      rotateCommitLabel: true,
    },
    c4: C4_CONFIG as MermaidAPI.MermaidConfig['c4'],
    // Di serie radar e Venn sono larghi 600 e 800px: più piccoli, come la torta (la
    // legenda del radar va accanto o sotto, vedi mermaid-pie-layout.ts). Le
    // tipizzazioni di ngx-markdown non conoscono ancora queste opzioni
    ...({
      radar: { width: 380, height: 380 },
      venn: { width: 600, height: 480 },
      // Alberi dei file: di serie Mermaid non mostra icone. Con showIcons ogni file
      // ha l'icona della sua estensione (o del suo nome, es. package.json) dal
      // pacchetto registrato in registerTreeViewIcons; cartelle e file sconosciuti
      // usano le icone generiche di Mermaid
      treeView: {
        showIcons: true,
        defaultIconPack: TREEVIEW_ICON_PACK_NAME,
        extensionIcons: TREEVIEW_EXTENSION_ICONS,
        filenameIcons: TREEVIEW_FILENAME_ICONS,
      },
    } as object),
  };
}

declare const mermaid:
  | {
      run: (options?: unknown) => Promise<void>;
      registerIconPacks?: (packs: { name: string; loader: () => Promise<unknown> }[]) => void;
    }
  | undefined;

let treeViewIconsRegistered = false;

/**
 * Registra in Mermaid il pacchetto di icone dei treeView. Il pacchetto
 * (~160 KB) viene scaricato solo la prima volta che un treeView lo usa.
 */
function registerTreeViewIcons(): void {
  if (treeViewIconsRegistered || typeof mermaid === 'undefined' || !mermaid.registerIconPacks) return;
  treeViewIconsRegistered = true;
  mermaid.registerIconPacks([
    {
      name: TREEVIEW_ICON_PACK_NAME,
      loader: () => import('./treeview-icons/icon-pack').then((m) => m.TREEVIEW_ICON_PACK),
    },
  ]);
}

/** Larghezza di schermo usata per disporre i C4, uguale su ogni dispositivo */
const C4_LAYOUT_SCREEN_WIDTH = 1920;
let mermaidRunsInProgress = 0;
/** In attesa che Mermaid finisca tutti i diagrammi (whenMermaidIdle) */
const idleWaiters: (() => void)[] = [];

/**
 * Si risolve quando Mermaid ha finito di disegnare tutti i diagrammi chiesti
 * finora, anche se qualcuno è fallito. ngx-markdown non attende mermaid.run, ma lo
 * avvia prima di emettere `ready`: da lì in poi questa promessa copre i diagrammi
 * di quel rendering.
 */
export function whenMermaidIdle(): Promise<void> {
  if (mermaidRunsInProgress === 0) return Promise.resolve();
  return new Promise((resolve) => idleWaiters.push(resolve));
}

/**
 * Mermaid dispone gli elementi dei C4 entro screen.availWidth: su un telefono
 * (circa 400px) finiva un blocco per riga, con linee sovrapposte e testo schiacciato.
 * Durante mermaid.run lo schermo risulta largo C4_LAYOUT_SCREEN_WIDTH, così il C4
 * ha la stessa disposizione del desktop e su telefono si rimpicciolisce fino al
 * minimo e poi scorre, come gli altri diagrammi. Conta anche i rendering in corso,
 * per whenMermaidIdle.
 */
export function patchMermaidC4Layout(): void {
  if (typeof mermaid === 'undefined' || typeof screen === 'undefined') return;
  const m = mermaid as { run: (options?: unknown) => Promise<void>; __c4LayoutPatched?: boolean };
  if (m.__c4LayoutPatched) return;
  m.__c4LayoutPatched = true;

  const run = m.run.bind(m);
  m.run = async (options?: unknown) => {
    if (mermaidRunsInProgress++ === 0) {
      Object.defineProperty(screen, 'availWidth', {
        configurable: true,
        get: () => C4_LAYOUT_SCREEN_WIDTH,
      });
    }
    try {
      return await run(options);
    } finally {
      // Torna il valore reale (la proprietà di Screen.prototype)
      if (--mermaidRunsInProgress === 0) {
        delete (screen as unknown as Record<string, unknown>)['availWidth'];
        for (const resolve of idleWaiters.splice(0)) resolve();
      }
    }
  };
}
