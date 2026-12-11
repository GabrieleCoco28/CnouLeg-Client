import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable, TimeoutError, throwError } from 'rxjs';
import { catchError, map, timeout } from 'rxjs/operators';
import { TranslatorService } from './translator.service';
import { serverMessageKey } from './server-messages';

/** Timeout di default: il server a volte non risponde affatto (vedi errori-api.md, casi ⚠️) */
export const DEFAULT_TIMEOUT_MS = 30_000;
/** Conversioni con Gemini (/api/gemini, PDF in /api/convert): possono durare decine di secondi */
export const AI_TIMEOUT_MS = 4 * 60_000;
/** Upload di note e avatar: i video possono essere grandi */
export const UPLOAD_TIMEOUT_MS = 10 * 60_000;

/** Timeout della richiesta, in millisecondi */
export const REQUEST_TIMEOUT = new HttpContextToken<number>(() => DEFAULT_TIMEOUT_MS);

/**
 * Codici di errore che il chiamante gestisce da sé, senza il messaggio
 * generico dell'intercettore (`true` = tutti). Lo status 0 indica un errore
 * di rete o un timeout.
 */
export const HANDLED_ERRORS = new HttpContextToken<number[] | true>(() => []);

/**
 * Normalizza gli errori dell'API e mostra un messaggio per quelli che la
 * chiamata non gestisce da sé:
 * - timeout su ogni richiesta, convertito in un errore con status 0;
 * - risposte HTTP 200 con `{ status >= 400, error }` nel corpo (Gemini)
 *   trasformate in errori con quello status;
 * - con un token non più valido (401/403) il token viene cancellato, così
 *   l'app torna allo stato "non loggato". Un 403 con `{ error }` nel corpo è
 *   invece un permesso negato (es. eliminare il commento di un altro): la
 *   sessione resta valida.
 */
@Injectable()
export class ApiErrorInterceptor implements HttpInterceptor {
  constructor(
    private snackBar: MatSnackBar,
    private translator: TranslatorService
  ) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      // "each": il primo evento (richiesta inviata) arriva subito, conta l'attesa della risposta
      timeout({ each: request.context.get(REQUEST_TIMEOUT) }),
      map((event) => {
        if (event instanceof HttpResponse) {
          const body = event.body as { status?: unknown } | null;
          if (typeof body?.status === 'number' && body.status >= 400) {
            throw new HttpErrorResponse({
              status: body.status,
              statusText: 'Error',
              error: body,
              headers: event.headers,
              url: event.url ?? request.url,
            });
          }
        }
        return event;
      }),
      catchError((err: unknown) => {
        const error =
          err instanceof TimeoutError
            ? new HttpErrorResponse({ status: 0, statusText: 'Timeout', error: 'timeout', url: request.url })
            : err;
        if (error instanceof HttpErrorResponse) this.report(request, error);
        return throwError(() => error);
      })
    );
  }

  private report(request: HttpRequest<unknown>, error: HttpErrorResponse): void {
    const hadToken = request.headers.has('Authorization');
    const sessionExpired =
      hadToken && isAuthError(error) && !request.url.endsWith('/api/login');
    if (sessionExpired) localStorage.removeItem('access_token');

    const handled = request.context.get(HANDLED_ERRORS);
    if (handled === true || handled.includes(error.status)) return;

    // Un messaggio del server tradotto (es. data di nascita nel futuro) dice più di quello generico dello status
    const key = sessionExpired
      ? 'errorSessionExpired'
      : serverMessageKey(error) ?? errorMessageKey(error);
    this.snackBar.open(this.translator.t(key), undefined, { duration: 5000 });
  }
}

/** Chiave del messaggio da mostrare per un errore dell'API */
export function errorMessageKey(error: HttpErrorResponse): string {
  switch (error.status) {
    case 0:
      return error.error === 'timeout' ? 'errorTimeout' : 'errorNetwork';
    case 400:
      return 'errorBadRequest';
    case 401:
      return 'errorLoginRequired';
    case 403:
      return isPermissionDenied(error) ? 'errorForbidden' : 'errorSessionExpired';
    case 404:
      return 'errorNotFound';
    case 409:
      return 'errorConflict';
    case 422:
      return 'errorUnreadableFile';
    case 429:
      return 'errorTooManyRequests';
    case 502:
    case 503:
    case 504:
      return 'errorServiceUnavailable';
    default:
      return 'errorServer';
  }
}

/** true se l'errore chiede di accedere di nuovo (token mancante, scaduto o non valido) */
export function isAuthError(error: unknown): boolean {
  const status = (error as HttpErrorResponse | null)?.status;
  return status === 401 || (status === 403 && !isPermissionDenied(error));
}

/**
 * 403 per un permesso mancante, con il token valido: il server lo manda con
 * `{ status, error }` nel corpo, mentre per un token non valido risponde solo "Forbidden"
 */
export function isPermissionDenied(error: unknown): boolean {
  const response = error as HttpErrorResponse | null;
  return response?.status === 403 && typeof response.error?.error === 'string';
}
