import { HTTP_INTERCEPTORS, HttpClient, HttpContext, HttpErrorResponse, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  ApiErrorInterceptor,
  HANDLED_ERRORS,
  REQUEST_TIMEOUT,
  errorMessageKey,
  isAuthError,
  isPermissionDenied,
} from './api-error.interceptor';
import { TranslatorService } from './translator.service';

const URL = 'https://api.test/api/qualcosa';
const AUTH = { Authorization: 'Bearer token' };

describe('ApiErrorInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let translator: TranslatorService;
  let snackOpen: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    snackOpen = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: ApiErrorInterceptor, multi: true },
        { provide: MatSnackBar, useValue: { open: snackOpen } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    translator = TestBed.inject(TranslatorService);
    localStorage.setItem('access_token', 'token');
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  /** Esegue la richiesta e restituisce l'errore ricevuto */
  function request(
    respond: (req: ReturnType<HttpTestingController['expectOne']>) => void,
    options: { headers?: Record<string, string>; context?: HttpContext } = {}
  ): HttpErrorResponse | undefined {
    let error: HttpErrorResponse | undefined;
    http.get(URL, options).subscribe({ error: (e) => (error = e) });
    respond(backend.expectOne(URL));
    return error;
  }

  const lastSnack = () => snackOpen.mock.calls.at(-1)?.[0];

  it('trasforma una risposta 200 con { status >= 400 } in un errore', () => {
    const error = request((req) => req.flush({ status: 502, error: 'Gemini non risponde' }));
    expect(error?.status).toBe(502);
    expect(lastSnack()).toBe(translator.t('errorServiceUnavailable'));
  });

  it('con un 401 cancella il token: la sessione è scaduta', () => {
    request((req) => req.flush(null, { status: 401, statusText: 'Unauthorized' }), { headers: AUTH });
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(lastSnack()).toBe(translator.t('errorSessionExpired'));
  });

  it('un 403 con { error } è un permesso negato: il token resta', () => {
    request(
      (req) => req.flush({ status: 403, error: 'You do not have permission to do this.' }, { status: 403, statusText: 'Forbidden' }),
      { headers: AUTH }
    );
    expect(localStorage.getItem('access_token')).toBe('token');
    expect(lastSnack()).toBe(translator.t('errorForbidden'));
  });

  it('un 403 senza corpo è un token non valido: il token viene cancellato', () => {
    request((req) => req.flush('Forbidden', { status: 403, statusText: 'Forbidden' }), { headers: AUTH });
    expect(localStorage.getItem('access_token')).toBeNull();
  });

  it('il 401 del login non è una sessione scaduta', () => {
    let error: HttpErrorResponse | undefined;
    http.post('https://api.test/api/login', {}, { headers: AUTH }).subscribe({ error: (e) => (error = e) });
    backend.expectOne('https://api.test/api/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(error?.status).toBe(401);
    expect(localStorage.getItem('access_token')).toBe('token');
  });

  it('mostra il messaggio del server tradotto, se lo conosce', () => {
    request((req) =>
      req.flush({ status: 400, error: 'Invalid birthdate: it cannot be in the future.' }, { status: 400, statusText: 'Bad Request' })
    );
    expect(lastSnack()).toBe(translator.t('birthInFuture'));
  });

  it('non mostra niente per gli errori che la chiamata gestisce da sé', () => {
    const error = request((req) => req.flush(null, { status: 404, statusText: 'Not Found' }), {
      context: new HttpContext().set(HANDLED_ERRORS, [404]),
    });
    expect(error?.status).toBe(404);
    expect(snackOpen).not.toHaveBeenCalled();
  });

  it('una richiesta che non risponde diventa un errore con status 0', async () => {
    let error: HttpErrorResponse | undefined;
    http.get(URL, { context: new HttpContext().set(REQUEST_TIMEOUT, 10) }).subscribe({ error: (e) => (error = e) });
    const pending = backend.expectOne(URL);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(error?.status).toBe(0);
    expect(pending.cancelled).toBe(true);
    expect(lastSnack()).toBe(translator.t('errorTimeout'));
  });
});

describe('classificazione degli errori', () => {
  const error = (status: number, body: unknown = null) => new HttpErrorResponse({ status, error: body });

  it('errorMessageKey sceglie il messaggio in base allo status', () => {
    expect(errorMessageKey(new HttpErrorResponse({ status: 0, error: 'timeout' }))).toBe('errorTimeout');
    expect(errorMessageKey(error(0))).toBe('errorNetwork');
    expect(errorMessageKey(error(400))).toBe('errorBadRequest');
    expect(errorMessageKey(error(403, { error: 'no' }))).toBe('errorForbidden');
    expect(errorMessageKey(error(403))).toBe('errorSessionExpired');
    expect(errorMessageKey(error(409))).toBe('errorConflict');
    expect(errorMessageKey(error(429))).toBe('errorTooManyRequests');
    expect(errorMessageKey(error(503))).toBe('errorServiceUnavailable');
    expect(errorMessageKey(error(500))).toBe('errorServer');
  });

  it('distingue la sessione non valida dal permesso negato', () => {
    expect(isAuthError(error(401))).toBe(true);
    expect(isAuthError(error(403))).toBe(true);
    expect(isAuthError(error(403, { error: 'no' }))).toBe(false);
    expect(isPermissionDenied(error(403, { error: 'no' }))).toBe(true);
    expect(isPermissionDenied(error(404, { error: 'no' }))).toBe(false);
  });
});
