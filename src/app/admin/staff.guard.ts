import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { map } from 'rxjs';
import { SessionService } from '../session.service';
import { TranslatorService } from '../translator.service';

/**
 * Il pannello si carica solo per moderatori e amministratore; gli altri tornano
 * alla home, chi non ha una sessione va al login. Il ruolo si rilegge dal server
 * a ogni navigazione nel pannello (e aggiorna la voce "Pannello" dei menu): se è
 * stato revocato mentre si era dentro, lo si dice. Serve solo all'interfaccia:
 * la protezione vera è sul server, che controlla il ruolo a ogni richiesta.
 */
export const staffGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const snackBar = inject(MatSnackBar);
  const translator = inject(TranslatorService);
  const wasInPanel = router.url.startsWith('/admin');
  return session.refresh().pipe(
    map((role) => {
      if (role === null) return router.createUrlTree(['/login']);
      if (role !== 'user') return true;
      if (wasInPanel) snackBar.open(translator.t('panelAccessRevoked'), undefined, { duration: 6000 });
      return router.createUrlTree(['/']);
    })
  );
};

/** Pagine del pannello riservate all'amministratore (registro): gli altri vanno alla coda */
export const adminGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  return session.role === 'admin' || router.createUrlTree(['/admin/reports']);
};
