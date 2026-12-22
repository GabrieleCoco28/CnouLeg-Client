import { Injectable } from '@angular/core';
import { Location } from '@angular/common';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/** Chiave in history.state con gli URL visitati nell'app fino alla voce corrente */
const TRAIL_KEY = 'cnoulegTrail';
const MAX_TRAIL = 50;

/** Pagine del flusso di accesso: una volta concluso non ha senso tornarci */
const AUTH_PATHS = ['/login', '/register', '/registrationDone'];

const pathOf = (url: string) => url.split(/[?#]/)[0] || '/';

/**
 * Tiene traccia della cronologia interna all'app (salvata in history.state,
 * quindi sopravvive a reload e tasti Avanti/Indietro) per poter:
 * - tornare indietro senza uscire dal sito se la pagina è stata aperta da un link;
 * - uscire dal flusso login/registrazione tornando alla pagina di partenza;
 * - sostituire la pagina corrente (es. editor -> nota) senza lasciarla nella cronologia.
 */
@Injectable({ providedIn: 'root' })
export class NavigationHistoryService {
  private trail: string[] = [];
  private pending?: { popstate: boolean; replace: boolean; skip: boolean };

  constructor(private router: Router, private location: Location) {
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationStart) {
        const extras = this.router.getCurrentNavigation()?.extras;
        this.pending = {
          popstate: e.navigationTrigger === 'popstate',
          replace: !!extras?.replaceUrl,
          skip: !!extras?.skipLocationChange,
        };
      } else if (e instanceof NavigationEnd) {
        this.commit(e.urlAfterRedirects);
      }
    });
  }

  /** C'è una pagina dell'app prima di questa? */
  get canGoBack(): boolean {
    return this.trail.length > 1;
  }

  /**
   * Durante una navigazione Avanti/Indietro del browser (prima che finisca):
   * true se si sta tornando indietro. La voce di arrivo ha già la sua cronologia
   * in history.state, più corta di quella attuale se è una pagina precedente.
   */
  isPopstateBack(): boolean {
    const target: unknown = history.state?.[TRAIL_KEY];
    return !Array.isArray(target) || target.length <= this.trail.length;
  }

  /** Indietro nella cronologia, oppure alla pagina di riserva se si è entrati da qui */
  back(fallback = '/'): void {
    if (this.canGoBack) {
      this.location.back();
    } else {
      this.router.navigateByUrl(fallback, { replaceUrl: true });
    }
  }

  /**
   * Fine del flusso di accesso (login/registrazione riusciti): torna all'ultima
   * pagina visitata prima di login/registrazione, saltandole tutte.
   */
  leaveAuthFlow(fallback = '/'): void {
    const current = this.trail.length - 1;
    for (let i = current - 1; i >= 0; i--) {
      if (!AUTH_PATHS.includes(pathOf(this.trail[i]))) {
        history.go(i - current);
        return;
      }
    }
    this.router.navigateByUrl(fallback, { replaceUrl: true });
  }

  /**
   * Va a `url` togliendo dalla cronologia la pagina corrente: se la pagina
   * precedente è già `url` ci si torna, altrimenti la si sostituisce.
   */
  leaveTo(url: string): void {
    const previous = this.trail[this.trail.length - 2];
    if (previous !== undefined && pathOf(previous) === pathOf(url)) {
      this.location.back();
    } else {
      this.router.navigateByUrl(url, { replaceUrl: true });
    }
  }

  private commit(url: string): void {
    const pending = this.pending;
    this.pending = undefined;
    if (pending?.skip) return;

    const stored: unknown = history.state?.[TRAIL_KEY];
    const storedTrail =
      Array.isArray(stored) && stored[stored.length - 1] === url ? (stored as string[]) : null;

    if (pending?.popstate || this.trail.length === 0) {
      // Avanti/Indietro o primo caricamento (anche dopo un reload): si riprende
      // la cronologia salvata nella voce, se c'è
      this.trail = storedTrail ?? [url];
    } else if (pending?.replace) {
      this.trail = [...this.trail.slice(0, -1), url];
    } else {
      this.trail = [...this.trail, url].slice(-MAX_TRAIL);
    }

    history.replaceState({ ...(history.state ?? {}), [TRAIL_KEY]: this.trail }, '');
  }
}
