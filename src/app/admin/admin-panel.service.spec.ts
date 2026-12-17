import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { firstValueFrom, of } from 'rxjs';
import { CnouLegAPIService, StaffRole } from '../cnou-leg-api.service';
import { NO_PERMISSION_MESSAGE } from '../server-messages';
import { SessionService } from '../session.service';
import { TranslatorService } from '../translator.service';
import { AdminPanelService } from './admin-panel.service';

describe('AdminPanelService', () => {
  let navigate: ReturnType<typeof vi.fn>;
  let snackOpen: ReturnType<typeof vi.fn>;
  let session: { role: StaffRole | null; refresh: ReturnType<typeof vi.fn> };
  let panel: AdminPanelService;
  let translator: TranslatorService;

  beforeEach(() => {
    navigate = vi.fn();
    snackOpen = vi.fn();
    session = { role: 'moderator', refresh: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: session },
        { provide: Router, useValue: { navigateByUrl: navigate } },
        { provide: MatSnackBar, useValue: { open: snackOpen } },
        // Indirizzo delle foto: il metodo vero, sull'indirizzo finto
        { provide: CnouLegAPIService, useValue: { apiUrl: 'https://api.test', profilePicUrl: CnouLegAPIService.prototype.profilePicUrl } },
      ],
    });
    panel = TestBed.inject(AdminPanelService);
    translator = TestBed.inject(TranslatorService);
  });

  const error = (status: number, message?: string) =>
    new HttpErrorResponse({ status, error: message ? { status, error: message } : null });

  describe('gerarchia dei ruoli', () => {
    it('un moderatore può agire solo sugli utenti normali', () => {
      session.role = 'moderator';
      expect(panel.outranks('user')).toBe(true);
      expect(panel.outranks('moderator')).toBe(false);
      expect(panel.outranks('admin')).toBe(false);
    });

    it('l\'amministratore può agire su utenti e moderatori', () => {
      session.role = 'admin';
      expect(panel.outranks('user')).toBe(true);
      expect(panel.outranks('moderator')).toBe(true);
      expect(panel.outranks('admin')).toBe(false);
    });

    it('senza ruolo non si agisce su nessuno', () => {
      session.role = null;
      expect(panel.outranks('user')).toBe(false);
    });
  });

  it('avatarUrl punta alla foto sul server o a quella predefinita', () => {
    expect(panel.avatarUrl('foto.webp')).toBe('https://api.test/profile_pics/foto.webp');
    expect(panel.avatarUrl('')).toBe('assets/default.svg');
  });

  it('una foto che non si carica lascia il posto alla sagoma, una volta sola', () => {
    const img = document.createElement('img');
    img.src = 'https://api.test/profile_pics/vecchia.webp';
    panel.avatarFallback({ target: img } as unknown as Event);
    expect(img.src.endsWith('assets/default.svg')).toBe(true);
    const fallback = img.src;
    panel.avatarFallback({ target: img } as unknown as Event);
    expect(img.src).toBe(fallback);
  });

  describe('errori delle azioni', () => {
    it('404: il contenuto non esiste più', async () => {
      const outcome = await firstValueFrom(panel.actionError(error(404, 'Content not found.')));
      expect(outcome).toEqual({ kind: 'gone', message: translator.t('reportTargetGone') });
    });

    it('password errata: messaggio nel dialog, segnato come password sbagliata', async () => {
      const outcome = await firstValueFrom(panel.actionError(error(403, 'Wrong password.')));
      expect(outcome).toEqual({ kind: 'message', message: translator.t('wrongPassword'), wrongPassword: true });
    });

    it('403 di gerarchia: messaggio nel dialog, senza rileggere il ruolo', async () => {
      const outcome = await firstValueFrom(
        panel.actionError(error(403, 'You can only moderate users with a lower role.'))
      );
      expect(outcome).toEqual({ kind: 'message', message: translator.t('srvLowerRoleOnly'), wrongPassword: false });
      expect(session.refresh).not.toHaveBeenCalled();
    });

    it('ruolo revocato: esce dal pannello e torna alla home', async () => {
      session.refresh.mockReturnValue(of('user'));
      const outcome = await firstValueFrom(panel.actionError(error(403, NO_PERMISSION_MESSAGE)));
      expect(outcome).toEqual({ kind: 'left' });
      expect(navigate).toHaveBeenCalledWith('/', { replaceUrl: true });
      expect(snackOpen).toHaveBeenCalled();
    });

    it('permesso negato ma ancora nello staff: resta e mostra il messaggio', async () => {
      session.refresh.mockReturnValue(of('moderator'));
      const outcome = await firstValueFrom(panel.actionError(error(403, NO_PERMISSION_MESSAGE)));
      expect(outcome.kind).toBe('message');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('sessione scaduta: va al login', async () => {
      const outcome = await firstValueFrom(panel.actionError(error(401)));
      expect(outcome).toEqual({ kind: 'left' });
      expect(navigate).toHaveBeenCalledWith('/login', { replaceUrl: true });
    });

    it('gli altri errori li segnala l\'intercettore', async () => {
      expect(await firstValueFrom(panel.actionError(error(500)))).toEqual({ kind: 'other' });
      expect(await firstValueFrom(panel.actionError(error(0)))).toEqual({ kind: 'other' });
    });
  });
});
