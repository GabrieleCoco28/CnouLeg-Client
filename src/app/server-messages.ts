import { HttpErrorResponse } from '@angular/common/http';
import { errorMessageKey } from './api-error.interceptor';
import { TranslatorService } from './translator.service';

/** Ruolo insufficiente: nel pannello vuol dire che il ruolo è stato revocato */
export const NO_PERMISSION_MESSAGE = 'You do not have permission to do this.';
export const WRONG_PASSWORD_MESSAGE = 'Wrong password.';

/**
 * Messaggi del server (in inglese) su segnalazioni e moderazione, con la chiave
 * della traduzione. Quelli non elencati si mostrano come arrivano.
 */
const SERVER_MESSAGES: Record<string, string> = {
  'A reason is required for this action.': 'srvReasonRequired',
  'Confirm this action with your password.': 'srvPasswordRequired',
  'Choose a ban length between 1 and 3650 days, or a permanent ban.': 'srvBanLength',
  'You cannot report your own content.': 'srvReportOwnContent',
  'You cannot report yourself.': 'srvReportYourself',
  'Describe the problem when the reason is "other".': 'reportDetailsRequired',
  [NO_PERMISSION_MESSAGE]: 'errorForbidden',
  'You can only moderate users with a lower role.': 'srvLowerRoleOnly',
  'You cannot moderate yourself or your own content.': 'srvModerateYourself',
  'Only an administrator can delete an account.': 'srvAdminOnlyDelete',
  [WRONG_PASSWORD_MESSAGE]: 'wrongPassword',
  'The content no longer exists: its open reports have been closed.': 'reportTargetGoneClosed',
  'There are no open reports on this content.': 'srvNoOpenReports',
  'Content not found.': 'reportTargetGone',
  'This user is not suspended.': 'srvNotSuspended',
  'Lift the ban before making this user a moderator.': 'unbanBeforePromoting',
  'Too many reports in the last 24 hours: try again later.': 'reportTooMany',
};

/** Testo { error } della risposta, se c'è */
export function serverError(err: unknown): string | null {
  const message = (err as HttpErrorResponse | null)?.error?.error;
  return typeof message === 'string' && message ? message : null;
}

/** Messaggio da mostrare: quello del server tradotto, o il messaggio generico dello status */
export function serverErrorText(translator: TranslatorService, err: unknown): string {
  const message = serverError(err);
  if (message) {
    const key = SERVER_MESSAGES[message];
    return key ? translator.t(key) : message;
  }
  return translator.t(err instanceof HttpErrorResponse ? errorMessageKey(err) : 'errorServer');
}
