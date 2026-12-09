import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Observable } from 'rxjs';
import { CnouLegAPIService, ReportGroup } from '../cnou-leg-api.service';
import { TranslatorService } from '../translator.service';
import { ModerationDialogComponent, ModerationDialogData, ModerationResult } from './moderation-dialog/moderation-dialog.component';

/**
 * Azioni di moderazione: ognuna apre il dialog con i campi che servono (motivo,
 * password, durata) e lo lascia aperto finché il server non risponde.
 * Emettono l'esito, undefined se annullate.
 */
@Injectable({ providedIn: 'root' })
export class ModerationActionsService {
  private readonly api = inject(CnouLegAPIService);
  private readonly dialog = inject(MatDialog);
  private readonly translator = inject(TranslatorService);

  private t(key: string, replacements: Record<string, string | number> = {}): string {
    let text = this.translator.t(key);
    for (const [name, value] of Object.entries(replacements)) text = text.replace(`{${name}}`, String(value));
    return text;
  }

  private open(data: ModerationDialogData): Observable<ModerationResult | undefined> {
    return ModerationDialogComponent.open(this.dialog, data);
  }

  /** Ignora le segnalazioni aperte su un contenuto (motivo facoltativo) */
  dismissReports(group: ReportGroup): Observable<ModerationResult | undefined> {
    return this.open({
      title: this.t('dismissReportsTitle'),
      message: this.t('dismissReportsText', { n: group.count }),
      confirm: this.t('dismissReports'),
      reason: 'optional',
      run: ({ reason }) => this.api.closeReports(group.target_type, group.target_id, 'dismiss', reason),
    });
  }

  /**
   * Elimina il contenuto segnalato; un account chiede anche la password. Un
   * commento principale se ne va con tutte le sue risposte: il dialog lo dice
   */
  deleteReported(group: ReportGroup): Observable<ModerationResult | undefined> {
    const isUser = group.target_type === 'user';
    const isReply = group.target_type === 'comment' && !!group.snapshot?.['parent_id'];
    const messageKey = isUser ? 'adminDeleteUserText'
      : group.target_type === 'note' ? 'adminDeleteNoteText'
      : isReply ? 'adminDeleteReplyOfText' : 'adminDeleteCommentText';
    return this.open({
      title: this.t(isUser ? 'deleteAccountTitle' : group.target_type === 'note' ? 'deleteNoteTitle' : 'deleteCommentTitle'),
      message: this.t(messageKey, { name: group.target_author_username ?? '?' }),
      confirm: this.t('delete'),
      destructive: true,
      reason: 'required',
      password: isUser,
      run: ({ reason, password }) =>
        this.api.closeReports(group.target_type, group.target_id, 'delete', reason, isUser ? password : undefined),
    });
  }

  deleteNote(id: string, title: string): Observable<ModerationResult | undefined> {
    return this.open({
      title: this.t('deleteNoteTitle'),
      message: this.t('adminDeleteNoteNamed', { title }),
      confirm: this.t('delete'),
      destructive: true,
      reason: 'required',
      run: ({ reason }) => this.api.adminDeleteNote(id, reason),
    });
  }

  deleteComment(id: string, isReply: boolean): Observable<ModerationResult | undefined> {
    return this.open({
      title: this.t('deleteCommentTitle'),
      message: this.t(isReply ? 'adminDeleteReplyText' : 'adminDeleteCommentWithRepliesText'),
      confirm: this.t('delete'),
      destructive: true,
      reason: 'required',
      run: ({ reason }) => this.api.adminDeleteComment(id, reason),
    });
  }

  /** Solo amministratore: l'account con tutti i suoi dati */
  deleteUser(id: string, username: string): Observable<ModerationResult | undefined> {
    return this.open({
      title: this.t('deleteAccountTitle'),
      message: this.t('adminDeleteUserText', { name: username }),
      confirm: this.t('delete'),
      destructive: true,
      reason: 'required',
      password: true,
      run: ({ reason, password }) => this.api.adminDeleteUser(id, reason, password),
    });
  }

  /** Blocca per alcuni giorni o per sempre (con la password) */
  ban(id: string, username: string): Observable<ModerationResult | undefined> {
    return this.open({
      title: this.t('banUserTitle', { name: username }),
      message: this.t('banUserText'),
      confirm: this.t('banUser'),
      destructive: true,
      reason: 'required',
      ban: true,
      run: ({ reason, password, days, permanent }) => permanent
        ? this.api.banUserPermanently(id, reason, password)
        : this.api.banUser(id, reason, days),
    });
  }

  unban(id: string, username: string): Observable<ModerationResult | undefined> {
    return this.open({
      title: this.t('unbanUserTitle', { name: username }),
      confirm: this.t('unbanUser'),
      reason: 'optional',
      run: ({ reason }) => this.api.unbanUser(id, reason),
    });
  }

  /** Solo amministratore: nomina o revoca un moderatore, con la password */
  setRole(id: string, username: string, role: 'user' | 'moderator'): Observable<ModerationResult | undefined> {
    const promote = role === 'moderator';
    return this.open({
      title: this.t(promote ? 'makeModeratorTitle' : 'revokeModeratorTitle', { name: username }),
      message: this.t(promote ? 'makeModeratorText' : 'revokeModeratorText'),
      confirm: this.t(promote ? 'makeModerator' : 'revokeModerator'),
      destructive: !promote,
      reason: 'optional',
      password: true,
      run: ({ reason, password }) => this.api.setStaffRole(id, role, password, reason),
    });
  }
}
