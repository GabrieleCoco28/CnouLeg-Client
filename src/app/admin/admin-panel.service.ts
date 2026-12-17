import { Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable, map, of } from 'rxjs';
import { isAuthError, isPermissionDenied } from '../api-error.interceptor';
import { CnouLegAPIService, DEFAULT_AVATAR_URL, StaffRole } from '../cnou-leg-api.service';
import { NO_PERMISSION_MESSAGE, WRONG_PASSWORD_MESSAGE, serverError, serverErrorText } from '../server-messages';
import { SessionService } from '../session.service';
import { TranslatorService } from '../translator.service';

/** Come va gestito l'errore di un'azione del pannello */
export type ActionErrorOutcome =
  /** Messaggio da mostrare nel dialog, che resta aperto */
  | { kind: 'message'; message: string; wrongPassword?: boolean }
  /** Il contenuto non esiste più (404): la pagina lo toglie */
  | { kind: 'gone'; message: string }
  /** Ruolo revocato o sessione scaduta: si è già usciti dal pannello */
  | { kind: 'left' }
  /** Errore generico, già segnalato dall'intercettore */
  | { kind: 'other' };

/** Ordine dei ruoli, per confrontarli */
const ROLE_RANK: Record<StaffRole, number> = { user: 0, moderator: 1, admin: 2 };

/**
 * Regole comuni alle pagine del pannello: errori delle letture e delle azioni,
 * ruolo revocato, gerarchia dei ruoli, indirizzi degli avatar.
 */
@Injectable({ providedIn: 'root' })
export class AdminPanelService {
  private readonly api = inject(CnouLegAPIService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly translator = inject(TranslatorService);

  get role(): StaffRole | null {
    return this.session.role;
  }

  get isAdmin(): boolean {
    return this.session.role === 'admin';
  }

  /** L'utente in sessione ha un ruolo più alto di questo (regola del server per bloccare) */
  outranks(role: StaffRole): boolean {
    return ROLE_RANK[this.session.role ?? 'user'] > ROLE_RANK[role];
  }

  avatarUrl(profilePic: string | null | undefined): string {
    return this.api.profilePicUrl(profilePic);
  }

  /**
   * Immagine che non si carica (es. 404 su una foto cambiata dopo che la
   * pagina era aperta): al suo posto la sagoma, una volta sola.
   */
  avatarFallback(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (!img.src.endsWith(DEFAULT_AVATAR_URL)) img.src = DEFAULT_AVATAR_URL;
  }

  /** Messaggio del server, tradotto se noto */
  errorText(err: unknown): string {
    return serverErrorText(this.translator, err);
  }

  /**
   * Errore di una lettura. Ruolo revocato: si esce dal pannello. Senza sessione
   * valida si va al login. Gli altri errori gestiti (400, 403, 404, 409, 429)
   * in uno snackbar; i restanti li segnala l'intercettore.
   */
  readError(err: unknown): void {
    if (isAuthError(err)) {
      this.toLogin();
      return;
    }
    this.checkRevoked(err).subscribe((outcome) => {
      if (outcome === 'staff') this.snack(this.errorText(err));
    });
  }

  /**
   * Errore di un'azione. 400, 409, 429 e i 403 di gerarchia o password: il
   * messaggio nel dialog. 404: il contenuto non c'è più. 403 "permesso negato"
   * con il ruolo revocato: si esce dal pannello.
   */
  actionError(err: unknown): Observable<ActionErrorOutcome> {
    if (isAuthError(err)) {
      this.toLogin();
      return of({ kind: 'left' });
    }
    const status = (err as HttpErrorResponse | null)?.status;
    if (status === 404) return of({ kind: 'gone', message: this.errorText(err) });
    if (![400, 403, 409, 429].includes(status ?? 0)) return of({ kind: 'other' });
    return this.checkRevoked(err).pipe(
      map((outcome): ActionErrorOutcome => outcome === 'left'
        ? { kind: 'left' }
        : { kind: 'message', message: this.errorText(err), wrongPassword: serverError(err) === WRONG_PASSWORD_MESSAGE })
    );
  }

  /**
   * Un 403 "You do not have permission to do this." vuol dire ruolo
   * insufficiente: si rilegge il ruolo (aggiornando role$). Se non è più
   * nello staff si esce dal pannello; se lo è ancora (pagina solo per
   * l'amministratore) l'errore resta da mostrare.
   */
  private checkRevoked(err: unknown): Observable<'left' | 'staff'> {
    if (!isPermissionDenied(err) || serverError(err) !== NO_PERMISSION_MESSAGE) return of('staff');
    return this.session.refresh().pipe(
      map((role) => {
        if (role === null) {
          this.toLogin();
          return 'left';
        }
        if (role === 'user') {
          this.leavePanel();
          return 'left';
        }
        return 'staff';
      })
    );
  }

  /** Ruolo revocato: messaggio e ritorno alla home */
  leavePanel(): void {
    this.snack(this.translator.t('panelAccessRevoked'), 6000);
    this.router.navigateByUrl('/', { replaceUrl: true });
  }

  notify(key: string, replacements: Record<string, string | number> = {}): void {
    let text = this.translator.t(key);
    for (const [name, value] of Object.entries(replacements)) text = text.replace(`{${name}}`, String(value));
    this.snack(text);
  }

  private snack(text: string, duration = 4000): void {
    this.snackBar.open(text, undefined, { duration });
  }

  private toLogin(): void {
    this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
