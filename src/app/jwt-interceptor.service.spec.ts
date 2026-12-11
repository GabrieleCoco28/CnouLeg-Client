import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { JwtInterceptorService } from './jwt-interceptor.service';

describe('JwtInterceptorService', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: JwtInterceptorService, multi: true },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  it('aggiunge il token alle richieste quando c\'è una sessione', () => {
    localStorage.setItem('access_token', 'abc.def.ghi');
    http.get('/api/auth').subscribe();
    const req = backend.expectOne('/api/auth');
    expect(req.request.headers.get('Authorization')).toBe('Bearer abc.def.ghi');
    req.flush({});
  });

  it('senza sessione la richiesta parte senza token', () => {
    http.get('/api/notes').subscribe();
    const req = backend.expectOne('/api/notes');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });
});
