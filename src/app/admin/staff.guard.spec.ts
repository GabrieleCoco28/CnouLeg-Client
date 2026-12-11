import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CanMatchFn, Router } from '@angular/router';
import { Observable, firstValueFrom, of } from 'rxjs';
import { StaffRole } from '../cnou-leg-api.service';
import { SessionService } from '../session.service';
import { adminGuard, staffGuard } from './staff.guard';

describe('guardie del pannello', () => {
  let snackOpen: ReturnType<typeof vi.fn>;

  /** Router finto: createUrlTree restituisce il percorso, per confrontarlo facilmente */
  function setup(role: StaffRole | null, currentUrl = '/') {
    snackOpen = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: { role, refresh: () => of(role) } },
        { provide: Router, useValue: { url: currentUrl, createUrlTree: (commands: string[]) => commands.join('') } },
        { provide: MatSnackBar, useValue: { open: snackOpen } },
      ],
    });
  }

  /** Le guardie non usano gli argomenti di canMatch */
  const call = (guard: CanMatchFn) =>
    TestBed.runInInjectionContext(() => (guard as (...args: unknown[]) => unknown)());
  const runStaffGuard = () => firstValueFrom(call(staffGuard) as Observable<unknown>);
  const runAdminGuard = () => call(adminGuard);

  it('senza sessione manda al login', async () => {
    setup(null);
    expect(await runStaffGuard()).toBe('/login');
  });

  it('un utente normale torna alla home senza messaggi', async () => {
    setup('user');
    expect(await runStaffGuard()).toBe('/');
    expect(snackOpen).not.toHaveBeenCalled();
  });

  it('se il ruolo è stato revocato mentre era nel pannello, lo dice', async () => {
    setup('user', '/admin/reports');
    expect(await runStaffGuard()).toBe('/');
    expect(snackOpen).toHaveBeenCalledTimes(1);
  });

  it('moderatori e amministratore entrano', async () => {
    setup('moderator');
    expect(await runStaffGuard()).toBe(true);
    TestBed.resetTestingModule();
    setup('admin');
    expect(await runStaffGuard()).toBe(true);
  });

  it('il registro è solo per l\'amministratore', () => {
    setup('admin');
    expect(runAdminGuard()).toBe(true);
    TestBed.resetTestingModule();
    setup('moderator');
    expect(runAdminGuard()).toBe('/admin/reports');
  });
});
