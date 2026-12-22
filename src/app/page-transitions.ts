import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, ViewTransitionInfo } from '@angular/router';
import { NavigationHistoryService } from './navigation-history.service';

/** Classi su <html> lette da styles.scss per scegliere l'animazione */
const BACK_CLASS = 'page-back';
const FADE_CLASS = 'page-fade';

/** Transizione in corso: le classi le toglie solo lei, non una interrotta prima */
let current: ViewTransition | undefined;

const leafOf = (snapshot: ActivatedRouteSnapshot): ActivatedRouteSnapshot => {
  while (snapshot.firstChild) snapshot = snapshot.firstChild;
  return snapshot;
};

/** Rotte che mostrano un componente, dalla radice alla pagina */
const componentRoutesOf = (snapshot: ActivatedRouteSnapshot) =>
  leafOf(snapshot)
    .pathFromRoot.filter((s) => s.routeConfig?.component)
    .map((s) => s.routeConfig);

/**
 * Sceglie la transizione tra due pagine (View Transitions del browser, avviate
 * dal router). Lo stile delle animazioni è in styles.scss.
 * - Avanti: la nuova pagina entra da destra. Indietro (tasto o freccia
 *   dell'header, che usano la cronologia): entra da sinistra.
 * - Tra pagine dentro lo stesso contenitore (le sezioni del pannello admin):
 *   solo dissolvenza, così header e menu del contenitore restano fermi.
 * - Nessuna animazione se la pagina resta la stessa (ricerca mentre si digita,
 *   cambio di filtri, altro profilo, apertura e chiusura del visualizzatore) o
 *   se il sistema chiede meno animazioni.
 */
export function choosePageTransition({ transition, from, to }: ViewTransitionInfo): void {
  const router = inject(Router);
  const navigationHistory = inject(NavigationHistoryService);
  const root = document.documentElement;

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion || leafOf(from).routeConfig === leafOf(to).routeConfig) {
    transition.skipTransition();
    return;
  }

  // Un componente in comune sopra la pagina (es. AdminShellComponent) resta a schermo
  const fromRoutes = componentRoutesOf(from);
  const sameShell = componentRoutesOf(to).some(
    (config, i) => i < fromRoutes.length - 1 && config === fromRoutes[i]
  );
  const back =
    router.currentNavigation()?.trigger === 'popstate' && navigationHistory.isPopstateBack();

  root.classList.toggle(FADE_CLASS, sameShell);
  root.classList.toggle(BACK_CLASS, back);
  current = transition;
  const cleanup = () => {
    if (current === transition) root.classList.remove(FADE_CLASS, BACK_CLASS);
  };
  transition.finished.then(cleanup, cleanup);
}
