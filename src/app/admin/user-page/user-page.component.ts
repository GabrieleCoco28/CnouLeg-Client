import { Component, ChangeDetectionStrategy, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AdminUserDetail, CnouLegAPIService, ReportTarget } from '../../cnou-leg-api.service';
import { TranslatorService } from '../../translator.service';
import { AdminPanelService } from '../admin-panel.service';
import { ModerationActionsService } from '../moderation-actions.service';
import { ModerationResult } from '../moderation-dialog/moderation-dialog.component';
import { logActionLabel } from '../log-page/log-page.component';

/**
 * Scheda di un utente: profilo, ruolo e blocco, ultime note e commenti (ognuno
 * eliminabile), storico della moderazione e le azioni sull'account. Il server
 * dice se l'utente si può moderare (can_moderate): se no, le azioni sono spente.
 */
@Component({
  selector: 'app-user-page',
  templateUrl: './user-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class UserPageComponent implements OnInit {
  private readonly api = inject(CnouLegAPIService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly translator = inject(TranslatorService);
  readonly panel = inject(AdminPanelService);
  private readonly actions = inject(ModerationActionsService);

  readonly reportTypes: ReportTarget[] = ['note', 'comment', 'user'];
  id = '';
  detail: AdminUserDetail | null = null;
  loading = true;
  notFound = false;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.id = params.get('id') ?? '';
      this.detail = null;
      this.load();
    });
  }

  load(): void {
    this.loading = true;
    this.notFound = false;
    this.api.getAdminUser(this.id).subscribe({
      next: (detail) => {
        this.loading = false;
        this.detail = detail;
      },
      error: (err: HttpErrorResponse) => {
        this.loading = false;
        if (err.status === 400 || err.status === 404) this.notFound = true;
        else this.panel.readError(err);
      },
    });
  }

  get user() {
    return this.detail?.user ?? null;
  }

  get canModerate(): boolean {
    return !!this.user?.can_moderate;
  }

  get totalOpenReports(): number {
    return Object.values(this.detail?.open_reports ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);
  }

  actionLabel(action: string): string {
    return logActionLabel(this.translator, action);
  }

  typeLabel(type: ReportTarget): string {
    return this.translator.t('targetTypePlural_' + type);
  }

  // --- Azioni sull'account -------------------------------------------------------

  ban(): void {
    if (!this.user) return;
    this.handleAccount(this.actions.ban(this.user.id, this.user.username), 'userBanned');
  }

  unban(): void {
    if (!this.user) return;
    this.handleAccount(this.actions.unban(this.user.id, this.user.username), 'userUnbanned');
  }

  setRole(role: 'user' | 'moderator'): void {
    if (!this.user) return;
    this.handleAccount(this.actions.setRole(this.user.id, this.user.username, role),
      role === 'moderator' ? 'moderatorAdded' : 'moderatorRevoked');
  }

  deleteAccount(): void {
    if (!this.user) return;
    this.actions.deleteUser(this.user.id, this.user.username).subscribe((result) => {
      if (!result) return;
      this.panel.notify('gone' in result ? 'userGone' : 'accountDeletedByStaff');
      this.router.navigate(['/admin/users']);
    });
  }

  private handleAccount(action: Observable<ModerationResult | undefined>, doneKey: string): void {
    action.subscribe((result) => {
      if (!result) return;
      if ('gone' in result) {
        this.panel.notify('userGone');
        this.router.navigate(['/admin/users']);
        return;
      }
      this.panel.notify(doneKey);
      this.load();
    });
  }

  // --- Note e commenti -----------------------------------------------------------

  deleteNote(note: AdminUserDetail['notes'][number]): void {
    this.handleItem(this.actions.deleteNote(note.id, note.title), 'noteDeletedByStaff',
      () => this.detail && (this.detail.notes = this.detail.notes.filter((n) => n.id !== note.id)));
  }

  deleteComment(comment: AdminUserDetail['comments'][number]): void {
    this.handleItem(this.actions.deleteComment(comment.id, !!comment.parent_id), 'commentDeleted',
      () => this.detail && (this.detail.comments = this.detail.comments.filter((c) => c.id !== comment.id)));
  }

  /** Dopo l'azione la scheda si ricarica; se il contenuto non c'è più sparisce subito */
  private handleItem(action: Observable<ModerationResult | undefined>, doneKey: string, remove: () => unknown): void {
    action.subscribe((result) => {
      if (!result) return;
      remove();
      this.panel.notify('gone' in result ? 'contentGone' : doneKey);
      this.load();
    });
  }
}
