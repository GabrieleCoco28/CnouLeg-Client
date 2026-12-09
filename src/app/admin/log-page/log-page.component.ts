import { Component, ChangeDetectionStrategy, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CnouLegAPIService, ModerationLogEntry } from '../../cnou-leg-api.service';
import { TranslatorService } from '../../translator.service';
import { AdminPanelService } from '../admin-panel.service';

/** Nome di un'azione del registro (note_deleted, user_banned, ...); sconosciute come sono */
export function logActionLabel(translator: TranslatorService, action: string): string {
  const key = 'logAction_' + action;
  const label = translator.t(key);
  return label === key ? action : label;
}

/**
 * Registro delle azioni di moderazione (solo amministratore), dal più recente.
 * Filtri e pagina nell'indirizzo: ?target_id= (contenuto o utente coinvolto),
 * ?actor_id= (chi ha agito), ?page=.
 */
@Component({
  selector: 'app-log-page',
  templateUrl: './log-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LogPageComponent implements OnInit {
  private readonly api = inject(CnouLegAPIService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly translator = inject(TranslatorService);
  readonly panel = inject(AdminPanelService);
  private readonly datePipe = new DatePipe('en-US');

  entries: ModerationLogEntry[] = [];
  total = 0;
  page = 1;
  pageSize = 20;
  targetId: string | null = null;
  actorId: string | null = null;
  loading = true;
  /** Righe con dettagli e snapshot aperti */
  expanded = new Set<string>();

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.targetId = params.get('target_id');
      this.actorId = params.get('actor_id');
      this.page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
      this.load();
    });
  }

  load(): void {
    this.loading = true;
    this.api.getModerationLog(this.page, this.targetId ?? undefined, this.actorId ?? undefined).subscribe({
      next: (result) => {
        this.loading = false;
        this.entries = result.items;
        this.total = result.total;
        this.pageSize = result.page_size;
      },
      error: (err) => {
        this.loading = false;
        this.panel.readError(err);
      },
    });
  }

  goTo(page: number): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { page: page > 1 ? page : undefined }, queryParamsHandling: 'merge' });
  }

  clearFilter(name: 'target_id' | 'actor_id'): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { [name]: undefined, page: undefined }, queryParamsHandling: 'merge' });
  }

  filterByActor(entry: ModerationLogEntry): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: { actor_id: entry.actor_id, page: undefined }, queryParamsHandling: 'merge' });
  }

  actionLabel(action: string): string {
    return logActionLabel(this.translator, action);
  }

  typeLabel(type: string): string {
    return this.translator.t('targetType_' + type);
  }

  toggle(entry: ModerationLogEntry): void {
    if (this.expanded.has(entry._id)) this.expanded.delete(entry._id);
    else this.expanded.add(entry._id);
  }

  /**
   * Dettagli completi dell'azione come coppie etichetta/valore, solo testo.
   * Date e ruoli leggibili; il resto come arriva.
   */
  detailEntries(entry: ModerationLogEntry): { label: string; value: string }[] {
    return Object.entries(entry.details ?? {}).map(([key, value]) => {
      const labelKey = 'logDetail_' + key;
      const label = this.translator.t(labelKey) === labelKey ? key : this.translator.t(labelKey);
      return { label, value: this.detailValue(key, value) };
    });
  }

  private detailValue(key: string, value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'boolean') return this.translator.t(value ? 'yes' : 'no');
    if ((key === 'previous_role' || key === 'from' || key === 'to') && typeof value === 'string') {
      return this.translator.t('staffRole_' + value);
    }
    if (key === 'until' && typeof value === 'string') return this.datePipe.transform(value, 'dd/MM/yyyy HH:mm') ?? value;
    if (typeof value === 'object') {
      // Blocco precedente (sblocco): { until, permanent, reason }
      const ban = value as Record<string, unknown>;
      if ('permanent' in ban) {
        const when = ban['permanent'] ? this.translator.t('bannedPermanently')
          : `${this.translator.t('bannedUntil')} ${this.datePipe.transform(ban['until'] as string, 'dd/MM/yyyy HH:mm') ?? ''}`;
        return ban['reason'] ? `${when} · ${ban['reason']}` : when;
      }
      return JSON.stringify(value);
    }
    return String(value);
  }

  /** Dettagli dell'azione in una riga: durata del blocco, cambio di ruolo, segnalazioni chiuse */
  detailsText(entry: ModerationLogEntry): string {
    const d = entry.details ?? {};
    const parts: string[] = [];
    if (entry.action === 'user_banned') {
      parts.push(d['permanent'] ? this.translator.t('bannedPermanently')
        : `${this.translator.t('bannedUntil')} ${this.datePipe.transform(d['until'], 'dd/MM/yyyy HH:mm') ?? ''}`);
      if (d['previous_role'] && d['previous_role'] !== 'user') {
        parts.push(this.translator.t('roleRemovedFrom').replace('{role}', this.translator.t('staffRole_' + d['previous_role'])));
      }
    }
    if (entry.action === 'role_changed' && d['from'] && d['to']) {
      parts.push(`${this.translator.t('staffRole_' + d['from'])} → ${this.translator.t('staffRole_' + d['to'])}`);
    }
    if (typeof d['reports_closed'] === 'number' && d['reports_closed'] > 0) {
      parts.push(this.translator.t('reportsClosedCount').replace('{n}', String(d['reports_closed'])));
    }
    return parts.join(' · ');
  }
}
