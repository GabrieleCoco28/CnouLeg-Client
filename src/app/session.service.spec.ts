import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { CnouLegAPIService } from './cnou-leg-api.service';
import { SessionService } from './session.service';

describe('SessionService', () => {
  let api: { auth: ReturnType<typeof vi.fn>; logout: ReturnType<typeof vi.fn> };

  function create(): SessionService {
    TestBed.configureTestingModule({ providers: [{ provide: CnouLegAPIService, useValue: api }] });
    return TestBed.inject(SessionService);
  }

  beforeEach(() => {
    api = { auth: vi.fn(), logout: vi.fn() };
  });

  afterEach(() => localStorage.clear());

  it('senza token non chiede niente al server e non c\'è ruolo', async () => {
    const session = create();
    expect(await firstValueFrom(session.refresh())).toBeNull();
    expect(api.auth).not.toHaveBeenCalled();
    expect(await firstValueFrom(session.isStaff$)).toBe(false);
  });

  it('legge il ruolo dal server', async () => {
    localStorage.setItem('access_token', 'token');
    api.auth.mockReturnValue(of({ id: 'a', role: 'moderator' }));
    const session = create();
    expect(session.role).toBe('moderator');
    expect(await firstValueFrom(session.isStaff$)).toBe(true);
  });

  it('un utente normale non vede il pannello', async () => {
    localStorage.setItem('access_token', 'token');
    api.auth.mockReturnValue(of({ id: 'a', role: 'user' }));
    const session = create();
    expect(await firstValueFrom(session.isStaff$)).toBe(false);
  });

  it('una risposta senza ruolo vale come utente normale', () => {
    localStorage.setItem('access_token', 'token');
    api.auth.mockReturnValue(of({ id: 'a' }));
    expect(create().role).toBe('user');
  });

  it('con un token non valido non c\'è ruolo', () => {
    localStorage.setItem('access_token', 'scaduto');
    api.auth.mockReturnValue(throwError(() => new Error('401')));
    expect(create().role).toBeNull();
  });

  it('il logout toglie il ruolo', () => {
    localStorage.setItem('access_token', 'token');
    api.auth.mockReturnValue(of({ id: 'a', role: 'admin' }));
    const session = create();
    const router = {} as never;
    session.logout(router);
    expect(session.role).toBeNull();
    expect(api.logout).toHaveBeenCalledWith(router);
  });
});
