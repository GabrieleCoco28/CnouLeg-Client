import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatIconModule } from '@angular/material/icon';
import { StaffRole } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { StaffBadgeComponent } from './staff-badge.component';

describe('StaffBadgeComponent', () => {
  let fixture: ComponentFixture<StaffBadgeComponent>;
  let translator: TranslatorService;

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [StaffBadgeComponent], imports: [MatIconModule] });
    fixture = TestBed.createComponent(StaffBadgeComponent);
    translator = TestBed.inject(TranslatorService);
  });

  function render(role: StaffRole | null | undefined): HTMLElement | null {
    fixture.componentRef.setInput('role', role);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.staff-badge');
  }

  it('mostra il ruolo del moderatore', () => {
    const badge = render('moderator');
    expect(badge?.classList).toContain('is-moderator');
    expect(badge?.textContent).toContain(translator.t('staffRole_moderator'));
  });

  it('mostra il ruolo dell\'amministratore', () => {
    const badge = render('admin');
    expect(badge?.classList).toContain('is-admin');
    expect(badge?.getAttribute('title')).toBe(translator.t('staffRole_admin'));
  });

  it('non mostra niente per gli utenti normali o senza ruolo', () => {
    expect(render('user')).toBeNull();
    expect(render(undefined)).toBeNull();
    expect(render(null)).toBeNull();
  });
});
