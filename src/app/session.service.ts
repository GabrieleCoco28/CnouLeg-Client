import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, catchError, map, of, tap } from 'rxjs';
import { CnouLegAPIService, StaffRole } from './cnou-leg-api.service';

/**
 * Ruolo nello staff dell'utente collegato, per mostrare o nascondere le voci
 * del pannello di moderazione. null senza sessione. Si aggiorna all'avvio, dopo
 * il login e al logout, e quando il pannello scopre che il ruolo è cambiato.
 * Serve solo all'interfaccia: i permessi li controlla il server.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(CnouLegAPIService);
  private readonly roleSubject = new BehaviorSubject<StaffRole | null>(null);

  readonly role$ = this.roleSubject.asObservable();
  /** Moderatore o amministratore: vede la voce "Pannello" */
  readonly isStaff$ = this.role$.pipe(map((role) => role !== null && role !== 'user'));

  constructor() {
    this.refresh().subscribe();
  }

  get role(): StaffRole | null {
    return this.roleSubject.value;
  }

  /** Rilegge il ruolo dal server; senza sessione valida diventa null */
  refresh(): Observable<StaffRole | null> {
    if (!localStorage.getItem('access_token')) {
      this.roleSubject.next(null);
      return of(null);
    }
    return this.api.auth().pipe(
      map((session) => session.role ?? 'user'),
      catchError(() => of(null)),
      tap((role) => this.roleSubject.next(role))
    );
  }

  /** Esce: niente più ruolo, poi la pagina di accesso */
  logout(router: Router): void {
    this.roleSubject.next(null);
    this.api.logout(router);
  }
}
