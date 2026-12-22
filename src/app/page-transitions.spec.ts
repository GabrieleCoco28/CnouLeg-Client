import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Route, Router, ViewTransitionInfo, provideRouter } from '@angular/router';
import { NavigationHistoryService } from './navigation-history.service';
import { choosePageTransition } from './page-transitions';

class Page {}
class Shell {}

/** Catena radice -> ... -> pagina, con le sole proprietà lette da page-transitions.ts */
function snapshot(...configs: (Route | null)[]): ActivatedRouteSnapshot {
  const chain = configs.map((routeConfig) => ({ routeConfig }) as unknown as ActivatedRouteSnapshot);
  chain.forEach((s, i) => {
    Object.assign(s, { firstChild: chain[i + 1] ?? null, pathFromRoot: chain.slice(0, i + 1) });
  });
  return chain[0];
}

describe('choosePageTransition', () => {
  const search: Route = { path: '', component: Page };
  const note: Route = { path: ':id', component: Page };
  const admin: Route = { path: 'admin' };
  const shell: Route = { path: '', component: Shell };
  const reports: Route = { path: 'reports', component: Page };
  const users: Route = { path: 'users', component: Page };

  let trigger: string;
  let goingBack: boolean;
  let resolveFinished: () => void;
  let transition: { skipTransition: ReturnType<typeof vi.fn>; finished: Promise<void> };
  const classes = () => document.documentElement.className;

  function run(from: ActivatedRouteSnapshot, to: ActivatedRouteSnapshot): void {
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { currentNavigation: () => ({ trigger }) } },
        { provide: NavigationHistoryService, useValue: { isPopstateBack: () => goingBack } },
      ],
    });
    TestBed.runInInjectionContext(() =>
      choosePageTransition({ transition, from, to } as unknown as ViewTransitionInfo)
    );
  }

  beforeEach(() => {
    trigger = 'imperative';
    goingBack = false;
    transition = {
      skipTransition: vi.fn(),
      finished: new Promise<void>((resolve) => (resolveFinished = resolve)),
    };
  });

  afterEach(() => (document.documentElement.className = ''));

  it('andando avanti anima, senza classi', () => {
    run(snapshot(null, search), snapshot(null, null, note));
    expect(transition.skipTransition).not.toHaveBeenCalled();
    expect(classes()).toBe('');
  });

  it('con il tasto indietro usa page-back e la toglie a fine animazione', async () => {
    trigger = 'popstate';
    goingBack = true;
    run(snapshot(null, null, note), snapshot(null, search));
    expect(classes()).toBe('page-back');
    resolveFinished();
    await transition.finished;
    await Promise.resolve();
    expect(classes()).toBe('');
  });

  it('con il tasto avanti del browser non usa page-back', () => {
    trigger = 'popstate';
    goingBack = false;
    run(snapshot(null, search), snapshot(null, null, note));
    expect(classes()).toBe('');
  });

  it('salta la transizione se la pagina resta la stessa (es. ricerca mentre si digita)', () => {
    run(snapshot(null, search), snapshot(null, search));
    expect(transition.skipTransition).toHaveBeenCalled();
    expect(classes()).toBe('');
  });

  it('tra sezioni del pannello admin usa solo la dissolvenza', () => {
    run(snapshot(null, admin, shell, reports), snapshot(null, admin, shell, users));
    expect(transition.skipTransition).not.toHaveBeenCalled();
    expect(classes()).toBe('page-fade');
  });

  it('uscendo dal pannello admin torna allo scorrimento', () => {
    run(snapshot(null, admin, shell, reports), snapshot(null, search));
    expect(classes()).toBe('');
  });
});

describe('NavigationHistoryService.isPopstateBack', () => {
  let service: NavigationHistoryService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    service = TestBed.inject(NavigationHistoryService);
    (service as unknown as { trail: string[] }).trail = ['/', '/note/1', '/user/2'];
  });

  afterEach(() => history.replaceState(null, ''));

  it('è indietro se la voce di arrivo ha una cronologia più corta', () => {
    history.replaceState({ cnoulegTrail: ['/', '/note/1'] }, '');
    expect(service.isPopstateBack()).toBe(true);
  });

  it('è avanti se la voce di arrivo ha una cronologia più lunga', () => {
    history.replaceState({ cnoulegTrail: ['/', '/note/1', '/user/2', '/note/3'] }, '');
    expect(service.isPopstateBack()).toBe(false);
  });

  it('senza cronologia salvata nella voce considera la navigazione un ritorno', () => {
    history.replaceState(null, '');
    expect(service.isPopstateBack()).toBe(true);
  });
});
