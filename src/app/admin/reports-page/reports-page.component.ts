import { Component, ChangeDetectionStrategy, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import {
  AdminStats,
  CnouLegAPIService,
  REPORT_REASONS,
  ReportGroup,
  ReportReason,
  ReportTarget,
} from '../../cnou-leg-api.service';
import { TranslatorService } from '../../translator.service';
import { AdminPanelService } from '../admin-panel.service';
import { ModerationActionsService } from '../moderation-actions.service';
import { ModerationResult } from '../moderation-dialog/moderation-dialog.component';

const TYPES: ReportTarget[] = ['note', 'comment', 'user'];
/** Segnalazioni mostrate subito in una card; le altre con "Mostra tutte" */
const VISIBLE_REPORTS = 3;

/**
 * Pagina iniziale del pannello: statistiche e coda delle segnalazioni aperte,
 * una card per contenuto. Tipo e pagina stanno nell'indirizzo (?type=&page=).
 * Snapshot, dettagli e motivi sono testo degli utenti: solo interpolazione.
 */
@Component({
  selector: 'app-reports-page',
  templateUrl: './reports-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ReportsPageComponent implements OnInit {
  private readonly api = inject(CnouLegAPIService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly translator = inject(TranslatorService);
  readonly panel = inject(AdminPanelService);
  private readonly actions = inject(ModerationActionsService);

  readonly types = TYPES;
  readonly visibleReports = VISIBLE_REPORTS;

  stats: AdminStats | null = null;
  groups: ReportGroup[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  type: ReportTarget | null = null;
  loading = true;
  /** Card con tutte le segnalazioni visibili */
  expanded = new Set<string>();

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const type = params.get('type') as ReportTarget | null;
      this.type = type && TYPES.includes(type) ? type : null;
      this.page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
      this.load();
    });
  }

  load(): void {
    this.loading = true;
    this.api.getAdminStats().subscribe({
      next: (stats) => (this.stats = stats),
      error: (err) => this.panel.readError(err),
    });
    this.api.getReportQueue(this.page, this.type ?? undefined).subscribe({
      next: (result) => {
        this.loading = false;
        this.total = result.total;
        this.pageSize = result.page_size;
        // Pagina rimasta vuota (azioni sull'ultima card): quella prima
        if (result.items.length === 0 && this.page > 1) {
          this.goTo(Math.max(1, Math.ceil(result.total / result.page_size)));
          return;
        }
        this.groups = result.items;
      },
      error: (err) => {
        this.loading = false;
        this.panel.readError(err);
      },
    });
  }

  setType(type: ReportTarget | null): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { type: type ?? undefined, page: undefined } });
  }

  goTo(page: number): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page > 1 ? page : undefined },
      queryParamsHandling: 'merge',
    });
  }

  key(group: ReportGroup): string {
    return `${group.target_type}:${group.target_id}`;
  }

  /** Motivi con almeno una segnalazione, dal più frequente */
  reasonsOf(group: ReportGroup): { reason: ReportReason; count: number }[] {
    return REPORT_REASONS
      .map((reason) => ({ reason, count: group.reasons?.[reason] ?? 0 }))
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.count - a.count);
  }

  reasonLabel(reason: string): string {
    return this.translator.t('report' + reason[0].toUpperCase() + reason.slice(1));
  }

  typeLabel(type: ReportTarget): string {
    return this.translator.t('targetType_' + type);
  }

  /** Dove si vede il contenuto: la nota, la nota del commento o il profilo */
  contentLink(group: ReportGroup): string[] | null {
    if (group.target_type === 'note') return ['/note', group.target_id];
    if (group.target_type === 'user') return ['/user', group.target_id];
    const noteId = group.snapshot?.['note_id'];
    return typeof noteId === 'string' && noteId ? ['/note', noteId] : null;
  }

  typeIcon(type: ReportTarget): string {
    return { note: 'description', comment: 'chat_bubble', user: 'person' }[type];
  }

  shownReports(group: ReportGroup) {
    return this.expanded.has(this.key(group)) ? group.reports : group.reports.slice(0, VISIBLE_REPORTS);
  }

  toggleReports(group: ReportGroup): void {
    const key = this.key(group);
    if (this.expanded.has(key)) this.expanded.delete(key);
    else this.expanded.add(key);
  }

  countLabel(count: number): string {
    return this.translator.t(count === 1 ? 'reportsCountOne' : 'reportsCount').replace('{n}', String(count));
  }

  // --- Azioni ----------------------------------------------------------------

  dismiss(group: ReportGroup): void {
    this.handle(group, this.actions.dismissReports(group), 'reportsDismissed');
  }

  delete(group: ReportGroup): void {
    this.handle(group, this.actions.deleteReported(group), 'contentDeleted');
  }

  /** Segnalazione su un utente: lo si blocca (le sue segnalazioni si chiudono) */
  ban(group: ReportGroup): void {
    this.handle(group, this.actions.ban(group.target_id, group.target_author_username ?? '?'), 'userBanned');
  }

  /** Dopo ogni azione la pagina si ricarica; un contenuto che non esiste più sparisce subito */
  private handle(group: ReportGroup, action: Observable<ModerationResult | undefined>, doneKey: string): void {
    action.subscribe((result) => {
      if (!result) return;
      if ('gone' in result) {
        this.groups = this.groups.filter((g) => this.key(g) !== this.key(group));
        this.panel.notify('reportTargetGoneClosed');
      } else {
        this.panel.notify(doneKey);
      }
      this.load();
    });
  }
}
