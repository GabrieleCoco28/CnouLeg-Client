import { icons } from '@mermaid-js/plugin-icons';
import { MermaidAPI } from 'ngx-markdown';

/*
 * Configurazione dei diagrammi Mermaid, condivisa tra la pagina della nota e
 * l'anteprima dell'editor: Mermaid così com'è, con il suo tema "default" nel
 * tema chiaro dell'app e "dark" in quello scuro, più il suo plugin delle icone.
 */

export type MermaidTheme = 'light' | 'dark';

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

export function getMermaidOptions(theme: MermaidTheme = currentMermaidTheme()): MermaidAPI.MermaidConfig {
  return {
    theme: theme === 'dark' ? 'dark' : 'default',
    // I diagrammi li disegna ngx-markdown quando la nota è nella pagina
    startOnLoad: false,
    securityLevel: 'strict',
  };
}

/**
 * Pacchetti di icone Iconify con i nomi usati nella documentazione di Mermaid:
 * `fa:fa-car`, `::icon(mdi:fire)`, `A@{ icon: "logos:aws" }`, nei treeView
 * `defaultIconPack: material-icon-theme` o `icon(logos:react)`. Ognuno viene
 * scaricato solo la prima volta che un diagramma lo usa.
 */
const ICON_PACKS: { name: string; loader: () => Promise<unknown> }[] = [
  { name: 'material-icon-theme', loader: () => import('@iconify-json/material-icon-theme').then((m) => m.icons) },
  { name: 'logos', loader: () => import('@iconify-json/logos').then((m) => m.icons) },
  { name: 'fa', loader: () => import('@iconify-json/fa6-solid').then((m) => m.icons) },
  { name: 'fab', loader: () => import('@iconify-json/fa6-brands').then((m) => m.icons) },
  { name: 'mdi', loader: () => import('@iconify-json/mdi').then((m) => m.icons) },
];

declare const mermaid:
  | {
      initialize: (config: object) => void;
      run: (options?: object) => Promise<void>;
      registerPlugins: (plugins: readonly unknown[]) => Promise<void>;
      registerIconPacks: (packs: { name: string; loader: () => Promise<unknown> }[]) => void;
    }
  | undefined;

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
 * Prepara Mermaid (script globale, vedi angular.json) all'avvio dell'app:
 * - registra il plugin ufficiale delle icone, che il bundle globale di Mermaid 13
 *   non contiene, e i pacchetti di ICON_PACKS;
 * - avvolge mermaid.run per contare i rendering in corso (whenMermaidIdle) e
 *   farli partire solo dopo la registrazione del plugin.
 */
export function setupMermaid(): void {
  if (typeof mermaid === 'undefined') return;
  const m = mermaid as NonNullable<typeof mermaid> & { __cnoulegSetup?: boolean };
  if (m.__cnoulegSetup) return;
  m.__cnoulegSetup = true;

  // Il bundle globale disegnerebbe da solo i .mermaid al caricamento della pagina
  m.initialize({ startOnLoad: false });
  const pluginsReady = m.registerPlugins([icons]).catch((e) => console.warn('Mermaid icons plugin', e));
  m.registerIconPacks(ICON_PACKS);

  const run = m.run.bind(m);
  m.run = async (options?: object) => {
    mermaidRunsInProgress++;
    try {
      await pluginsReady;
      // Un diagramma sbagliato mostra l'errore al suo posto. Senza suppressErrors
      // run() rifiuterebbe, e ngx-markdown, che non lo attende, lascerebbe un
      // errore non gestito in console
      return await run({ ...options, suppressErrors: true });
    } finally {
      if (--mermaidRunsInProgress === 0) {
        for (const resolve of idleWaiters.splice(0)) resolve();
      }
    }
  };
}
